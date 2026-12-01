import { selectedChoice,reminderClock } from '../../src/lib/trainingCheckin.js'
import { decisionKey, upcomingDecision } from '../../src/lib/makeup.js'
import { randomUUID } from 'node:crypto'
import { trainingSnapshot } from '../training-snapshot.js'
import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../db.js'
import { requireAuth } from '../auth/middleware.js'
import { accountError, localDate, writeAccount } from '../account-data.js'
import { mondayOf, recoveryWorkout, trainingDays } from '../../src/lib/behaviour.js'
import { scheduledWorkout } from '../../src/lib/workoutPlan.js'

const router = Router()
const wrap = fn => (req, res, next) => fn(req, res).catch(next)
const args = z.object({ today: localDate, zone: z.string().max(80).refine(zone => {
  try { new Intl.DateTimeFormat('en', { timeZone: zone }); return true } catch { return false }
}) })
const actions = args.extend({ action: z.enum(['freeze','recovery','enable','disable','dismiss','apply','undo','moveUpcoming']), date: localDate.optional(), target: localDate.optional(), choice:z.string().max(12000).optional(), reason:z.enum(['sick','injured','travelling','other']).default('other'),
  settings:z.object({minute:z.number().int().min(0).max(1439),weekdays:z.array(z.number().int().min(0).max(6)).min(1).max(7),zone:args.shape.zone}).optional() })

// The daily Vercel job materializes local-day reminders. Opening Plan also catches up after downtime.
router.get('/schedule', wrap(async (req, res) => {
  if (!process.env.CRON_SECRET || req.get('Authorization') !== 'Bearer ' + process.env.CRON_SECRET) {
    throw accountError(401, 'UNAUTHORIZED', 'Scheduler authorization required')
  }
  const count = await prisma.$executeRaw`INSERT INTO notifications(user_id,date,minute)
    SELECT user_id, to_char(local_day,'YYYY-MM-DD'), minute FROM reminder_settings
    CROSS JOIN LATERAL (SELECT (now() AT TIME ZONE zone)::date AS local_day) d
    WHERE (extract(isodow FROM local_day)::integer - 1) = ANY(weekdays)
    ON CONFLICT(user_id,date) DO NOTHING`
  res.json({ count })
}))
router.use(requireAuth)

router.get('/changes',wrap(async(req,res)=>{
  const {from,to}=z.object({from:localDate,to:localDate}).parse(req.query)
  const rows=await prisma.behaviourEvent.findMany({where:{userId:req.userId,type:{in:['makeup','makeup.archive']},key:{gte:from,lte:to}},orderBy:{key:'desc'},select:{payload:true}})
  res.json({changes:rows.map(row=>row.payload)})
}))
router.get('/', wrap(async (req,res) => {
  const { today,zone } = args.parse(req.query)
  if(today!==reminderClock(zone).date)throw accountError(409,'DATE_CHANGED','Refresh Plan for your current local date.')
  res.json((await trainingSnapshot(prisma, req.userId, today, zone)).result)
}))
router.post('/', wrap(async (req,res) => {
  const { today, zone, action, date,target,choice,reason,settings } = actions.parse(req.body)
  if (today !== new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())) {
    throw accountError(409, 'DATE_CHANGED', 'Refresh Plan for your current local date.')
  }
  const userId = req.userId
  const result = await writeAccount(userId, async tx => {
    const { plan, result: review } = await trainingSnapshot(tx, userId, today, zone)
    if(action==='apply' || action==='moveUpcoming'){
      const existing=review.active.find(d=>d.source===date)
      if(action==='moveUpcoming' && existing?.upcoming && existing.changes[0]?.date===target) return review
      if(existing && decisionKey(existing)===choice && (existing.kind!=='skip' || reason===existing.reason)) return review
      let selection
      try {
        selection = action === 'moveUpcoming' ? upcomingDecision(review, today, date, target, plan?.version) :
          { ...selectedChoice(review,date,choice,reason,plan?.version), appliedOn: today }
      }
      catch(err){throw accountError(409,'OFFER_CHANGED',err.message)}
      await tx.behaviourEvent.create({data:{userId,type:'makeup',key:date,payload:selection}})
      await tx.behaviourEvent.create({data:{userId,type:'makeup.apply',key:randomUUID(),payload:selection}})
    }else if(action==='undo'){
      const decision=review.active.find(d=>d.source===date)
      if(!decision || decision.started || await tx.workoutSession.count({where:{userId,date:{in:decision.changes.map(c=>c.date)}}}))
        throw accountError(409,'WORKOUT_STARTED','A changed workout has already started, or the week has ended.')
      await tx.behaviourEvent.deleteMany({where:{userId,type:'makeup',key:date}})
      await tx.behaviourEvent.create({data:{userId,type:'makeup.undo',key:randomUUID(),payload:{source:date}}})
    }else if (action === 'freeze') {
      const key = mondayOf(today)
      const old = await tx.behaviourEvent.findUnique({ where: { userId_type_key: { userId, type: 'freeze', key } } })
      if (old?.payload.date !== date || !old) {
        if (old || !date || review.freezeDate !== date) throw accountError(409, 'FREEZE_UNAVAILABLE', 'Refresh to see available freezes.')
        await tx.behaviourEvent.create({ data: { userId, type: 'freeze', key, payload: { date } } })
      }
    } else if (action === 'recovery') {
      const existing = await tx.workoutSession.findUnique({ where: { userId_date: { userId, date: today } } })
      if (!existing?.prescription?.recovery) {
        if (!review.recovery) throw accountError(409, 'RECOVERY_UNAVAILABLE', 'Your workout schedule changed. Refresh Plan.')
        const prescription = recoveryWorkout(scheduledWorkout(plan,today))
        await tx.workoutSession.create({ data: { userId, date: today, prescription } })
        await tx.behaviourEvent.create({ data: { userId, type: 'recovery', key: today, payload: {} } })
      }
    } else if (action === 'enable') {
      const data = settings ?? review.settings
      await tx.reminderSettings.upsert({ where: { userId }, create: { userId, ...data }, update: data })
    } else if (action === 'disable') {
      await tx.behaviourEvent.upsert({where:{userId_type_key:{userId,type:'reminder.last',key:'settings'}},
        create:{userId,type:'reminder.last',key:'settings',payload:review.settings},update:{payload:review.settings}})
      await tx.reminderSettings.deleteMany({ where: { userId } })
    } else {
      await tx.notification.updateMany({ where: { userId, date: reminderClock(review.settings.zone).date }, data: { dismissed: true } })
    }
    return (await trainingSnapshot(tx,userId,today,zone)).result
  })
  res.json(result)
}))
export default router
