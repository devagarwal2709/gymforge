export const ACTIVITY = {
  sedentary: ['Mostly sedentary', 1.2],
  light: ['Lightly active', 1.375],
  moderate: ['Moderately active', 1.55],
  very: ['Very active', 1.725],
  extra: ['Extremely active', 1.9],
}

export const NUTRITION_FIELDS = [
  'nutritionMode', 'nutritionGoal', 'age', 'sex', 'heightCm', 'bodyFatPercent', 'activity', 'nutritionSafety',
  'sessionMinutes', 'dietType', 'allergies', 'cuisine', 'mealsPerDay', 'planStartDate',
]

export function keepAdaptiveMaintenance(previous, next) {
  if (!previous?.adaptiveMaintenance) return null
  const inputs = ['nutritionMode', 'bodyweightKg', 'age', 'sex', 'heightCm', 'bodyFatPercent', 'activity', 'nutritionSafety']
  return inputs.every(field => previous[field] === next[field]) &&
    (previous.nutritionGoal ?? previous.goal) === (next.nutritionGoal ?? next.goal)
    ? previous.adaptiveMaintenance : null
}

export function estimateBmr({ bodyweightKg, heightCm, age, sex, bodyFatPercent }) {
  if (bodyFatPercent != null) return 370 + 21.6 * bodyweightKg * (1 - bodyFatPercent / 100)
  return 10 * bodyweightKg + 6.25 * heightCm - 5 * age + (sex === 'male' ? 5 : -161)
}

export function nutritionStatus(profile) {
  if (profile && (profile.age < 18 && profile.age != null ||
      ['pregnant_or_breastfeeding', 'professional_support', 'prefer_not'].includes(profile.nutritionSafety))) return 'restricted'
  if (profile?.nutritionMode && profile.nutritionMode !== 'estimate') return 'disabled'
  if (!profile || !Number.isInteger(profile.age) || profile.age > 120 ||
      !Number.isFinite(profile.heightCm) || profile.heightCm < 80 || profile.heightCm > 250 ||
      !Number.isFinite(profile.bodyweightKg) || profile.bodyweightKg < 20 || profile.bodyweightKg > 400 ||
      !['male', 'female'].includes(profile.sex) || !Object.hasOwn(ACTIVITY, profile.activity) ||
      profile.nutritionSafety !== 'standard') return 'incomplete'
  return 'ready'
}

export function nutritionTargets(profile) {
  if (nutritionStatus(profile) !== 'ready') return null
  const activityFactor = ACTIVITY[profile.activity][1]
  const estimate = estimateBmr(profile)
  const maintenance = profile.adaptiveMaintenance ?? estimate * activityFactor
  const goal = profile.nutritionGoal ?? profile.goal
  const adjustment = { lose_fat: -.15, build_muscle: .075, get_stronger: 0 }[goal] ?? 0
  // Lower ends of the NHLBI adult weight-loss ranges, used as product minimums.
  // https://pmc.ncbi.nlm.nih.gov/articles/PMC5819889/
  const floor = profile.sex === 'male' ? 1500 : 1200
  const proposed = Math.round(maintenance * (1 + adjustment))
  const calories = Math.max(floor, proposed)
  const fat = Math.ceil(calories * .25 / 9)
  const proteinPerKg = { lose_fat: 2.2, build_muscle: 2, get_stronger: 1.6 }[goal] ?? 1.6
  const protein = Math.min(Math.round(profile.bodyweightKg * proteinPerKg), Math.floor((calories - fat * 9) / 4))
  const carbs = Math.floor((calories - protein * 4 - fat * 9) / 4)
  return {
    calories, protein, fat, carbs, bmr: Math.round(estimate), tdee: Math.round(maintenance),
    activityFactor, formula: profile.bodyFatPercent != null ? 'Katch–McArdle' : 'Mifflin–St Jeor',
    floorApplied: proposed < floor,
  }
}

export function planWeek(start, today) {
  const elapsed = (Date.parse(today) - Date.parse(start)) / 86_400_000
  return Number.isFinite(elapsed) ? Math.min(12, Math.max(1, Math.floor(elapsed / 7) + 1)) : 1
}
