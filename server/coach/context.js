import { SPLITS, WORKOUT } from '../../src/data.js'
import { isSessionComplete } from '../account-data.js'
import { recentWindow } from './safety.js'

export async function getProfile(db, userId) {
  return db.profile.findUnique({
    where: { userId },
    select: {
      goal: true, experience: true, days: true, equipment: true, sessionMinutes: true,
      age: true, sex: true, heightCm: true, bodyweightKg: true, activity: true,
      bodyFatPercent: true, nutritionSafety: true, nutritionTarget: { select: { calories: true } },
    },
  })
}

export function getPlan(profile) {
  const split = SPLITS[profile?.days]
  if (!split) return null
  return {
    name: split.name, days: split.days, schedule: split.schedule, goal: profile.goal,
    experience: profile.experience, equipment: profile.equipment, sessionMinutes: profile.sessionMinutes,
    workoutScreen: { name: 'Full Body A', exercises: WORKOUT.map(({ name, sets, reps }) => ({ name, sets, reps })) },
  }
}

export async function getRecentLogs(db, userId, timezone) {
  const sessions = await db.workoutSession.findMany({
    where: { userId, date: recentWindow(new Date(), timezone) },
    orderBy: { date: 'desc' },
    take: 14,
    select: { date: true, sets: {
      where: { done: true },
      select: { exerciseSlug: true, setNumber: true, done: true, reps: true, weightKg: true },
    } },
  })
  return sessions.map(({ date, sets }) => ({
    date, completed: isSessionComplete(sets), loggedSetCount: sets.length,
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
    const completed = logs.filter(log => log.completed).length
    const sets = logs.reduce((total, log) => total + log.loggedSetCount, 0)
    return 'In the last 14 days you logged ' + sets + ' sets across ' + logs.length +
      ' sessions. You completed ' + completed + ' of those sessions. Your latest log was ' + logs[0].date + '.'
  }
  if (/\b(plan|week|schedule|next session|what should i train)\b/i.test(question)) {
    if (!plan) return 'Finish onboarding to see your weekly split here.'
    return 'Your saved split is ' + plan.name + ' (' + plan.days +
      '). The current Workout screen opens the Full Body A session. See Plan for your full weekly schedule.'
  }
  if (exercises.length) {
    return 'Here are matching exercises from GymForge. Open a result to see its instructions and equipment.'
  }
  return 'AI replies are unavailable. I can still summarise your plan and training logs or find exercises in the library.'
}
