import { z } from 'zod'
import { prisma } from './db.js'
import { WARMUP, WORKOUT } from '../src/data.js'
import { ACTIVITY } from '../src/lib/nutrition.js'
import { librarySlug } from '../src/data/workoutExercises.js'

export const localDate = z.string().refine(value => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(value)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}, 'Use a valid date in YYYY-MM-DD format')

export const profileInput = z.object({
  goal: z.enum(['lose_fat', 'build_muscle', 'get_stronger']),
  experience: z.enum(['never', 'under_6mo', 'over_6mo']),
  days: z.enum(['3', '4', '5']),
  equipment: z.enum(['full_gym', 'home_gym', 'bodyweight']),
  unit: z.enum(['kg', 'lbs']),
  bodyweightKg: z.number().finite().positive(),
  injuries: z.string(),
  age: z.number().int().min(1).max(120).nullable().optional(),
  sex: z.enum(['male', 'female']).nullable().optional(),
  heightCm: z.number().finite().min(80).max(250).nullable().optional(),
  bodyFatPercent: z.number().finite().min(3).max(70).nullable().optional(),
  activity: z.enum(Object.keys(ACTIVITY)).nullable().optional(),
  nutritionSafety: z.enum(['standard', 'pregnant_or_breastfeeding', 'professional_support', 'prefer_not']).nullable().optional(),
  sessionMinutes: z.number().int().min(15).max(180).nullable().optional(),
  dietType: z.enum(['veg', 'eggetarian', 'non_veg', 'vegan']).nullable().optional(),
  allergies: z.string().max(500).nullable().optional(),
  cuisine: z.string().max(100).nullable().optional(),
  mealsPerDay: z.number().int().min(1).max(8).nullable().optional(),
  planStartDate: localDate.optional(),
})

export const recordId = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/, 'Invalid record ID')
export const exerciseSlug = z.string().min(1).max(200)

const slotCounts = new Map([WARMUP, ...WORKOUT].map(ex => [librarySlug(ex.id), ex.sets]))
const warmupSlug = librarySlug(WARMUP.id)
export const setInput = z.object({
  exerciseSlug,
  setNumber: z.number().int().positive(),
  done: z.boolean(),
  reps: z.number().int().min(1).max(999).nullable(),
  weightKg: z.number().finite().nonnegative().nullable(),
})
export const validSetSlot = set => set.setNumber <= (slotCounts.get(set.exerciseSlug) ?? 0)
export const MAX_SESSION_SETS = [...slotCounts.values()].reduce((total, count) => total + count, 0)

export function isSessionComplete(sets) {
  return WORKOUT.every(ex => {
    const slug = librarySlug(ex.id)
    return Array.from({ length: ex.sets }, (_, i) => i + 1)
      .every(number => sets.some(set => set.exerciseSlug === slug && set.setNumber === number && set.done))
  })
}

export const sessionView = session => ({ ...session, completed: isSessionComplete(session.sets) })

export function setValues(set, exerciseId) {
  const loggedLift = set.done && set.exerciseSlug !== warmupSlug
  return {
    exerciseId,
    reps: loggedLift ? set.reps : null,
    weightKg: loggedLift ? set.weightKg : null,
    done: set.done,
  }
}

export function accountError(status, code, message) {
  return Object.assign(new Error(message), { accountError: true, status, code })
}

// Serialise writes for this account so import and ordinary saves cannot race past each other.
export async function writeAccount(userId, write) {
  try {
    return await prisma.$transaction(async tx => {
      const [user] = await tx.$queryRaw`
        SELECT "localImportDecidedAt" FROM "users" WHERE "id" = ${userId} FOR UPDATE
      `
      if (!user) throw accountError(401, 'UNAUTHORIZED', 'Please log in')
      return write(tx, user)
    }, { timeout: 15000 })
  } catch (err) {
    if (err.code === 'P2002') throw accountError(409, 'CONFLICT', 'This record already exists')
    throw err
  }
}
