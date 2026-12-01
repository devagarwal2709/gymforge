import { dayIndex } from './workoutPlan.js'
import { shiftDate } from './bodyProgress.js'

export const mondayOf = date => shiftDate(date, -dayIndex(date))
export const trainingDays = plan => plan?.days.filter(d => d.exercises.length).map(d => d.index) ?? []

// Only closed dates can be missed. A completed session today counts immediately.
export function coachingReview({ today, start, weekdays, sessions, freezes = [], schedules = [] }) {
  const byDate = new Map()
  for (const session of sessions) {
    if (!byDate.get(session.date)?.completed && !byDate.get(session.date)?.excused) byDate.set(session.date, session)
  }
  const frozen = new Set(freezes)
  const first14 = shiftDate(today, -13), monday = mondayOf(today)
  const previous = shiftDate(monday, -7)
  const earliest = sessions.reduce((min, s) => s.date < min ? s.date : min, first14)
  const first = [earliest, previous, first14].sort()[0]
  const days = []
  const ordered = [...schedules].sort((a, b) => a.date.localeCompare(b.date))
  let index = 0, schedule = ordered[0]?.weekdays ?? weekdays
  for (let date = start && start > first ? start : first; date <= today; date = shiftDate(date, 1)) {
    while (index < ordered.length && ordered[index].date <= date) schedule = ordered[index++].weekdays
    const saved = byDate.get(date)
    if (saved?.excused) continue
    if (!saved && !schedule.includes(dayIndex(date))) continue
    if (date === today && !saved?.completed && !saved?.skipped) continue
    days.push({ date, completed: Boolean(saved?.completed) })
  }
  const window = days.filter(d => d.date >= first14)
  const week = days.filter(d => d.date >= previous && d.date < monday)
  let streak = 0
  for (const d of [...days].reverse()) {
    if (d.completed) streak++
    else if (!frozen.has(d.date)) break
  }
  const past = days.filter(d => d.date < today)
  const missedTwice = past.length >= 2 && past.slice(-2).every(d => !d.completed)
  const done = records => records.filter(d => d.completed).length
  const freezeDate = freezes.some(d => mondayOf(d) === monday) ? null :
    days.filter(d => d.date >= monday && d.date < today && !d.completed).at(-1)?.date ?? null
  return { completed: done(window), planned: window.length, streak, freezeDate,
    recovery: missedTwice && weekdays.includes(dayIndex(today)) && !byDate.has(today),
    missedTwice, weekly: { start: previous, wins: done(week), misses: week.length - done(week) } }
}

export function recoveryWorkout(prescription) {
  const lifts = prescription.exercises.filter(e => !e.timed).slice(0, 2).map(e => ({ ...e, sets: 1 }))
  return { ...prescription, name: 'Easy return', recovery: true, shortened: true,
    exercises: [...prescription.exercises.filter(e => e.timed), ...lifts] }
}

export function stalledLift(sessions) {
  const lifts = new Map()
  for (const session of [...sessions].sort((a, b) => b.date.localeCompare(a.date))) {
    if (session.skipped || session.skippedAt || session.prescription?.shortened) continue
    const daily = new Map()
    for (const set of session.sets) {
      if (!set.done || !(set.weightKg > 0) || !(set.reps > 0)) continue
      const best = daily.get(set.exerciseSlug)
      if (!best || set.weightKg > best.weightKg || (set.weightKg === best.weightKg && set.reps > best.reps)) daily.set(set.exerciseSlug, set)
    }
    for (const [slug, set] of daily) {
      if (!lifts.has(slug)) lifts.set(slug, [])
      lifts.get(slug).push(set)
    }
  }
  for (const [slug, sets] of lifts) {
    if (sets.length >= 3 && sets.slice(0, 3).every(s => s.weightKg === sets[0].weightKg && s.reps === sets[0].reps)) {
      return { slug, kg: sets[0].weightKg, reps: sets[0].reps }
    }
  }
  return null
}

export function usualMinute(times, zone) {
  const clock = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  const values = times.filter(Boolean).slice(0, 8).map(time => {
    const [h, m] = clock.format(new Date(time)).split(':').map(Number)
    return h * 60 + m
  })
  if (values.length < 3) return 1080
  // A circular median keeps late-night workouts close to midnight.
  const distance = (a,b) => Math.min(Math.abs(a-b), 1440-Math.abs(a-b))
  const cost = t => values.reduce((sum, v) => sum + distance(v,t), 0)
  return values.reduce((best, v) => cost(v) < cost(best) ? v : best)
}
