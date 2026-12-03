export const mealTypes = ['Breakfast', 'Lunch', 'Dinner', 'Snack']
export function recentFoodPortions(entries) {
  const unique = new Map()
  for (const { food, grams } of entries) {
    const key = JSON.stringify([food.source, food.sourceId])
    if (!unique.has(key)) unique.set(key, { food, grams })
    if (unique.size === 8) break
  }
  return [...unique.values()]
}
export const macros = [
  { label: 'Calories', codes: ['1008', '2048', '2047'], unit: 'kcal' },
  { label: 'Protein', codes: ['1003'], unit: 'g' },
  { label: 'Carbs', codes: ['1005'], unit: 'g' },
  { label: 'Fat', codes: ['1004'], unit: 'g' },
]

// FDC nutrient IDs and units matched to the FDA food-label Daily Values.
export const micronutrients = [
  { label: 'Calcium', codes: ['1087'], unit: 'mg', dailyValue: 1300 },
  { label: 'Iron', codes: ['1089'], unit: 'mg', dailyValue: 18 },
  { label: 'Magnesium', codes: ['1090'], unit: 'mg', dailyValue: 420 },
  { label: 'Potassium', codes: ['1092'], unit: 'mg', dailyValue: 4700 },
  { label: 'Zinc', codes: ['1095'], unit: 'mg', dailyValue: 11 },
  { label: 'Vitamin C', codes: ['1162'], unit: 'mg', dailyValue: 90 },
  { label: 'Vitamin D', codes: ['1114'], unit: 'µg', dailyValue: 20 },
  { label: 'Vitamin B12', codes: ['1178'], unit: 'µg', dailyValue: 2.4 },
  { label: 'Folate', codes: ['1190'], unit: 'µg DFE', dailyValue: 400 },
]

export function catalogueFood(row) {
  return { name: row.name, source: row.source, sourceId: row.sourceId,
    values: Object.fromEntries(row.nutrients.map(n => [n.code, n.amount])) }
}

export const maxMealGrams = 10000

export function portionGrams(quantity, gramsPerUnit = 1) {
  const amount = Number(quantity)
  const grams = amount * gramsPerUnit
  return Number.isFinite(grams) && amount > 0 && gramsPerUnit > 0 && grams > 0 && grams <= maxMealGrams ? grams : null
}

export function mealTotals(items, nutrients = macros) {
  return nutrients.map(({ codes }) => {
    let total = 0, missing = 0
    for (const { food, grams } of items) {
      const weight = portionGrams(grams)
      const values = food?.values ?? {}
      const code = codes.find(code => Number.isFinite(values[code]) && values[code] >= 0)
      const next = code && weight !== null ? values[code] * (weight / 100) + total : NaN
      if (Number.isFinite(next)) total = next
      else missing++
    }
    return { total, missing }
  })
}
