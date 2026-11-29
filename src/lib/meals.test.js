import { expect, it } from 'vitest'
import { catalogueFood, mealTotals, micronutrients } from './meals.js'

it('scales each food by grams and keeps unknown separate from measured zero', () => {
  const food = catalogueFood({ name: 'Test', source: 'USDA', sourceId: '10', nutrients: [
    { code: '2048', amount: 100 }, { code: '1003', amount: 8 }, { code: '1004', amount: 0 },
  ] })
  const totals = mealTotals([{ food, grams: 150 }, { food: { values: { 1008: 80, 2048: 90 } }, grams: 50 }])
  expect(totals).toEqual([{ total: 190, missing: 0 }, { total: 12, missing: 1 }, { total: 0, missing: 2 }, { total: 0, missing: 1 }])
})

it('counts only reported micronutrients in their matching units', () => {
  const entries = [
    { food: { values: { 1087: 40, 1089: 0, 1110: 300, 1177: 150 } }, grams: 150 },
    { food: { values: { 1089: 0, 1114: 2 } }, grams: 50 },
  ]
  const totals = mealTotals(entries, micronutrients)
  const byName = Object.fromEntries(micronutrients.map((n, i) => [n.label, totals[i]]))
  expect(byName.Calcium).toEqual({ total: 60, missing: 1 })
  expect(byName.Iron).toEqual({ total: 0, missing: 0 })
  expect(byName['Vitamin D']).toEqual({ total: 1, missing: 1 })
  expect(byName.Folate).toEqual({ total: 0, missing: 2 })
})
