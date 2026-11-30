import { mealTotals, macros } from '../../src/lib/meals.js'
import { dietInputs, weekStart } from '../../src/lib/dietPlan.js'
import { coachingReview, trainingDays } from '../../src/lib/behaviour.js'
import { accountWorkoutPlan } from '../workout-plans.js'

const topics = [/load|progression|plateau|stronger|increase.*weight/i, /missed|re-entry|easy return|restart/i,
  /portion|grams|weigh.*food|serving/i, /swap|allerg|shopping/i, /effort|rpe|rep range/i,
  /trend|adaptive|weigh-in/i, /schedule|split|duration|workout days/i, /adherence|streak|consistency|freeze/i]

export function coachIntent(text) {
  if (/\b(shorter|shorten|longer|lengthen|change|make|set|switch|reduce|increase)\b/i.test(text) &&
      /\b(workouts?|sessions?|training)\b/i.test(text) && /\b(minutes?|mins?|shorter|shorten|longer|lengthen)\b/i.test(text)) return 'proposal'
  if (/meal plan|diet plan|planned meal|what.*planned.*eat/i.test(text)) return 'diet'
  if (/food diary|meal diary|meals? (?:I |did I )?log|logged (food|meals?|intake)|what did I eat|today.*intake/i.test(text)) return 'intake'
  if (/\b(find|search|look up|catalogue)\b.*\b(food|foods|rice|rajma|apple|dal|banana|chicken|tofu|yogurt)\b/i.test(text)) return 'food'
  if (/adherence|attendance|consistency|how consistent/i.test(text)) return 'adherence'
  return 'training'
}

export async function knowledge(db, text) {
  const vector = topics.map(re => Number(re.test(text)))
  if (!vector.some(Boolean)) return []
  const encoded = '{' + vector.join(',') + '}'
  return db.$queryRaw`SELECT replace(source,'GymForge','LiftStreak') AS source,replace(text,'GymForge','LiftStreak') AS text FROM kb_chunks WHERE coach_similarity(embedding,${encoded}::real[]) > 0.3
    ORDER BY coach_similarity(embedding,${encoded}::real[]) DESC,id LIMIT 2`
}

export async function searchFoods(db, text) {
  const stop = new Set('find search look up catalogue for the my a an food foods please in gymforge show me from'.split(' '))
  const terms = (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(w => !stop.has(w)).slice(0,4)
  if (!terms.length) return []
  return db.food.findMany({ where: { AND: terms.map(term => ({ name: { contains: term, mode: 'insensitive' } })) },
    take: 5, orderBy: [{ name: 'asc' },{ id: 'asc' }], select: { name: true, category: true, source: true,
      nutrients: { where: { code: '1003' }, select: { amount: true } } } })
}

export async function nutritionContext(db, userId, profile, today) {
  const [logs, plan] = await Promise.all([
    db.mealLog.findMany({ where: { userId, date: today }, select: { items: { select: { food: true, grams: true } } } }),
    db.mealPlan.findUnique({ where: { userId_week: { userId, week: weekStart(today) } }, include: {
      items: { where: { day: (new Date(today+'T12:00:00Z').getUTCDay()+6)%7 }, orderBy: { slot: 'asc' } } } }),
  ])
  const items = logs.flatMap(l => l.items)
  let meals = []
  if (plan && profile) {
    try { if (plan.signature === JSON.stringify(dietInputs(profile))) meals = plan.items.map(i => i.meal.name) } catch { /* Profile is incomplete. */ }
  }
  return { date: today, count: items.length, totals: mealTotals(items), meals }
}

export async function adherence(db, userId, today, logs, profile) {
  const [{plan}, changes, skipped] = await Promise.all([accountWorkoutPlan(db,userId,{ draft:true }),
    db.behaviourEvent.findMany({where:{userId,type:'schedule'},select:{payload:true}}),
    db.workoutSession.findFirst({where:{userId,date:today,skippedAt:{not:null}},select:{date:true}})])
  logs = logs.filter(log => !log.custom || log.completed)
  const sessions = skipped && !logs.some(l => l.date === today) ? [...logs,{date:today, skipped:true}] : logs.map(l => ({...l, skipped:!!skipped && l.date === today}))
  return coachingReview({ today, start: profile?.planStartDate ?? profile?.createdAt?.toISOString().slice(0,10) ?? today,
    weekdays: trainingDays(plan), sessions, schedules: changes.map(c => c.payload) })
}

export function proposePlanChange(text, profile) {
  if (!profile) return { answer: 'Finish onboarding to propose a workout change.' }
  const original = profile.sessionMinutes
  const current = original ?? 45
  const number = text.match(/(-?\d+(?:\.\d+)?)\s*[- ]?\s*(?:minutes?|mins?)\b/i)
  if (/\bby\s+\d/i.test(text)) return { answer: 'Tell me the final workout length in minutes.' }
  const to = number ? Number(number[1]) : /shorter|shorten/i.test(text) ? current-10 : /longer|lengthen/i.test(text) ? current+10 : null
  if (!Number.isInteger(to) || to < 15 || to > 180) return { answer: 'Choose a session length between 15 and 180 whole minutes.' }
  if (current === to) return { answer: `Your workouts already use a ${to}-minute time budget.` }
  return { answer: `Your current workout budget is ${current} minutes. I propose ${to} minutes for future workouts. Review the change below. Sessions already started keep their saved exercises.`,
    proposal: { kind:'sessionMinutes', from:original, to, status:'pending' } }
}

export function nutritionAnswer(intent, data, foods = []) {
  if (intent === 'food') return foods.length ? 'Food catalogue matches (protein per 100 g):\n' + foods.map(f =>
    f.name + ' · ' + (f.nutrients.length ? f.nutrients[0].amount + ' g' : 'unknown')).join('\n') : 'No catalogue matches. Try “Find food rajma” or search Nutrition.'
  if (intent === 'diet') return data.meals.length ? 'Your saved meals for ' + data.date + ':\n' + data.meals.map((m,i) => (i+1)+'. '+m).join('\n') : 'There is no current meal plan for today. Open Nutrition to build one from your saved preferences.'
  if (!data.count) return 'Your food diary has no entries for ' + data.date + '. Log a portion in Nutrition to see its contribution.'
  return `For ${data.date}, your diary contains ${data.count} food entries. Logged totals:\n` + data.totals.map(({ total, missing }, i) =>
    macros[i].label + ' · ' + (missing === data.count ? 'unknown' : Math.round(total*10)/10 + ' ' + macros[i].unit + (missing ? ' (partial)' : ''))).join('\n')
}
