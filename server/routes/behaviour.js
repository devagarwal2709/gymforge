import { combineDays } from '../../src/lib/customSessions.js'
import { readCustomSessions } from '../custom-sessions.js'
import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../db.js'
import { requireAuth } from '../auth/middleware.js'
import { accountError, localDate, isSessionComplete, writeAccount } from '../account-data.js'
import { accountWorkoutPlan } from '../workout-plans.js'
import { coachingReview, mondayOf, recoveryWorkout, stalledLift, trainingDays, usualMinute } from '../../src/lib/behaviour.js'
import { scheduledWorkout } from '../../src/lib/workoutPlan.js'
import { shiftDate } from '../../src/lib/bodyProgress.js'

const router = Router()
const wrap = fn => (req, res, next) => fn(req, res).catch(next)
const args = z.object({ today: localDate, zone: z.string().max(80).refine(zone => {
  try { new Intl.DateTimeFormat('en', { timeZone: zone }); return true } catch { return false }
}) })
const actions = args.extend({ action: z.enum(['freeze','recovery','enable','disable','dismiss']), date: localDate.optional() })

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

async function snapshot(db, userId, today, zone) {
  const [{ plan }, profile, sessions, events, reminder] = await Promise.all([
    accountWorkoutPlan(db, userId, { draft: true }),
    db.profile.findUnique({ where: { userId }, select: { planStartDate: true, createdAt: true } }),
    db.workoutSession.findMany({ where: { userId, date: { lte: today } }, orderBy: { date: 'desc' },
      select: { date: true, prescription: true, skippedAt: true, startedAt: true,
        sets: { select: { exerciseSlug: true, done: true, setNumber: true, weightKg: true, reps: true } } } }),
    db.behaviourEvent.findMany({ where: { userId, type: { in: ['freeze','schedule'] } }, select: { type: true, payload: true } }),
    db.reminderSettings.findUnique({ where: { userId } }),
  ])
  const weekdays = trainingDays(plan)
  const freezes = events.filter(e => e.type === 'freeze').map(e => e.payload.date)
  const custom = await readCustomSessions(db,userId,{lte:today})
  const summary = sessions.map(s => ({ date: s.date, skipped: !!s.skippedAt, completed: !s.skippedAt && isSessionComplete(s.sets, s.prescription) }))
  const review = coachingReview({ today, start: profile?.planStartDate ?? profile?.createdAt.toISOString().slice(0,10) ?? today,
    weekdays, sessions: combineDays(summary,custom), freezes, schedules: events.filter(e => e.type === 'schedule').map(e => e.payload) })
  const recent = sessions.filter(s => s.date >= shiftDate(today,-42) && s.sets.some(set => set.done))
  const minute = usualMinute(recent.map(s => s.startedAt), zone)
  const scheduled = scheduledWorkout(plan,today)
  let notification = null
  if (reminder) {
    if (reminder.minute !== minute || reminder.zone !== zone || String(reminder.weekdays) !== String(weekdays)) {
      await db.reminderSettings.updateMany({ where: { userId }, data: { minute, zone, weekdays } })
    }
    if (scheduled && !sessions.some(s => s.date === today) && !custom.some(s => s.date === today && s.completed)) {
      notification = await db.notification.upsert({ where: { userId_date: { userId, date: today } },
        create: { userId, date: today, minute }, update: { minute }, select: { minute: true, dismissed: true } })
    }
  }
  return { plan, result: { ...review, plateau: stalledLift(recent), enabled: !!reminder, notification, minute } }
}

router.get('/', wrap(async (req,res) => {
  const { today,zone } = args.parse(req.query)
  res.json((await snapshot(prisma, req.userId, today, zone)).result)
}))
router.post('/', wrap(async (req,res) => {
  const { today, zone, action, date } = actions.parse(req.body)
  if (today !== new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())) {
    throw accountError(409, 'DATE_CHANGED', 'Refresh Plan for your current local date.')
  }
  const userId = req.userId
  const result = await writeAccount(userId, async tx => {
    const { plan, result: review } = await snapshot(tx, userId, today, zone)
    if (action === 'freeze') {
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
      const data = { minute: review.minute, zone, weekdays: trainingDays(plan) }
      await tx.reminderSettings.upsert({ where: { userId }, create: { userId, ...data }, update: data })
    } else if (action === 'disable') {
      await tx.reminderSettings.deleteMany({ where: { userId } })
    } else {
      await tx.notification.updateMany({ where: { userId, date: today }, data: { dismissed: true } })
    }
    return (await snapshot(tx,userId,today,zone)).result
  })
  res.json(result)
}))
export default router
