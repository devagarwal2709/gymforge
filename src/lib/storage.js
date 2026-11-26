import { WARMUP, WORKOUT } from '../data.js'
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
  completed: WORKOUT.every(ex => Array.from({ length: ex.sets }, (_, i) => session[ex.id]?.sets?.[i])
    .every(set => set?.done === true)),
}))

export function getBrowserImport() {
  const profile = getProfile()
  const favourites = getFavourites()
  const sessions = browserSessions().flatMap(({ date, session }) => {
    const sets = [WARMUP, ...WORKOUT].flatMap(ex => Array.from({ length: ex.sets }, (_, i) => {
      const set = session[ex.id]?.sets?.[i]
      if (typeof set?.done !== 'boolean') return null
      return {
        exerciseSlug: librarySlug(ex.id), setNumber: i + 1, done: set.done,
        reps: Number.isInteger(set.reps) && set.reps >= 1 && set.reps <= 999 ? set.reps : null,
        weightKg: Number.isFinite(set.weight) && set.weight >= 0 ? set.weight : null,
      }
    }).filter(Boolean))
    return sets.length ? [{ date, sets }] : []
  })
  return profile || favourites.length || sessions.length ? { profile, favourites, sessions } : null
}

// Same simple formula as Phase 2. Checkpoint 6 replaces this with a proper BMR engine.
export function calcNutrition(kg, goal) {
  const tdee = Math.round(kg * 22 * 1.55)
  const [adj, mult] = goal === 'lose_fat' ? [-300, 2.4] : goal === 'build_muscle' ? [200, 2.2] : [100, 2.2]
  const calories = Math.round((tdee + adj) / 50) * 50
  const protein = Math.round(kg * mult)
  const fat = Math.round((calories * 0.28) / 9)
  const carbs = Math.round((calories - protein * 4 - fat * 9) / 4)
  return { calories, protein, carbs, fat }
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
