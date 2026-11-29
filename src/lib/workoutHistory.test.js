import { expect, it } from 'vitest'
import { historyRange, summarizeHistory } from './workoutHistory.js'

it('pages across a year boundary without overlap', () => {
  expect(historyRange('2026-01-01', 0)).toEqual({ from: '2025-12-08', to: '2026-01-01' })
  expect(historyRange('2026-01-01', 1).to).toBe('2025-12-07')
})

it('counts only logged working sets and preserves missing values on skipped legacy days', () => {
  const result = summarizeHistory([{ date: '2026-01-01', skippedAt: '2026-01-01', sets: [
    { exerciseSlug: 'Barbell_Squat', setNumber: 1, done: true, reps: null, weightKg: 20 },
    { exerciseSlug: 'Barbell_Squat', setNumber: 2, done: false, reps: 10, weightKg: 30 },
    { exerciseSlug: 'Walking_Treadmill', setNumber: 1, done: true },
  ] }])
  expect(result.days[0].status).toBe('Skipped')
  expect(result.trends.size).toBe(1)
  expect(result.trends.get('Barbell_Squat').points[0]).toMatchObject({ reps: null, weight: 20 })
  expect(result.weeks.get('2025-12-29').get('quadriceps')).toBe(1)
})
