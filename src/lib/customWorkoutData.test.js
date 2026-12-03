import { expect, it } from 'vitest'
import { appendWorkoutExercise } from './customWorkoutData.js'

it('adds a movement without changing the source routine or duplicating a slug', () => {
  const existing = [{ slug: 'Plank', name: 'Plank', mode: 'time' }]
  const squat = { slug: 'Barbell_Squat', name: 'Barbell squat', mode: 'weight' }
  const updated = appendWorkoutExercise(existing, squat)
  expect(existing).toHaveLength(1)
  expect(updated).toEqual([...existing, squat])
  expect(appendWorkoutExercise(updated, { ...squat, mode: 'reps' })).toBe(updated)
})

it('rejects an additional movement when a routine is full', () => {
  const full = Array.from({ length: 40 }, (_, index) => ({ slug: 'exercise-' + index }))
  expect(() => appendWorkoutExercise(full, { slug: 'Plank' })).toThrow('40 exercises')
  expect(appendWorkoutExercise(full, full[0])).toBe(full)
})
