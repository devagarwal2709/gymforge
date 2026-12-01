import { currentWeekDays } from '../../src/lib/makeup.js'
import { readCustomSessions } from '../custom-sessions.js'
import { isSessionComplete } from '../account-data.js'
import { accountWorkoutPlan } from '../workout-plans.js'
import { recentWindow } from './safety.js'

export async function getProfile(db, userId) {
  return db.profile.findUnique({
    where: { userId },
    select: {
      goal: true, nutritionGoal: true, experience: true, days: true, equipment: true, sessionMinutes: true,
      age: true, sex: true, heightCm: true, bodyweightKg: true, activity: true,
      bodyFatPercent: true, nutritionMode: true, nutritionSafety: true, adaptiveMaintenance: true, dietType: true, allergies: true, cuisine: true, mealsPerDay: true, planStartDate: true, createdAt: true, nutritionTarget: { select: { calories: true } },
    },
  })
}

export async function getPlan(db, userId,today=new Date().toISOString().slice(0,10)) {
  const { plan } = await accountWorkoutPlan(db, userId, { draft: true })
  return plan && {
    name: plan.name, equipment: plan.equipment, sessionMinutes: plan.minutes,
    days: currentWeekDays(plan,today).map(({ name, exercises, index }) => ({
      index, name, exercises: exercises.map(({ name, sets, repRange }) => ({ name, sets, repRange })),
    })),
  }
}

export async function getRecentLogs(db, userId, timezone) {
  const sessions = await db.workoutSession.findMany({
    where: { userId, date: recentWindow(new Date(), timezone), sets: { some: { done: true } } },
    orderBy: { date: 'desc' },
    take: 14,
    select: { date: true, skippedAt: true, prescription: true, sets: {
      where: { done: true },
      select: { exerciseSlug: true, setNumber: true, done: true, reps: true, weightKg: true },
    } },
  })
  const custom = await readCustomSessions(db,userId,recentWindow(new Date(),timezone))
  return [...sessions,...custom].sort((a,b)=>b.date.localeCompare(a.date)).map(({ date, sets, prescription, skippedAt, custom, completed }) => ({
    date, custom: Boolean(custom), completed: custom ? completed : !skippedAt && isSessionComplete(sets, prescription), loggedSetCount: sets.length,
    sets: sets.slice(0, 20).map(({ exerciseSlug, reps, weightKg }) => ({ exerciseSlug, reps, weightKg })),
  }))
}

export async function searchExercises(db, question) {
  const words = [...new Set(question.toLowerCase().match(/[a-z]{3,}/g) || [])]
    .filter(word => !['what', 'about', 'should', 'the', 'show', 'and', 'exercise', 'exercises', 'training', 'with', 'how', 'for', 'can', 'workout', 'find', 'search', 'library', 'current', 'plan', 'logs', 'from', 'last', 'weeks', 'two', 'summarise', 'recent'].includes(word))
    .slice(0, 6)
  if (!words.length) return []
  return db.exercise.findMany({
    where: { OR: words.map(word => ({ name: { contains: word, mode: 'insensitive' } })) },
    orderBy: [{ level: 'asc' }, { name: 'asc' }],
    take: 4,
    select: { name: true, slug: true, level: true, equipment: true },
  })
}

export function localCoachReply(question, { plan, logs, exercises }) {
  if (/\b(logs?|history|progress|recent|last|logged)\b/i.test(question)) {
    if (!logs.length) return 'You have no logged sessions in the last 14 days. Log a set on the Workout page to get started.'
    const completed = new Set(logs.filter(log => log.completed).map(log=>log.date)).size
    const sets = logs.reduce((total, log) => total + log.loggedSetCount, 0)
    return 'In the last 14 days you logged ' + sets + ' sets across ' + logs.length +
      ' sessions. Completed training days: ' + completed + '. Your latest log was ' + logs[0].date + '.'
  }
  if (/\b(plan|week|schedule|next session|what should i train)\b/i.test(question)) {
    if (!plan) return 'Finish onboarding to see your weekly split here.'
    const week = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
    const days = plan.days.filter(day => day.exercises.length)
    if (!days.length) return 'Your plan has no scheduled workouts. Open Plan to see which preferences or restrictions apply.'
    return 'Your plan is ' + plan.name + ' (' + plan.sessionMinutes + ' min per session).\n\n' +
      days.map(day => week[day.index] + ' · ' + day.exercises.map(ex => ex.name).join(', ')).join('\n')
  }
  if (exercises.length) {
    return 'Here are matching exercises from LiftStreak. Open a result to see its instructions and equipment.'
  }
  return 'Try asking about your weekly plan, your food diary today, or how to log workout effort.'
}
