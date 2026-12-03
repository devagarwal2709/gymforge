import { accountWorkoutPlan } from './workout-plans.js'
import { readCustomSessions } from './custom-sessions.js'
import { isSessionComplete } from './account-data.js'
import { checkin,reminderClock,scheduledReminderMinute,snoozeCarriesTo } from '../src/lib/trainingCheckin.js'
import { mondayOf,trainingDays,usualMinute,stalledLift } from '../src/lib/behaviour.js'
import { shiftDate } from '../src/lib/bodyProgress.js'

export async function trainingSnapshot(db, userId, today, zone) {
  const [{ plan }, profile, sessions, events, reminder] = await Promise.all([
    accountWorkoutPlan(db, userId, { draft: true }),
    db.profile.findUnique({ where: { userId }, select: { planStartDate: true, createdAt: true,age:true,nutritionSafety:true,injuries:true } }),
    db.workoutSession.findMany({ where: { userId, date: { lte: shiftDate(mondayOf(today),6) } }, orderBy: { date: 'desc' },
      select: { date: true, prescription: true, skippedAt: true, startedAt: true, endedEarlyAt: true,
        sets: { select: { exerciseSlug: true, done: true, setNumber: true, weightKg: true, reps: true } } } }),
    db.behaviourEvent.findMany({ where: { userId, type: { in: ['freeze','schedule','makeup','makeup.archive','reminder.last'] } }, select: { type: true, payload: true } }),
    db.reminderSettings.findUnique({ where: { userId } }),
  ])
  const weekdays = trainingDays(plan)
  const freezes = events.filter(e => e.type === 'freeze').map(e => e.payload.date)
  const custom = await readCustomSessions(db,userId,{lte:shiftDate(mondayOf(today),6)})
  const summary=sessions.map(s=>({...s,reason:s.prescription?.skipReason,skipped:!!s.skippedAt,
    completed:!s.skippedAt && !s.endedEarlyAt && isSessionComplete(s.sets,s.prescription)}))
  const decisions=events.filter(e=>e.type==='makeup' || e.type==='makeup.archive' && e.payload.source<mondayOf(today)).map(e=>e.payload)
  const review=checkin({today,profile,plan,sessions:summary,custom,decisions,freezes,schedules:events.filter(e=>e.type==='schedule').map(e=>e.payload)})
  if(review.offer && reminderClock(zone).date===today){
    const key=review.offer.source+':'+today
    await db.behaviourEvent.upsert({where:{userId_type_key:{userId,type:'makeup.offer',key}},
      create:{userId,type:'makeup.offer',key,payload:{source:review.offer.source,options:review.offer.options.map(o=>o.kind)}},update:{}})
  }
  const recent=sessions.filter(s=>s.date<=today && s.date>=shiftDate(today,-42) && s.sets.some(set=>set.done))
  const minute=reminder?.minute ?? usualMinute(recent.map(s=>s.startedAt),zone)
  const settings=reminder ?? events.find(e=>e.type==='reminder.last')?.payload ?? {minute,zone,weekdays}
  const clock=reminderClock(settings.zone)
  let notification=null
  const loggedOn = date => [...sessions,...custom].some(s => s.date === date && (s.sets.some(set => set.done) || s.skippedAt))
  const fields = { date:true, minute:true, dismissed:true, snoozedUntil:true }
  if (reminder && (!reminder.pausedUntil || reminder.pausedUntil <= clock.date) && !loggedOn(clock.date)) {
    const previousDate = shiftDate(clock.date, -1)
    const previous = await db.notification.findUnique({ where: { userId_date: { userId, date: previousDate } }, select: fields })
    if (snoozeCarriesTo(previous, settings.zone, clock.date) && !loggedOn(previousDate)) notification = previous
    else if (reminder.weekdays.includes(clock.weekday)) {
      const dueMinute = scheduledReminderMinute(reminder, clock.weekday)
      notification = await db.notification.upsert({ where: { userId_date: { userId, date: clock.date } },
        create: { userId, date: clock.date, minute: dueMinute }, update: { minute: dueMinute }, select: fields })
    }
  }
  return {plan,result:{...review,plateau:stalledLift(recent),enabled:!!reminder,notification,minute,
    settings:{minute:settings.minute,zone:settings.zone,weekdays:settings.weekdays,minutesByDay:settings.minutesByDay ?? {},pausedUntil:settings.pausedUntil ?? null}}}
}
