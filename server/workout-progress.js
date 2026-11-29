import { prisma } from './db.js'
import { progressWindow, workoutProgress } from '../src/lib/workoutProgress.js'

export async function accountWorkoutProgress(userId, slugs, before) {
  const done = { done: true, exerciseSlug: { in: slugs } }
  const [sessions, best, profile] = await Promise.all([
    prisma.workoutSession.findMany({
      where: {
        userId, skippedAt: null, date: { gte: progressWindow(before), lt: before },
        sets: { some: done },
      },
      select: {
        date: true, prescription: true, sets: {
          where: done, select: { exerciseSlug: true, setNumber: true, reps: true, rpe: true, weightKg: true, done: true },
        },
      },
    }),
    prisma.sessionSet.groupBy({
      by: ['exerciseSlug', 'weightKg'],
      where: { ...done, session: { userId, date: { lt: before } } },
      _max: { reps: true },
    }),
    prisma.profile.findUnique({ where: { userId }, select: { planStartDate: true } }),
  ])
  return workoutProgress(slugs, sessions, best.map(set => ({ ...set, reps: set._max.reps })), before, profile?.planStartDate)
}
