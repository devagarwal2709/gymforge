import { describe, expect, it } from 'vitest'
import { estimateBmr, nutritionStatus, nutritionTargets, planWeek } from './nutrition.js'

const adult = {
  age: 30, sex: 'male', heightCm: 180, bodyweightKg: 80,
  activity: 'moderate', goal: 'get_stronger', nutritionSafety: 'standard',
}

describe('checkpoint 6 energy estimates', () => {
  it('matches both Mifflin–St Jeor equations and the known lean-mass example', () => {
    expect(estimateBmr(adult)).toBe(1780)
    expect(estimateBmr({ ...adult, sex: 'female' })).toBe(1614)
    expect(estimateBmr({ ...adult, bodyFatPercent: 20 })).toBeCloseTo(1752.4)
  })

  it('applies activity, goal, and macro allocation', () => {
    const maintenance = nutritionTargets(adult)
    expect(maintenance).toMatchObject({ calories: 2759, tdee: 2759, protein: 128, fat: 77, carbs: 388 })
    expect(nutritionTargets({ ...adult, goal: 'lose_fat' }).calories).toBe(2345)
    expect(nutritionTargets({ ...adult, goal: 'build_muscle' }).calories).toBe(2966)
  })

  it('uses the separate nutrition goal for both standalone and combined profiles', () => {
    const nutritionOnly = { ...adult, goal: null, nutritionGoal: 'lose_fat' }
    expect(nutritionTargets(nutritionOnly).calories).toBe(2345)
    expect(nutritionTargets({ ...nutritionOnly, goal: 'build_muscle' })).toEqual(nutritionTargets(nutritionOnly))
  })

  it.each([['female', 1200], ['male', 1500]])('applies the adult minimum for %s', (sex, calories) => {
    const profile = { ...adult, age: 70, sex, heightCm: 145, bodyweightKg: 50, goal: 'lose_fat', activity: 'sedentary' }
    expect(nutritionTargets(profile)).toMatchObject({ calories, floorApplied: true })
  })

  it.each([
    { age: 17, sex: null },
    { nutritionSafety: 'pregnant_or_breastfeeding' },
    { nutritionSafety: 'professional_support' },
    { nutritionSafety: 'prefer_not' },
  ])('withholds targets for restricted profiles (%j)', changes => {
    const profile = { ...adult, ...changes, goal: 'lose_fat' }
    expect(nutritionStatus(profile)).toBe('restricted')
    expect(nutritionTargets(profile)).toBeNull()
  })

  it('withholds targets for legacy profiles and skipped formula inputs', () => {
    expect(nutritionTargets({ bodyweightKg: 80, goal: 'lose_fat' })).toBeNull()
    expect(nutritionTargets({ ...adult, sex: null })).toBeNull()
  })

  it('counts weeks from the saved calendar date', () => {
    expect(planWeek('2026-10-25', '2026-11-01')).toBe(2)
    expect(planWeek(undefined, '2026-11-01')).toBe(1)
    expect(planWeek('2026-10-25', '2027-11-01')).toBe(12)
  })
})
