import { describe, expect, it } from 'vitest'
import { allergyOptionKey, allergyOptions, changeDayDiet, applyMealSwap, filterMealAlternatives, mealAlternatives, weeklyShoppingList, dietInputs, generateDiet, weekStart } from './dietPlan.js'
import foods from '../data/dietIngredients.json' with { type: 'json' }

const profile = { age: 28, sex: 'female', heightCm: 165, bodyweightKg: 65, activity: 'moderate',
  nutritionSafety: 'standard', goal: 'build_muscle', mealsPerDay: 4, cuisine: 'Indian' }
const week = '2026-11-23'
it('narrows eligible swaps by active prep, budget staples and all pantry ingredients', () => {
  const allowed = [
    { name: 'Masoor dal rice', ingredients: { lentils: 100, rice: 100, spinach: 60 } },
    { name: 'Jeera tofu rice', ingredients: { tofu: 100, rice: 100, spinach: 65 } },
  ]
  expect(filterMealAlternatives(allowed, { maxMinutes: 15 })).toEqual([])
  expect(filterMealAlternatives(allowed, { maxMinutes: 20, lowerCost: true })).toEqual([allowed[0]])
  expect(filterMealAlternatives(allowed, { pantry: ['rice', 'tofu', 'spinach'] })).toEqual([allowed[1]])
})
describe('weekly meal plans', () => {
  it('shows one choice per allergen while accepting older saved spellings', () => {
    expect(['Peanuts', 'cashews', 'WALNUTS'].map(allergyOptionKey)).toEqual(['peanut', 'cashew', 'walnut'])
    expect(allergyOptions.filter(option => /^(?:peanuts?|cashews?|walnuts?)$/.test(option))).toEqual(['cashew', 'peanut', 'walnut'])
    const inputs = dietInputs({ ...profile, dietType: 'veg', allergies: 'Peanuts, cashews and walnuts' })
    expect(inputs.allergies).toEqual(['cashews', 'peanuts', 'walnuts'])
  })
  it.each(['veg','vegan','non_veg','eggetarian'])('validates all seven days and weighed ingredients for %s', dietType => {
    const inputs = dietInputs({ ...profile, dietType, allergies: 'nuts and mustard' })
    const plan = generateDiet(inputs, week)
    expect(plan.days).toHaveLength(7)
    for (const day of plan.days) {
      expect(day).toHaveLength(4)
      let kcal = 0, protein = 0
      const blocked = ['tree nut','mustard', ...(dietType === 'non_veg' ? [] : ['fish','chicken']),
        ...(['veg','vegan'].includes(dietType) ? ['egg'] : []), ...(dietType === 'vegan' ? ['milk'] : [])]
      for (const meal of day) for (const [id, grams] of Object.entries(meal.ingredients)) {
        expect(foods[id].tags.some(t => blocked.includes(t))).toBe(false)
        kcal += foods[id].calories * grams / 100
        protein += foods[id].protein * grams / 100
      }
      expect(kcal).toBeGreaterThanOrEqual(inputs.floor)
      expect(Math.abs(kcal / inputs.calories - 1)).toBeLessThanOrEqual(.05)
      expect(Math.abs(protein / inputs.protein - 1)).toBeLessThanOrEqual(.1)
    }
  })
  it('withholds plans for unrecognized allergies, restricted profiles and infeasible inputs', () => {
    expect(() => dietInputs({ ...profile, dietType: 'veg', allergies: 'dairy, unusual seasoning' })).toThrow(/unrecognized/)
    expect(() => dietInputs({ ...profile, dietType: 'veg', age: 16 })).toThrow()
    const inputs = dietInputs({ ...profile, dietType: 'vegan', allergies: 'legumes' })
    expect(() => generateDiet(inputs, week)).toThrow(/could not meet/)
  })
  it('anchors a local date to Monday across calendar years', () => {
    expect(weekStart('2027-01-01')).toBe('2026-12-28')
  })
})

it('checks every offered replacement against the full day and updates the seven-day quantities', () => {
  const inputs = dietInputs({ ...profile, dietType: 'vegan', allergies: 'mustard' })
  const plan = generateDiet(inputs, week)
  let count = 0
  for (const [day, meals] of plan.days.entries()) for (const [slot, original] of meals.entries()) {
    for (const candidate of mealAlternatives(plan, day, slot)) {
      const change = { day, slot, from: original.name, to: candidate.name }
      const next = applyMealSwap(plan, change)
      expect(applyMealSwap(next, change)).toBe(next)
      const kcal = next.days[day].reduce((n, m) => n + m.calories, 0)
      const protein = next.days[day].reduce((n, m) => n + m.protein, 0)
      expect(kcal).toBeGreaterThanOrEqual(Math.max(inputs.floor, inputs.calories * .95))
      expect(kcal).toBeLessThanOrEqual(inputs.calories * 1.05)
      expect(Math.abs(protein / inputs.protein - 1)).toBeLessThanOrEqual(.1)
      const tags = Object.keys(candidate.ingredients).flatMap(id => foods[id].tags)
      expect(tags.some(t => ['mustard', 'milk', 'egg', 'fish', 'chicken'].includes(t))).toBe(false)
      const expected = new Map(weeklyShoppingList(plan).map(row => [row.id, row.grams]))
      for (const [id, grams] of Object.entries(original.ingredients)) expected.set(id, expected.get(id) - grams)
      for (const [id, grams] of Object.entries(candidate.ingredients)) expected.set(id, (expected.get(id) ?? 0) + grams)
      expect(Object.fromEntries(weeklyShoppingList(next).map(row => [row.id, row.grams]))).toEqual(Object.fromEntries([...expected].filter(([, grams]) => grams)))
      count++
    }
  }
  expect(count).toBeGreaterThan(0)
  expect(() => applyMealSwap(plan, { day: 0, slot: 0, from: 'old meal', to: 'unknown' })).toThrow()
})

it('switches only the selected mixed day, keeps allergy exclusions, and can switch back',()=>{
  const inputs=dietInputs({...profile,dietType:'mixed',allergies:'fish'})
  const base=generateDiet(inputs,week)
  const changed=changeDayDiet(base,{day:4,diet:'non_veg'})
  expect(changed.days[4].some(meal=>'chicken' in meal.ingredients)).toBe(true)
  expect(changed.days.flat().some(meal=>'fish' in meal.ingredients)).toBe(false)
  expect(changed.days[3]).toBe(base.days[3])
  expect(changeDayDiet(changed,{day:4,diet:'veg'}).days[4]).toEqual(base.days[4])
  expect(()=>changeDayDiet(generateDiet(dietInputs({...profile,dietType:'mixed',allergies:'chicken,fish'}),week),{day:1,diet:'non_veg'})).toThrow()
})

it.each(['log','later'])('disables meal targets in %s mode even with complete previous answers',mode=>{
  expect(()=>dietInputs({...profile,dietType:'veg',nutritionMode:mode})).toThrow()
})
