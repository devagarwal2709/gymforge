import { coachingReview,mondayOf,trainingDays } from './behaviour.js'
import { combineDays } from './customSessions.js'
import { makeupOffer,decisionKey,reviewDays,upcomingMoves } from './makeup.js'
import { dayIndex } from './workoutPlan.js'

export function checkin({today,profile,plan,sessions,custom,decisions,freezes,schedules}){
  const start=profile?.planStartDate ?? profile?.createdAt?.toISOString().slice(0,10) ?? today
  const days=combineDays(sessions,custom)
  const review=coachingReview({today,start,weekdays:trainingDays(plan),sessions:reviewDays(days,decisions,today),freezes,schedules})
  const history=new Map(days.map(s=>[s.date,{...s}]))
  for(const session of custom){
    const day=history.get(session.date) ?? {date:session.date}
    day.unknownMuscles=true
    day.customSets=[...(day.customSets ?? []),...session.sets]
    history.set(day.date,day)
  }
  const offer=makeupOffer({today,start,profile,plan,sessions:[...history.values()],decisions,schedules,missedTwice:review.missedTwice})
  if(offer && (review.missedTwice || offer.options.every(o=>o.kind==='skip')))review.recovery=false
  const active=decisions.filter(d=>d.source>=mondayOf(today) && mondayOf(d.source)===mondayOf(today) && (d.source<=today || d.upcoming))
    .map(d=>({...d,started:d.changes.some(change=>history.has(change.date)) ||
      Boolean(d.upcoming && history.has(d.source))}))
  return {...review,offer,active,upcoming:upcomingMoves(today, plan, new Set(history.keys()))}
}

export function selectedChoice(review,source,key,reason,version) {
  const offer=review.offer
  const choice=offer?.source===source && offer.options.find(o=>decisionKey(o)===key)
  if(!choice)throw new Error('The available workouts changed. Refresh your training check-in.')
  return {...choice,source,version,name:offer.name,reason:choice.kind==='skip'?reason:null}
}

export function reminderClock(zone,now=new Date()){
  const date=new Intl.DateTimeFormat('sv-SE',{timeZone:zone}).format(now)
  const [h,m]=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(now).split(':').map(Number)
  return {date,weekday:dayIndex(date),minute:h*60+m}
}

export function scheduledReminderMinute(settings, weekday) {
  return settings.minutesByDay?.[weekday] ?? settings.minute
}

export function snoozeCarriesTo(notification, zone, date) {
  const snoozed = Date.parse(notification?.snoozedUntil)
  return Boolean(notification && !notification.dismissed && Number.isFinite(snoozed) &&
    notification.date < date && reminderClock(zone, new Date(snoozed)).date === date)
}

export function reminderDue(review, now = new Date()) {
  const notification = review?.notification
  if (!review?.enabled || !notification || notification.dismissed) return false
  const clock = reminderClock(review.settings.zone, now)
  const snoozed = Date.parse(notification.snoozedUntil)
  if (Number.isFinite(snoozed) && snoozed > now.getTime()) return false
  return (notification.date === clock.date && clock.minute >= notification.minute) ||
    snoozeCarriesTo(notification, review.settings.zone, clock.date)
}
