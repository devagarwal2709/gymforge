import { expect, it } from 'vitest'
import { calendarStatus, historyRange, summarizeHistory } from './workoutHistory.js'
import { progressCsv } from './progressCsv.js'
import { aliasMatches } from './exerciseTracking.js'
import { validDateKey } from './displayDate.js'

it('pages across a year boundary without overlap', () => {
  expect(historyRange('2026-01-01', 0)).toEqual({ from: '2025-12-08', to: '2026-01-01' })
  expect(historyRange('2026-01-01', 1).to).toBe('2025-12-07')
})

it('accepts a calendar date and rejects rolled-over or partial route dates', () => {
  expect(validDateKey('2024-02-29')).toBe(true)
  for (const value of [null, '2026-02-29', '2026-2-01', '2026-01-01T12:00:00Z']) expect(validDateKey(value)).toBe(false)
})

it('marks missed days only against the schedule in effect and respects saved changes', () => {
  const date = '2026-11-30'
  const schedule = { date, weekdays: [0, 2, 4] }
  const baseline = { today: '2026-12-02', entries: [] }
  expect(calendarStatus(date, baseline)).toBe('No record')
  expect(calendarStatus(date, { ...baseline, schedule, start: baseline.today })).toBe('No record')
  expect(calendarStatus(date, { ...baseline, schedule })).toBe('Missed')
  expect(calendarStatus('2026-12-01', { ...baseline, schedule })).toBe('Rest')
  expect(calendarStatus(date, { ...baseline, schedule, change: { kind: 'move' } })).toBe('Adjusted')
  expect(calendarStatus(date, { ...baseline, schedule, change: { kind: 'skip' } })).toBe('Skipped')
  expect(calendarStatus(date, { ...baseline, schedule, entries: [{ status: 'Counts toward schedule' }] })).toBe('Completed')
  expect(calendarStatus(baseline.today, { ...baseline, planned: true })).toBe('Planned')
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

it('keeps a finish-early record separate from a completed session', () => {
  const date = '2026-11-30'
  const prescription = { name: 'Quick training', exercises: [{ id: 'Barbell_Squat', sets: 1 }] }
  const rows = [{ date, prescription, sets: [{ exerciseSlug: 'Barbell_Squat', setNumber: 1, done: true }] }]
  const complete = summarizeHistory(rows).days[0]
  const early = summarizeHistory([{ ...rows[0], endedEarly: true }]).days[0]
  const active = summarizeHistory([{ ...rows[0], sets: [], startedAt: date }]).days[0]
  expect(calendarStatus(date, { today: date, entries: [complete] })).toBe('Completed')
  expect(calendarStatus(date, { today: date, entries: [early] })).toBe('Finished early')
  expect(calendarStatus(date, { today: date, entries: [active] })).toBe('In progress')
})

it('exports measured workout and body fields and keeps custom names out of formula mode', () => {
  const csv = progressCsv([{ date: '2026-12-01', name: '=A1', custom: true, status: 'Custom workout',
    lifts: [{ name: 'Press, "strict"', sets: [{ setNumber: 1, reps: 8, weightKg: 30 }] }],
  }], [{ date: '2026-12-02', weightKg: 73, waistCm: 80, bodyFatPct: 20 }])
  const [header, body, workout] = csv.split('\r\n')
  expect(header).toContain('"Body fat (%)"')
  expect(body).toMatch(/,73,80,20$/)
  expect(workout).toContain('"\'=A1"')
  expect(workout).toContain('"Press, ""strict""",1,8,30')
})

it('matches common exercise aliases regardless of case and spacing', () => {
  expect(aliasMatches('OHP')).toContain('Standing_Military_Press')
  expect(aliasMatches('DB Row')).toContain('One-Arm_Dumbbell_Row')
})
