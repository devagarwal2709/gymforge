import { guestCustomEntries } from './customWorkoutData.js'
import { legacyWorkout, workoutComplete } from './workoutPlan.js'
import { browserMetrics } from './bodyData.js'
import { browserDiaryImport } from './mealData.js'
import { librarySlug } from '../data/workoutExercises.js'

export const read = (k, fallback = null) => {
  try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback } catch { return fallback }
}
export const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} }

// Local date (not UTC) so the day changes at your midnight
export const dateKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export const getProfile = () => read('gf_profile')
export const sessionKey = date => 'gf_session_' + date
export const getFavourites = () => {
  const favourites = read('gf_favorites', [])
  return Array.isArray(favourites)
    ? [...new Set(favourites.filter(slug => typeof slug === 'string' && slug.length > 0 && slug.length <= 200).map(librarySlug))]
    : []
}

function browserSessions() {
  let keys
  try {
    keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))
  } catch {
    return []
  }
  const sessions = []
  for (const key of keys) {
    const date = key?.match(/^gf_session_(\d{4}-\d{2}-\d{2})$/)?.[1]
    if (!date) continue
    const parsed = new Date(date)
    if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) continue
    const session = read(key)
    if (session) sessions.push({ date, session })
  }
  return sessions
}

export const getBrowserHistory = () => browserSessions().map(({ date, session }) => ({
  date,
  skipped: Boolean(session.skipped),
  endedEarly: Boolean(session.endedEarly),
  started: Boolean(session.startedAt) || (session.prescription ?? legacyWorkout).exercises.some(exercise =>
    browserEntry(session, exercise.id)?.sets?.some(set => set?.done)),
  completed: !session.skipped && !session.endedEarly && workoutComplete(session.prescription, (slug, number) =>
    browserEntry(session, slug)?.sets?.[number - 1]?.done === true),
}))

export function browserEntry(session, slug) {
  if (!session) return undefined
  if (session.prescription) return session.entries?.[slug]
  const legacy = legacyWorkout.exercises.find(exercise => exercise.id === slug)
  return legacy && session[legacy.guide]
}

export function getBrowserWorkoutSessions(before) {
  return browserSessions().flatMap(({ date, session }) => {
    if (before && date >= before) return []
    const { prescription } = session
    const sets = (prescription ?? legacyWorkout).exercises.flatMap(ex => Array.from({ length: ex.sets }, (_, i) => {
      const set = browserEntry(session, ex.id)?.sets?.[i]
      if (typeof set?.done !== 'boolean') return null
      return {
        exerciseSlug: ex.id, setNumber: i + 1, done: set.done,
        reps: Number.isInteger(set.reps) && set.reps >= 1 && set.reps <= 999 ? set.reps : null,
        rpe: Number.isInteger(set.rpe) && set.rpe >= 1 && set.rpe <= 10 ? set.rpe : null,
        weightKg: Number.isFinite(set.weight) && set.weight >= 0 ? set.weight : null,
      }
    }).filter(Boolean))
    return sets.length || prescription ? [{ date, prescription, sets, startedAt: session.startedAt,
      skipped: Boolean(session.skipped), endedEarly: Boolean(session.endedEarly) }] : []
  })
}

export function getBrowserImport() {
  const profile = getProfile()
  const favourites = getFavourites()
  const sessions = getBrowserWorkoutSessions()
  const custom = guestCustomEntries()
  const diary = browserDiaryImport()
  const metrics = browserMetrics()
  const coaching = { freezes: read('gf_freezes', []), schedules: read('gf_training_schedules', []),
    reminders: read('gf_reminders', false), zone: Intl.DateTimeFormat().resolvedOptions().timeZone,...read('gf_reminder_settings',{}),
    makeup:read('gf_makeup',[]), weeklyGoal:read('gf_weekly_goal', 0) }
  return profile || favourites.length || sessions.length || custom.length || diary || metrics.length || coaching.freezes.length || coaching.reminders || coaching.weeklyGoal
    ? { profile, favourites, sessions, custom, diary, metrics, coaching } : null
}

export function getStreak(sessions, today = new Date()) {
  const done = new Set(sessions.filter(session => session.completed).map(session => session.date))
  const todayDone = done.has(dateKey(today))
  const c = new Date(today)
  if (!todayDone) c.setDate(c.getDate() - 1)
  let streak = 0
  while (done.has(dateKey(c))) { streak++; c.setDate(c.getDate() - 1) }
  return { streak, done, todayDone }
}
