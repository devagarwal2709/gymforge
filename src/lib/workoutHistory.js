import { legacyWorkout, plannedExercises, workoutComplete } from './workoutPlan.js'
import { dateKey } from './storage.js'

function shiftDay(key, days) {
  const date = new Date(key + 'T12:00:00')
  date.setDate(date.getDate() + days)
  return dateKey(date)
}

export function monday(date) {
  return shiftDay(date, -((new Date(date + 'T12:00:00').getDay() + 6) % 7))
}

export function historyRange(today, page) {
  const from = shiftDay(monday(today), -21 - page * 28)
  return { from, to: page ? shiftDay(from, 27) : today }
}

export function summarizeHistory(sessions) {
  const trends = new Map()
  const weeks = new Map()
  const days = []
  for (const session of [...sessions].sort((a, b) => a.date.localeCompare(b.date))) {
    const plan = session.prescription ?? legacyWorkout
    const logged = session.sets.filter(set => set.done)
    const lifts = []
    for (const exercise of plan.exercises.filter(ex => !ex.timed)) {
      const sets = logged.filter(set => set.exerciseSlug === exercise.id).sort((a, b) => a.setNumber - b.setNumber)
      if (!sets.length) continue
      lifts.push({ name: exercise.name, sets })
      const trend = trends.get(exercise.id) ?? { name: exercise.name, points: [] }
      const best = field => {
        const values = sets.map(set => set[field]).filter(Number.isFinite)
        return values.length ? Math.max(...values) : null
      }
      trend.points.push({ date: session.date, weight: best('weightKg'), reps: best('reps') })
      trends.set(exercise.id, trend)
      const week = monday(session.date)
      const volume = weeks.get(week) ?? new Map()
      for (const muscle of plannedExercises.get(exercise.id)?.primary ?? [exercise.muscles || 'Other']) {
        volume.set(muscle, (volume.get(muscle) ?? 0) + sets.length)
      }
      weeks.set(week, volume)
    }
    const complete = workoutComplete(plan, (id, n) => logged.some(set => set.exerciseSlug === id && set.setNumber === n))
    const status = session.skipped || session.skippedAt ? 'Skipped' : complete ? 'Complete' : logged.length ? 'Partial' : 'No sets logged'
    days.unshift({ date: session.date, name: plan.name, status, lifts })
  }
  return { days, trends, weeks }
}
