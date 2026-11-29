import { createHash } from 'node:crypto'
import { generatePlan, PLAN_VERSION, planInputs } from '../src/lib/workoutPlan.js'

const withDays = {
  days: { orderBy: { weekday: 'asc' }, include: { exercises: { orderBy: { position: 'asc' } } } },
}

function planView(row) {
  const { profileKey, name, equipment, minutes, reasons, days } = row
  return {
    version: profileKey, name, equipment, minutes, reasons,
    days: days.map(day => ({
      index: day.weekday, name: day.name, exercises: day.exercises.map(exercise => exercise.prescription),
    })),
  }
}

export async function accountWorkoutPlan(db, userId, { save = false, draft = false } = {}) {
  const [profile, favourites, stored] = await Promise.all([
    db.profile.findUnique({ where: { userId }, select: {
      days: true, experience: true, goal: true, equipment: true, sessionMinutes: true, injuries: true,
    } }),
    db.userFavourite.findMany({ where: { userId }, select: { exercise: { select: { slug: true } } } }),
    db.workoutPlan.findUnique({ where: { userId }, include: withDays }),
  ])
  if (!profile) return { plan: null, needsGeneration: false }
  const input = planInputs(profile, favourites.map(({ exercise }) => exercise.slug))
  const profileKey = createHash('sha256').update(JSON.stringify([PLAN_VERSION, input])).digest('hex')
  if (stored?.profileKey === profileKey) return { plan: planView(stored), needsGeneration: false }
  if (!save && !draft) return { plan: null, needsGeneration: true }
  const plan = generatePlan(input)
  if (draft) return { plan, needsGeneration: true }

  const { name, equipment, minutes, reasons } = plan
  const data = {
    profileKey, name, equipment, minutes, reasons,
    days: { create: plan.days.map(day => ({
      weekday: day.index, name: day.name, exercises: { create: day.exercises.map((exercise, position) => ({
        position, exerciseSlug: exercise.id, prescription: exercise,
      })) },
    })) },
  }
  if (stored) await db.planDay.deleteMany({ where: { planId: stored.id } })
  const row = await db.workoutPlan.upsert({
    where: { userId }, create: { userId, ...data }, update: data, include: withDays,
  })
  return { plan: planView(row), needsGeneration: false }
}
