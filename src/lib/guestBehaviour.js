import { checkin,selectedChoice,reminderClock } from './trainingCheckin.js'
import { applyWeekChoices,decisionKey,upcomingDecision } from './makeup.js'
import { guestCustomEntries } from './customWorkoutData.js'
import { customSessions } from './customSessions.js'
import { read, dateKey, getBrowserHistory, getBrowserWorkoutSessions, getProfile, sessionKey } from './storage.js'
import { mondayOf, recoveryWorkout, stalledLift, trainingDays, usualMinute } from './behaviour.js'
import { scheduledWorkout } from './workoutPlan.js'
import { shiftDate } from './bodyProgress.js'

export function guestWeekPlan(plan,profile) {
  const decisions=read('gf_makeup',[])
  const paused=decisions.length ? getBrowserWorkoutSessions().filter(s=>s.skipped && ['sick','injured'].includes(s.prescription?.skipReason)).map(s=>mondayOf(s.date)) : []
  return applyWeekChoices(plan,profile,decisions,paused)
}

export function rememberSchedule(plan) {
  if (!plan) return
  const schedules = read('gf_training_schedules', [])
  const date = dateKey(), weekdays = trainingDays(plan)
  if (String(schedules.at(-1)?.weekdays) !== String(weekdays)) {
    localStorage.setItem('gf_training_schedules', JSON.stringify([...schedules.filter(s => s.date !== date), { date, weekdays }]))
  }
}

export const guestBehaviour = {
  async coaching(today, zone, plan) {
    const profile = getProfile()
    const custom=customSessions(guestCustomEntries())
    const logged=new Map(getBrowserWorkoutSessions().map(s=>[s.date,s]))
    const sessions=getBrowserHistory().map(s=>({...logged.get(s.date),...s,reason:logged.get(s.date)?.prescription?.skipReason}))
    const decisions=read('gf_makeup',[])
    plan=guestWeekPlan(plan,profile)
    const recent = getBrowserWorkoutSessions().filter(s => s.date <= today && s.date >= shiftDate(today,-42) && s.sets.some(set => set.done))
      .sort((a,b) => b.date.localeCompare(a.date))
    const freezes = read('gf_freezes', [])
    const weekdays = trainingDays(plan)
    const review=checkin({today,profile,plan,sessions,custom,decisions,freezes,schedules:read('gf_training_schedules',[])})
    const events=read('gf_makeup_events',[])
    if(review.offer && !events.some(e=>e.type==='offer' && e.source===review.offer.source && e.date===today)){
      localStorage.setItem('gf_makeup_events',JSON.stringify([...events,{type:'offer',source:review.offer.source,date:today,options:review.offer.options.map(o=>o.kind)}]))
    }
    const enabled=read('gf_reminders',false)
    const settings=read('gf_reminder_settings') ?? {zone,weekdays,minute:usualMinute(recent.map(s=>read(sessionKey(s.date))?.startedAt),zone)}
    const clock=reminderClock(settings.zone)
    const notification=enabled && settings.weekdays.includes(clock.weekday) && ![...sessions,...custom].some(s=>s.date===clock.date && (s.sets?.length && s.sets.some(set=>set.done) || s.skipped))
      ? {date:clock.date,minute:settings.minute,dismissed:read('gf_reminder_dismissed')===clock.date}:null
    return {...review,plateau:stalledLift(recent),enabled,minute:settings.minute,settings,notification}
  },
  async coachAction(today, zone, plan, action, date, details={}) {
    const save = async () => {
      if (dateKey() !== today) throw new Error('Refresh Plan for today’s date.')
      const review = await guestBehaviour.coaching(today, zone, plan)
      if(action==='apply' || action==='moveUpcoming' || action==='undo'){
        let decisions=read('gf_makeup',[])
        let choice
        if(action!=='undo'){
          const existing=decisions.find(d=>d.source===date)
          if(action==='moveUpcoming' && existing?.upcoming && existing.changes[0]?.date===details.target)return review
          if(existing && decisionKey(existing)===details.choice && (existing.kind!=='skip' || existing.reason===details.reason))return review
          choice=action==='moveUpcoming' ? upcomingDecision(review,today,date,details.target,plan?.version)
            : selectedChoice(review,date,details.choice,details.reason ?? 'other',plan?.version)
          choice.appliedOn=today
          decisions=[...decisions,choice]
        }else{
          choice=review.active.find(d=>d.source===date)
          if(!choice || choice.started || choice.changes.some(c=>read(sessionKey(c.date)))) throw new Error('This workout has already started, or the week has ended.')
          decisions=decisions.filter(d=>d.source!==date)
        }
        localStorage.setItem('gf_makeup',JSON.stringify(decisions))
        localStorage.setItem('gf_makeup_events',JSON.stringify([...read('gf_makeup_events',[]),{type:action,date:today,...choice}]))
      } else if (action === 'freeze') {
        const freezes = read('gf_freezes', [])
        if (!freezes.includes(date)) {
          if (!date || review.freezeDate !== date || freezes.some(d => mondayOf(d) === mondayOf(today))) throw new Error('Refresh to see available freezes.')
          localStorage.setItem('gf_freezes', JSON.stringify([...freezes,date]))
        }
      } else if (action === 'recovery') {
        if (!read(sessionKey(today))?.prescription?.recovery) {
          if (!review.recovery || read(sessionKey(today))) throw new Error('Refresh to see your current workout.')
          const prescription = recoveryWorkout(scheduledWorkout(plan,today))
          localStorage.setItem(sessionKey(today), JSON.stringify({ prescription, startedAt: new Date().toISOString(), entries: {}, adjustmentVersion: 0 }))
        }
      } else if (action === 'dismiss') localStorage.setItem('gf_reminder_dismissed', JSON.stringify(reminderClock(review.settings.zone).date))
      else if(action==='enable' && details.settings){
        localStorage.setItem('gf_reminder_settings',JSON.stringify(details.settings));localStorage.setItem('gf_reminders','true')
      }else localStorage.setItem('gf_reminders', JSON.stringify(action === 'enable'))
      return guestBehaviour.coaching(today, zone, plan)
    }
    return navigator.locks ? navigator.locks.request('gf_behaviour', save) : save()
  },
}
