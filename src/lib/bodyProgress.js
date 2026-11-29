import { mealTotals } from './meals.js'
import { nutritionTargets } from './nutrition.js'

export const measures = {
  weightKg: { label: 'Weight', unit: 'kg', min: 1, max: 600 },
  waistCm: { label: 'Waist', unit: 'cm', min: 1, max: 400 },
  bodyFatPct: { label: 'Body fat', unit: '%', min: 1, max: 80 },
}
export const dayNumber = date => Date.parse(date) / 86400000
export const shiftDate = (date, days) => new Date((dayNumber(date) + days) * 86400000).toISOString().slice(0, 10)
const mean = values => values.reduce((sum, v) => sum + v, 0) / values.length

export function adaptiveEstimate(profile, rows, entries, today) {
  const baseline = nutritionTargets({ ...profile, adaptiveMaintenance: null })
  if (!baseline) return { reason: 'An eligible adult nutrition profile is needed for adaptive targets.' }
  const first = shiftDate(today, -21), middle = shiftDate(today, -14), last = shiftDate(today, -7)
  const weights = rows.filter(r => r.date >= first && r.date < today && Number.isFinite(r.weightKg))
  const start = weights.filter(r => r.date < middle), end = weights.filter(r => r.date >= last)
  if (start.length < 4 || end.length < 4) return { reason: 'Log weight on at least four days in both the first and last weeks of the past 21 completed days.' }
  const center = records => Math.round(mean(records.map(r => dayNumber(r.date))))
  const from = center(start), to = center(end)
  const complete = new Set(rows.filter(r => r.intakeComplete && dayNumber(r.date) >= from && dayNumber(r.date) < to).map(r => r.date))
  const byDay = new Map()
  for (const entry of entries) {
    if (!complete.has(entry.date)) continue
    if (!byDay.has(entry.date)) byDay.set(entry.date, [])
    byDay.get(entry.date).push(entry)
  }
  const intakes = [...byDay.values()].map(items => mealTotals(items)[0]).filter(t => !t.missing && t.total > 0)
  const needed = Math.max(10, Math.ceil((to - from) * .8))
  if (intakes.length < needed) return { reason: `Between the two weight averages, ${intakes.length} of ${needed} needed food days are complete with known calories.` }
  const change = mean(end.map(r => r.weightKg)) - mean(start.map(r => r.weightKg))
  const intake = Math.round(mean(intakes.map(t => t.total)))
  const observed = Math.round(intake - change * 7700 / (to - from))
  if (observed < baseline.tdee * .5 || observed > baseline.tdee * 1.5) {
    return { reason: 'The intake and weight records differ too much from the profile estimate. Check portions and measurements before adjusting.' }
  }
  const maintenance = Math.min(baseline.tdee + 150, Math.max(baseline.tdee - 150, observed))
  const target = nutritionTargets({ ...profile, adaptiveMaintenance: maintenance })
  return { maintenance, calories: target.calories, change, intake, days: intakes.length, span: to - from, observed }
}
