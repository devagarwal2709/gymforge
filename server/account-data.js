import { z } from 'zod'
import { prisma } from './db.js'
import { ACTIVITY } from '../src/lib/nutrition.js'
import { legacyWorkout, workoutComplete } from '../src/lib/workoutPlan.js'

export const localDate = z.string().refine(value => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(value)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}, 'Use a valid date in YYYY-MM-DD format')

export const profileInput = z.object({
  goal: z.enum(['lose_fat', 'build_muscle', 'get_stronger']).nullable().optional(),
  experience: z.enum(['never', 'under_6mo', 'over_6mo']).nullable().optional(),
  days: z.enum(['3', '4', '5', '6']).nullable().optional(),
  equipment: z.enum(['full_gym', 'home_gym', 'bodyweight']).nullable().optional(),
  unit: z.enum(['kg', 'lbs']),
  bodyweightKg: z.number().finite().positive(),
  injuries: z.string().optional(),
  nutritionGoal: z.enum(['lose_fat', 'build_muscle', 'get_stronger']).nullable().optional(),
  age: z.number().int().min(1).max(120).nullable().optional(),
  sex: z.enum(['male', 'female']).nullable().optional(),
  heightCm: z.number().finite().min(80).max(250).nullable().optional(),
  bodyFatPercent: z.number().finite().min(3).max(70).nullable().optional(),
  activity: z.enum(Object.keys(ACTIVITY)).nullable().optional(),
  nutritionMode: z.enum(['estimate', 'log', 'later']).optional(),
  nutritionSafety: z.enum(['standard', 'pregnant_or_breastfeeding', 'professional_support', 'prefer_not']).nullable().optional(),
  sessionMinutes: z.number().int().min(15).max(180).nullable().optional(),
  dietType: z.enum(['veg', 'eggetarian', 'non_veg', 'vegan', 'mixed']).nullable().optional(),
  allergies: z.string().max(500).nullable().optional(),
  cuisine: z.string().max(100).nullable().optional(),
  mealsPerDay: z.number().int().min(1).max(8).nullable().optional(),
  planStartDate: localDate.nullable().optional(),
  trainingWeekdays: z.array(z.number().int().min(0).max(6)).max(6)
    .refine(days => new Set(days).size === days.length, 'Choose each day once').optional(),
  exerciseSwaps: z.record(z.string().min(1).max(200), z.string().min(1).max(200))
    .refine(swaps => Object.keys(swaps).length <= 200, 'Too many exercise preferences').optional(),
})

export const recordId = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/, 'Invalid record ID')
export const exerciseSlug = z.string().min(1).max(200)

export const setInput = z.object({
  exerciseSlug,
  setNumber: z.number().int().positive(),
  done: z.boolean(),
  reps: z.number().int().min(1).max(999).nullable(),
  rpe: z.number().int().min(1).max(10).nullable().optional(),
  weightKg: z.number().finite().nonnegative().nullable(),
})
export function exerciseSlot(prescription, set) {
  return (prescription ?? legacyWorkout).exercises
    .find(exercise => exercise.id === set.exerciseSlug && set.setNumber <= exercise.sets)
}

export function isSessionComplete(sets, prescription) {
  return workoutComplete(prescription, (slug, number) => sets.some(set =>
    set.exerciseSlug === slug && set.setNumber === number && set.done))
}

export const sessionView = session => ({
  ...session, completed: !session.skippedAt && !session.endedEarlyAt && isSessionComplete(session.sets, session.prescription),
})

export function setValues(set, exerciseId, timed) {
  const loggedLift = set.done && !timed
  return {
    exerciseId,
    reps: loggedLift ? set.reps : null,
    rpe: loggedLift ? set.rpe ?? null : null,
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
