import { legacyWorkout, plannedExercises } from './workoutPlan.js'
import { trackingMode } from './exerciseTracking.js'

export const beginnerRoutines = [
  { name: 'Bodyweight basics', equipment: 'No equipment', exercises: [
    { slug: 'Bodyweight_Squat', name: 'Bodyweight Squat', mode: 'reps' },
    { slug: 'Pushups', name: 'Pushups', mode: 'reps' },
    { slug: 'Plank', name: 'Plank', mode: 'time' },
  ] },
  { name: 'Dumbbell basics', equipment: 'Dumbbells and a bench', exercises: [
    { slug: 'Dumbbell_Squat', name: 'Dumbbell Squat', mode: 'weight' },
    { slug: 'Dumbbell_Bench_Press', name: 'Dumbbell Bench Press', mode: 'weight' },
    { slug: 'One-Arm_Dumbbell_Row', name: 'One-Arm Dumbbell Row', mode: 'weight' },
  ] },
]

export function routineFromHistory(day) {
  return { name: day.name.slice(0, 100), exercises: day.lifts.map(lift => {
    const first = lift.sets[0]
    if (first.exercise) return first.exercise
    const known = plannedExercises.get(lift.id)
    return {
      slug: lift.id, name: lift.name,
      mode: known ? trackingMode(known) : lift.sets.some(set => set.weightKg != null) ? 'weight' : 'reps',
      ...(known?.primary?.length ? { primary: known.primary } : {}),
    }
  }) }
}

export function previousExerciseResults(scheduled, custom) {
  const result = new Map()
  function remember(id, date, set, mode, order) {
    const key = id + ':' + mode
    const previous = result.get(key)
    if (!previous || date > previous.date || (date === previous.date && order > previous.order)) {
      result.set(key, { date, order, set })
    }
  }
  for (const session of scheduled) {
    for (const exercise of (session.prescription ?? legacyWorkout).exercises) {
      if (exercise.timed) continue
      const lift = plannedExercises.get(exercise.id)
      for (const set of session.sets) {
        if (!set.done || set.exerciseSlug !== exercise.id || !set.reps) continue
        const mode = lift ? trackingMode(lift) : set.weightKg == null ? 'reps' : 'weight'
        remember(exercise.id, session.date, set, mode, set.setNumber)
      }
    }
  }
  for (const { date, payload } of custom) remember(payload.exercise.slug, date, payload, payload.exercise.mode, payload.loggedAt)
  return result
}
