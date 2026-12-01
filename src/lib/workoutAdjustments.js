import { legacyWorkout, workoutComplete, workoutReplacement } from './workoutPlan.js'

export function adjustWorkout(session, sets, action, profile) {
  const prescription = session.prescription ?? legacyWorkout
  const { skipped } = session
  const { exercises } = prescription
  if (action.type === 'resume') {
    if (!prescription.skipReason) return {prescription,skipped:false}
    const restored={...prescription}
    delete restored.skipReason
    return {prescription:restored,skipped:false}
  }
  if (action.type === 'skip') {
    const complete = workoutComplete(prescription, (slug, number) =>
      sets.some(set => set.exerciseSlug === slug && set.setNumber === number && set.done))
    if (!skipped && complete) return { error: 'This workout is already complete.' }
    return { prescription: action.reason ? {...prescription,skipReason:action.reason} : prescription, skipped: true }
  }
  if (skipped) return { error: 'Resume this workout before changing it.' }
  if (action.type === 'shorten') {
    if (prescription.shortened) return { prescription, skipped }
    const shorter = exercises.map(exercise => {
      if (exercise.timed) return exercise
      const logged = sets.reduce((highest, set) => set.done && set.exerciseSlug === exercise.id
        ? Math.max(highest, set.setNumber) : highest, 0)
      return { ...exercise, sets: Math.max(1, logged, exercise.sets - 1) }
    })
    if (shorter.every((exercise, index) => exercise.sets === exercises[index].sets)) {
      return { error: 'There are no remaining sets to remove.' }
    }
    return { prescription: { ...prescription, exercises: shorter, shortened: true }, skipped }
  }
  const original = exercises.find(exercise => exercise.id === action.from)
  if (!original || original.timed || sets.some(set => set.exerciseSlug === original.id && set.done)) {
    return { error: 'Swap a lift before you log any of its sets.' }
  }
  if (exercises.some(exercise => exercise.id === action.to)) return { error: 'This exercise is already in your workout.' }
  const replacement = workoutReplacement(original, action.to, profile)
  if (!replacement) return { error: 'This alternative does not fit your current workout preferences.' }
  return { prescription: {
    ...prescription, exercises: exercises.map(exercise => exercise.id === original.id ? replacement : exercise),
  }, skipped }
}
