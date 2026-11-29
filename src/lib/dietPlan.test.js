import { describe, expect, it } from 'vitest'
import { dietInputs, generateDiet, weekStart } from './dietPlan.js'
import foods from '../data/dietIngredients.json' with { type: 'json' }

const profile = { age: 28, sex: 'female', heightCm: 165, bodyweightKg: 65, activity: 'moderate',
  nutritionSafety: 'standard', goal: 'build_muscle', mealsPerDay: 4, cuisine: 'Indian' }
const week = '2026-11-23'
describe('weekly meal plans', () => {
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
