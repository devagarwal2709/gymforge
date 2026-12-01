import { checkin,selectedChoice,reminderClock,scheduledReminderMinute,snoozeCarriesTo } from './trainingCheckin.js'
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
  async weeklyGoal(today) {
    const from = mondayOf(today)
    const scheduledDates = getBrowserWorkoutSessions().filter(session => session.sets.some(set => set.done)).map(session => session.date)
    const customDates = guestCustomEntries().filter(row => row.kind === 'set').map(row => row.date)
    const history = [...new Set([...scheduledDates, ...customDates])].filter(date => date <= today).sort()
    return { goal: read('gf_weekly_goal', 0), dates: history.filter(date => date >= from), firstWorkout: history[0] ?? null }
  },
  async saveWeeklyGoal(goal) {
    if (!Number.isInteger(goal) || goal < 0 || goal > 7) throw new Error('Choose a goal of zero to seven training days.')
    localStorage.setItem('gf_weekly_goal', JSON.stringify(goal))
    return { goal }
  },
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
    const snooze = read('gf_reminder_snooze')
    const dismissed = read('gf_reminder_dismissed')
    const loggedOn = date => [...sessions,...custom].some(s => s.date === date && (s.sets?.some(set => set.done) || s.skipped))
    let notification = null
    if (enabled && (!settings.pausedUntil || settings.pausedUntil <= clock.date) && !loggedOn(clock.date)) {
      const carry = snooze?.date === shiftDate(clock.date, -1) && !loggedOn(snooze.date) &&
        snoozeCarriesTo({ date: snooze.date, dismissed: dismissed === snooze.date, snoozedUntil: snooze.until }, settings.zone, clock.date)
      if (carry) notification = { date: snooze.date, minute: snooze.minute, dismissed: false, snoozedUntil: snooze.until }
      else if (settings.weekdays.includes(clock.weekday)) {
        notification = { date: clock.date, minute: scheduledReminderMinute(settings, clock.weekday), dismissed: dismissed === clock.date,
          snoozedUntil: snooze?.date === clock.date ? snooze.until : null }
      }
    }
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
      } else if (action === 'dismiss') localStorage.setItem('gf_reminder_dismissed', JSON.stringify(review.notification?.date ?? reminderClock(review.settings.zone).date))
      else if (action === 'snooze') {
        const notification = review.notification
        if (notification && !notification.dismissed && !(Date.parse(notification.snoozedUntil) > Date.now())) {
          localStorage.setItem('gf_reminder_snooze', JSON.stringify({
            date: notification.date, minute: notification.minute, until: new Date(Date.now() + 30 * 60_000).toISOString(),
          }))
        }
      } else if (action === 'pauseReminders' || action === 'resumeReminders') {
        if (!review.enabled) return review
        const pausedUntil = action === 'pauseReminders' ? shiftDate(reminderClock(review.settings.zone).date, 7) : null
        localStorage.setItem('gf_reminder_settings', JSON.stringify({ ...review.settings, pausedUntil }))
      }
      else if(action==='enable' && details.settings){
        localStorage.setItem('gf_reminder_settings',JSON.stringify({ ...review.settings, ...details.settings }));localStorage.setItem('gf_reminders','true')
      }else localStorage.setItem('gf_reminders', JSON.stringify(action === 'enable'))
      return guestBehaviour.coaching(today, zone, plan)
    }
    return navigator.locks ? navigator.locks.request('gf_behaviour', save) : save()
  },
}
