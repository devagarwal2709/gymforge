export const mealTypes = ['Breakfast', 'Lunch', 'Dinner', 'Snack']
export const macros = [
  { label: 'Calories', codes: ['1008', '2048', '2047'], unit: 'kcal' },
  { label: 'Protein', codes: ['1003'], unit: 'g' },
  { label: 'Carbs', codes: ['1005'], unit: 'g' },
  { label: 'Fat', codes: ['1004'], unit: 'g' },
]

export function catalogueFood(row) {
  return { name: row.name, source: row.source, sourceId: row.sourceId,
    values: Object.fromEntries(row.nutrients.map(n => [n.code, n.amount])) }
}

export function mealTotals(items) {
  return macros.map(({ codes }) => {
    let total = 0, missing = 0
    for (const { food, grams } of items) {
      const code = codes.find(c => Number.isFinite(food.values[c]))
      if (code) total += food.values[code] * grams / 100
      else missing++
    }
    return { total, missing }
  })
}
