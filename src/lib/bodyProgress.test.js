import { it, expect } from 'vitest'
import { adaptiveEstimate, shiftDate } from './bodyProgress.js'
import { nutritionTargets } from './nutrition.js'

const profile = { sex: 'male', age: 30, heightCm: 180, bodyweightKg: 80, nutritionSafety: 'standard', activity: 'moderate', goal: 'get_stronger' }
const today = '2027-01-06'
const rows = Array.from({ length: 21 }, (_, i) => ({ date: shiftDate(today, i - 21), weightKg: 80 - i * .04, intakeComplete: true }))
const entries = rows.map(({ date }) => ({ date, grams: 100, food: { values: { 1008: 2850 } } }))
it('aligns intake with two seven-day averages and caps an accepted adjustment without compounding', () => {
  const r = adaptiveEstimate(profile, rows, entries, today)
  expect(r.change).toBeCloseTo(-.56)
  expect(r).toMatchObject({ span: 14, days: 14, intake: 2850, observed: 3158, maintenance: nutritionTargets(profile).tdee + 150 })
  expect(adaptiveEstimate({ ...profile, adaptiveMaintenance: r.maintenance }, rows, entries, today)).toEqual(r)
})
it('excludes incomplete days, missing energy, future data and restricted profiles', () => {
  expect(adaptiveEstimate(profile, rows, entries.map(e => ({ ...e, food: { values: {} } })), today).reason).toContain('0 of')
  expect(adaptiveEstimate(profile, rows.map(r => ({ ...r, intakeComplete: false })), entries, today).reason).toContain('0 of')
  expect(adaptiveEstimate(profile, rows.slice(0, 5).concat({ date: today, weightKg: 80 }), entries, today).reason).toContain('four days')
  expect(adaptiveEstimate({ ...profile, age: 16 }, rows, entries, today).maintenance).toBeUndefined()
})
