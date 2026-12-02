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
import { shiftDate } from '../../src/lib/bodyProgress.js'

const router = Router()
const wrap = fn => (req, res, next) => fn(req, res).catch(next)
const args = z.object({ today: localDate, zone: z.string().max(80).refine(zone => {
  try { new Intl.DateTimeFormat('en', { timeZone: zone }); return true } catch { return false }
}) })
const minute = z.number().int().min(0).max(1439)
const reminderMinutes = z.record(z.string().regex(/^[0-6]$/), minute)
const actions = args.extend({ action: z.enum(['freeze','recovery','enable','disable','dismiss','apply','undo','moveUpcoming','pauseReminders','resumeReminders','snooze']), date: localDate.optional(), target: localDate.optional(), choice:z.string().max(12000).optional(), reason:z.enum(['sick','injured','travelling','other']).default('other'),
  settings:z.object({minute,weekdays:z.array(z.number().int().min(0).max(6)).min(1).max(7),zone:args.shape.zone,
    minutesByDay: reminderMinutes.optional() }).optional() })

// The daily Vercel job materializes local-day reminders. Opening Plan also catches up after downtime.
router.get('/schedule', wrap(async (req, res) => {
  if (!process.env.CRON_SECRET || req.get('Authorization') !== 'Bearer ' + process.env.CRON_SECRET) {
    throw accountError(401, 'UNAUTHORIZED', 'Scheduler authorization required')
  }
  const count = await prisma.$executeRaw`INSERT INTO notifications(user_id,date,minute)
    SELECT user_id, to_char(local_day,'YYYY-MM-DD'),
      COALESCE((minutes_by_day ->> ((extract(isodow FROM local_day)::int - 1)::text))::int, minute)
    FROM reminder_settings
    CROSS JOIN LATERAL (SELECT (now() AT TIME ZONE zone)::date AS local_day) d
    WHERE (extract(isodow FROM local_day)::integer - 1) = ANY(weekdays)
      AND (paused_until IS NULL OR paused_until <= to_char(local_day,'YYYY-MM-DD'))
    ON CONFLICT(user_id,date) DO NOTHING`
  res.json({ count })
}))
router.use(requireAuth)

router.get('/weekly-goal', wrap(async (req, res) => {
  const today = localDate.parse(req.query.today)
  const from = mondayOf(today)
  const userId = req.userId
  const scheduled = { userId, sets: { some: { done: true } } }
  const custom = { userId, kind: 'set' }
  const [goal, planned, personal, firstPlan, firstCustom] = await Promise.all([
    prisma.behaviourEvent.findUnique({ where: { userId_type_key: { userId, type: 'weekly-goal', key: 'days' } } }),
    prisma.workoutSession.findMany({ where: { ...scheduled, date: { gte: from, lte: today } }, select: { date: true } }),
    prisma.customWorkoutEntry.findMany({ where: { ...custom, date: { gte: from, lte: today } }, select: { date: true }, distinct: ['date'] }),
    prisma.workoutSession.findFirst({ where: { ...scheduled, date: { lte: today } }, orderBy: { date: 'asc' }, select: { date: true } }),
    prisma.customWorkoutEntry.findFirst({ where: { ...custom, date: { lte: today } }, orderBy: { date: 'asc' }, select: { date: true } }),
  ])
  const dates = [...new Set([...planned, ...personal].map(row => row.date))].sort()
  const firstWorkout = [firstPlan?.date, firstCustom?.date].filter(Boolean).sort()[0] ?? null
  res.json({ goal: goal?.payload.days ?? 0, dates, firstWorkout })
}))
router.put('/weekly-goal', wrap(async (req, res) => {
  const { days } = z.object({ days: z.number().int().min(0).max(7) }).parse(req.body)
  const userId = req.userId
  await writeAccount(userId, tx => tx.behaviourEvent.upsert({
    where: { userId_type_key: { userId, type: 'weekly-goal', key: 'days' } },
    create: { userId, type: 'weekly-goal', key: 'days', payload: { days } }, update: { payload: { days } },
  }))
  res.json({ goal: days })
}))

router.get('/changes',wrap(async(req,res)=>{
  const {from,to,includeSchedule}=z.object({from:localDate,to:localDate,includeSchedule:z.literal('1').optional()}).parse(req.query)
  const rows=await prisma.behaviourEvent.findMany({where:{userId:req.userId,type:{in:['makeup','makeup.archive']},key:{gte:from,lte:to}},orderBy:{key:'desc'},select:{payload:true}})
  const changes=rows.map(row=>row.payload)
  if (!includeSchedule) return res.json({changes})
  const where={userId:req.userId,type:'schedule'}
  const [initial, schedules]=await Promise.all([
    prisma.behaviourEvent.findFirst({where:{...where,key:{lte:from}},orderBy:{key:'desc'},select:{payload:true}}),
    prisma.behaviourEvent.findMany({where:{...where,key:{gt:from,lte:to}},orderBy:{key:'asc'},select:{payload:true}}),
  ])
  res.json({changes,schedules:[...(initial ? [initial.payload] : []),...schedules.map(row=>row.payload)]})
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
      if (!data.weekdays.length) throw accountError(400, 'BAD_REQUEST', 'Choose at least one reminder day.')
      await tx.reminderSettings.upsert({ where: { userId }, create: { userId, ...data }, update: data })
    } else if (action === 'pauseReminders' || action === 'resumeReminders') {
      const pausedUntil = action === 'pauseReminders' ? shiftDate(reminderClock(review.settings.zone).date, 7) : null
      await tx.reminderSettings.updateMany({ where: { userId }, data: { pausedUntil } })
    } else if (action === 'snooze') {
      if (review.notification && !review.notification.dismissed) {
        const { date } = review.notification
        const now = new Date()
        await tx.notification.updateMany({
          where: { userId, date, OR: [{ snoozedUntil: null }, { snoozedUntil: { lte: now } }] },
          data: { snoozedUntil: new Date(now.getTime() + 30 * 60_000) },
        })
      }
    } else if (action === 'disable') {
      await tx.behaviourEvent.upsert({where:{userId_type_key:{userId,type:'reminder.last',key:'settings'}},
        create:{userId,type:'reminder.last',key:'settings',payload:review.settings},update:{payload:review.settings}})
      await tx.reminderSettings.deleteMany({ where: { userId } })
    } else {
      await tx.notification.updateMany({ where: { userId, date: review.notification?.date ?? reminderClock(review.settings.zone).date }, data: { dismissed: true } })
    }
    return (await trainingSnapshot(tx,userId,today,zone)).result
  })
  res.json(result)
}))
export default router
