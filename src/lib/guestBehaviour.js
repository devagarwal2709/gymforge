import { guestCustomEntries } from './customWorkoutData.js'
import { customSessions, combineDays } from './customSessions.js'
import { read, dateKey, getBrowserHistory, getBrowserWorkoutSessions, getProfile, sessionKey } from './storage.js'
import { coachingReview, mondayOf, recoveryWorkout, stalledLift, trainingDays, usualMinute } from './behaviour.js'
import { scheduledWorkout } from './workoutPlan.js'
import { shiftDate } from './bodyProgress.js'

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
    const sessions = combineDays(getBrowserHistory(),customSessions(guestCustomEntries()))
    const recent = getBrowserWorkoutSessions().filter(s => s.date <= today && s.date >= shiftDate(today,-42) && s.sets.some(set => set.done))
      .sort((a,b) => b.date.localeCompare(a.date))
    const freezes = read('gf_freezes', [])
    const weekdays = trainingDays(plan)
    const review = coachingReview({ today, start: profile?.planStartDate ?? today, sessions, weekdays, freezes, schedules: read('gf_training_schedules', []) })
    const enabled = read('gf_reminders', false)
    const minute = usualMinute(recent.map(s => read(sessionKey(s.date))?.startedAt), zone)
    const notification = enabled && scheduledWorkout(plan, today) && !sessions.some(s => s.date === today)
      ? { minute, dismissed: read('gf_reminder_dismissed') === today } : null
    return { ...review, plateau: stalledLift(recent), enabled, minute, notification }
  },
  async coachAction(today, zone, plan, action, date) {
    const save = async () => {
      if (dateKey() !== today) throw new Error('Refresh Plan for today’s date.')
      const review = await guestBehaviour.coaching(today, zone, plan)
      if (action === 'freeze') {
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
      } else if (action === 'dismiss') localStorage.setItem('gf_reminder_dismissed', JSON.stringify(today))
      else localStorage.setItem('gf_reminders', JSON.stringify(action === 'enable'))
      return guestBehaviour.coaching(today, zone, plan)
    }
    return navigator.locks ? navigator.locks.request('gf_behaviour', save) : save()
  },
}
