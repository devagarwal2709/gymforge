import ingredients from '../data/dietIngredients.json' with { type: 'json' }
import { nutritionTargets } from './nutrition.js'

// The first two ingredients have adjustable portions. The rest are fixed grams.
// Prep estimates assume cooked grains and legumes are available.
const recipes = [
  ['Jeera tofu rice', 'indian', 'tofu', 'rice', { spinach: 65, oil: 5, cumin: 1 }, 20],
  ['Moong millet khichdi', 'indian', 'moong', 'millet', { carrot: 60, oil: 4, cumin: 1 }, 25],
  ['Rajma chawal', 'indian', 'rajma', 'rice', { carrot: 50, oil: 4, cumin: 1 }, 20],
  ['Chana and aloo', 'indian', 'chana', 'potato', { spinach: 60, oil: 5, cumin: 1 }, 25],
  ['Masoor dal rice', 'indian', 'lentils', 'rice', { spinach: 60, cumin: 1 }, 20],
  ['Tofu matar pulao', 'indian', 'tofu', 'brownRice', { peas: 65, cumin: 1 }, 25],
  ['Dahi rice with dal', 'indian', 'yogurt', 'rice', { lentils: 80, cumin: 1 }, 10],
  ['Egg and potato jeera bowl', 'indian', 'egg', 'potato', { spinach: 60, yogurt: 70, cumin: 1 }, 20],
  ['Chicken pulao', 'indian', 'chicken', 'rice', { peas: 60, oil: 5, cumin: 1 }, 35],
  ['Fish and jeera rice', 'indian', 'fish', 'brownRice', { carrot: 60, oil: 5, cumin: 1 }, 25],
  ['Chicken and gobi rice', 'indian', 'chicken', 'brownRice', { gobi: 75, cumin: 1 }, 30],
  ['Tofu and millet bowl', 'mixed', 'tofu', 'millet', { carrot: 75 }, 20],
  ['Spinach lentil bowl', 'mixed', 'lentils', 'brownRice', { spinach: 75 }, 15],
  ['Greek yogurt with banana and almonds', 'mixed', 'yogurt', 'banana', { almonds: 15 }, 5],
  ['Roast chicken and potatoes', 'mixed', 'chicken', 'potato', { carrot: 80 }, 45],
  ['Tilapia and millet', 'mixed', 'fish', 'millet', { spinach: 70 }, 25],
  ['Egg and brown rice bowl', 'mixed', 'egg', 'brownRice', { tofu: 80, spinach: 50 }, 20],
]

const lowerCostMains = new Set(['moong', 'rajma', 'chana', 'lentils', 'egg'])

export function mealPrep(name) {
  const recipe = recipes.find(item => item[0] === name)
  return recipe ? { minutes: recipe[5], lowerCost: lowerCostMains.has(recipe[2]) } : null
}

export function filterMealAlternatives(options, { maxMinutes, lowerCost, pantry }) {
  return options.filter(meal => {
    const info = mealPrep(meal.name)
    return (!maxMinutes || info?.minutes <= maxMinutes) && (!lowerCost || info?.lowerCost) &&
      (!pantry || Object.keys(meal.ingredients).every(id => pantry.includes(id)))
  })
}

const aliases = {
  dairy: 'milk', lactose: 'milk', paneer: 'milk', ghee: 'milk', curd: 'milk', yogurt: 'milk',
  soya: 'soy', soybean: 'soy', tofu: 'soy', eggs: 'egg', lentils: 'lentil', dal: 'legume',
  beans: 'legume', legumes: 'legume', pulses: 'legume', moong: 'mung bean', rajma: 'kidney bean',
  chana: 'chickpea', chickpeas: 'chickpea', peas: 'pea', nuts: 'tree nut', almonds: 'almond',
  seafood: 'fish', tilapia: 'fish', jeera: 'cumin', aloo: 'potato', gobi: 'cauliflower',
  palak: 'spinach', potatoes: 'potato', carrots: 'carrot', nightshades: 'nightshade',
}
const recognized = new Set([...Object.values(ingredients).flatMap(f => f.tags),
  'peanut','peanuts','gluten','wheat','sesame','shellfish','shrimp','cashew','cashews','walnut','walnuts'])
const equivalentAllergens = new Map([['peanuts', 'peanut'], ['cashews', 'cashew'], ['walnuts', 'walnut']])
export function allergyOptionKey(text) {
  const key = text.trim().toLowerCase()
  return equivalentAllergens.get(key) ?? key
}
export function allergyTokens(text = '') {
  const value = text.trim()
  return /^(?:none|no allergies)$/i.test(value) ? [] : value.split(/[,;/\n]|\s+and\s+/i).map(item => item.trim()).filter(Boolean)
}
export const allergyOptions = [...new Set([...recognized].map(allergyOptionKey))].sort()
const diets = { mixed: ['egg','chicken','fish'], vegan: ['milk','egg','chicken','fish'], veg: ['egg','chicken','fish'], eggetarian: ['chicken','fish'], non_veg: [] }

export function weekStart(date) {
  const day = new Date(date + 'T12:00:00Z')
  day.setUTCDate(day.getUTCDate() - (day.getUTCDay() + 6) % 7)
  return day.toISOString().slice(0, 10)
}

export function dietInputs(profile) {
  const target = nutritionTargets(profile)
  if (!target || !Object.hasOwn(diets, profile.dietType) || !Number.isInteger(profile.mealsPerDay) ||
      profile.mealsPerDay < 1 || profile.mealsPerDay > 8) throw new Error('Complete your eligible nutrition profile and meal preferences first.')
  const text = (profile.allergies ?? '').trim().toLowerCase()
  const tokens = allergyTokens(text)
  if (text && !tokens.length && !['none','no allergies'].includes(text)) throw new Error('Enter each allergy by name.')
  const allergies = tokens.map(t => Object.hasOwn(aliases, t) ? aliases[t] : t)
  if (allergies.some(t => !recognized.has(t))) throw new Error('An allergy in your profile is unrecognized. Check its spelling or list individual ingredients before generating a plan.')
  return { version: 1, calories: target.calories, protein: target.protein, floor: profile.sex === 'male' ? 1500 : 1200,
    diet: profile.dietType, meals: profile.mealsPerDay, cuisine: (profile.cuisine ?? '').trim().toLowerCase(), allergies: [...new Set(allergies)].sort() }
}

function portions(recipe, calories, protein) {
  const [name, cuisine, main, side, fixed] = recipe
  const a = ingredients[main], b = ingredients[side]
  let fixedKcal = 0, fixedProtein = 0
  for (const [id, grams] of Object.entries(fixed)) {
    fixedKcal += ingredients[id].calories * grams / 100
    fixedProtein += ingredients[id].protein * grams / 100
  }
  let best
  for (let g = 40; g <= (main === 'egg' ? 200 : 350); g += 5) {
    const h = Math.max(30, Math.min(450, 5 * Math.round((calories - fixedKcal - a.calories * g / 100) * 20 / b.calories)))
    const kcal = fixedKcal + (a.calories * g + b.calories * h) / 100
    const prot = fixedProtein + (a.protein * g + b.protein * h) / 100
    const score = Math.abs(kcal / calories - 1) * 2 + Math.abs(prot / protein - 1)
    if (!best || score < best.score) best = { name, cuisine, score, calories: kcal, protein: prot,
      ingredients: { [main]: g, [side]: h, ...fixed } }
  }
  return best
}

function allowedRecipes(inputs) {
  const excluded = new Set([...diets[inputs.diet], ...inputs.allergies].map(allergyOptionKey))
  return recipes.filter(([, , main, side, fixed]) =>
    [main, side, ...Object.keys(fixed)].every(id => ingredients[id].tags.every(tag => !excluded.has(allergyOptionKey(tag)))))
}

function meetsTargets(inputs, calories, protein) {
  return calories >= Math.max(inputs.floor, inputs.calories * .95) && calories <= inputs.calories * 1.05 &&
    protein >= inputs.protein * .9 && protein <= inputs.protein * 1.1
}

function savedMeal({ name, calories, protein, ingredients }) {
  return { name, calories: +calories.toFixed(6), protein: +protein.toFixed(6), ingredients }
}

const includesMeat = meal => ['chicken','fish'].some(id=>Object.hasOwn(meal.ingredients,id))

export function generateDiet(inputs, week, requireMeat=false) {
  const allowed = allowedRecipes(inputs)
  const count = inputs.meals
  const candidates = allowed.map(r => portions(r, Math.max(inputs.calories, inputs.floor * 1.012) / count, inputs.protein / count))
  const within = (cal, prot) => meetsTargets(inputs, cal, prot)
  const offset = candidates.length ? Math.floor(Date.parse(week) / 86400000) % candidates.length : 0
  const ordered = [...candidates.slice(offset), ...candidates.slice(0, offset)]
  // A higher-protein meal can balance a lower-protein meal on the same day.
  let seed, bestScore = Infinity
  for (const a of ordered) for (const b of ordered) {
    for (let n = 1; n <= count; n++) {
      if(requireMeat && !includesMeat(a) && (n===count || !includesMeat(b))) continue
      const cal = n * a.calories + (count - n) * b.calories
      const prot = n * a.protein + (count - n) * b.protein
      const score = Math.abs(cal / inputs.calories - 1) + Math.abs(prot / inputs.protein - 1)
      if (score < bestScore && within(cal, prot)) {
        bestScore = score
        seed = [...Array(n).fill(a), ...Array(count - n).fill(b)]
      }
    }
  }
  if (!seed) throw new Error('The current recipes could not meet your targets with these preferences and meal count.')
  const schedule = []
  const frequency = new Map()
  for (let day = 0; day < 7; day++) {
    const meals = [...seed]
    let calories = meals.reduce((v, m) => v + m.calories, 0)
    let protein = meals.reduce((v, m) => v + m.protein, 0)
    for (let slot = 0; slot < count; slot++) {
      const original = meals[slot]
      const rank = m => (frequency.get(m.name) ?? 0) +
        meals.filter((other, i) => i !== slot && other.name === m.name).length * 4 +
        (inputs.cuisine && !inputs.cuisine.includes(m.cuisine) ? 1.5 : 0) + m.score
      let best = original
      for (const candidate of ordered) {
        if(requireMeat && !includesMeat(candidate) && !meals.some((m,i)=>i!==slot && includesMeat(m))) continue
        if (within(calories - original.calories + candidate.calories, protein - original.protein + candidate.protein) &&
            rank(candidate) < rank(best)) best = candidate
      }
      calories += best.calories - original.calories
      protein += best.protein - original.protein
      meals[slot] = best
      frequency.set(best.name, (frequency.get(best.name) ?? 0) + 1)
    }
    schedule.push(meals.map(savedMeal))
  }
  return { week, inputs, days: schedule }
}

export function mealAlternatives(plan, day, slot) {
  const meals = plan.days[day]
  if (!meals?.[slot]) return []
  const others = meals.filter((_, i) => i !== slot)
  const calories = others.reduce((n, m) => n + m.calories, 0)
  const protein = others.reduce((n, m) => n + m.protein, 0)
  const inputs = { ...plan.inputs, diet: plan.dayDiets?.[day] ?? plan.inputs.diet }
  const options = []
  for (const recipe of allowedRecipes(inputs)) {
    if (recipe[0] === meals[slot].name) continue
    const candidate = savedMeal(portions(recipe, Math.max(1, inputs.calories - calories), Math.max(1, inputs.protein - protein)))
    if(plan.dayDiets?.[day]==='non_veg' && !includesMeat(candidate) && !others.some(includesMeat)) continue
    if (meetsTargets(inputs, calories + candidate.calories, protein + candidate.protein)) options.push(candidate)
  }
  return options
}

export function changeDayDiet(plan, {day,diet}) {
  if (plan?.inputs.diet !== 'mixed' || !['veg','non_veg'].includes(diet) || !plan.days[day]) throw new Error('Open a mixed meal plan first.')
  if ((plan.dayDiets?.[day] ?? 'veg') === diet) return plan
  const meals = generateDiet({...plan.inputs,diet},plan.week,diet==='non_veg').days[day]
  return {...plan, dayDiets:{...plan.dayDiets,[day]:diet},days:plan.days.map((items,index)=>index===day ? meals : items)}
}

export function applyMealSwap(plan, { day, slot, from, to }) {
  const current = plan?.days[day]?.[slot]
  if (!current) throw new Error('Your plan changed. Reload the meal plan.')
  if (current.name === to) return plan
  const next = mealAlternatives(plan, day, slot).find(m => m.name === to)
  if (current.name !== from || !next) throw new Error('That swap is no longer available. Reload the meal plan.')
  return { ...plan, days: plan.days.map((meals, d) => d === day ? meals.map((m, i) => i === slot ? next : m) : meals) }
}

export function weeklyShoppingList(plan) {
  const totals = new Map()
  for (const meals of plan.days) for (const meal of meals) {
    for (const [id, grams] of Object.entries(meal.ingredients)) totals.set(id, (totals.get(id) ?? 0) + grams)
  }
  return [...totals].map(([id, grams]) => ({ id, name: ingredients[id].name, grams }))
    .sort((a, b) => a.name.localeCompare(b.name))
}
