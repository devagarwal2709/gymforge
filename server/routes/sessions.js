import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../db.js'
import { requireAuth } from '../auth/middleware.js'
import {
  accountError, isSessionComplete, localDate, recordId, sessionView, setInput, setValues, validSetSlot, writeAccount,
} from '../account-data.js'
import { librarySlug } from '../../src/data/workoutExercises.js'

const router = Router()
const wrap = fn => (req, res, next) => fn(req, res, next).catch(next)
router.use(requireAuth)

const dateRange = z.object({ from: localDate.optional(), to: localDate.optional(), summary: z.literal('1').optional() })
  .refine(({ from, to }) => !from || !to || from <= to, { path: ['to'], message: 'End date must be on or after start date' })
const createInput = z.object({ id: recordId, date: localDate })
const updateInput = z.object({ notes: z.string().max(2000).nullable() })
const logInput = setInput.extend({ id: recordId })
  .refine(validSetSlot, { path: ['setNumber'], message: 'Unknown workout exercise or set' })
  .refine(set => !set.done || set.exerciseSlug === librarySlug('warmup') || set.reps !== null,
    { path: ['reps'], message: 'Enter the reps you completed' })

async function findSession(db, id, userId) {
  const session = await db.workoutSession.findFirst({ where: { id, userId } })
  if (!session) throw accountError(404, 'NOT_FOUND', 'Workout session not found')
  return session
}

router.get('/', wrap(async (req, res) => {
  const { from, to, summary } = dateRange.parse(req.query)
  const where = { userId: req.userId, date: { gte: from, lte: to } }
  if (summary) {
    const sessions = await prisma.workoutSession.findMany({
      where,
      select: { date: true, sets: { select: { exerciseSlug: true, setNumber: true, done: true } } },
    })
    return res.json({ sessions: sessions.map(({ date, sets }) => ({ date, completed: isSessionComplete(sets) })) })
  }
  const sessions = await prisma.workoutSession.findMany({
    where,
    include: { sets: true },
    orderBy: { date: 'desc' },
  })
  res.json({ sessions: sessions.map(sessionView) })
}))

router.post('/', wrap(async (req, res) => {
  const { id, date } = createInput.parse(req.body)
  const userId = req.userId
  const { session, created } = await writeAccount(userId, async tx => {
    const byId = await tx.workoutSession.findFirst({ where: { id, userId }, include: { sets: true } })
    if (byId && byId.date !== date) throw accountError(409, 'CONFLICT', 'Session ID is already used for another date')
    const existing = byId || await tx.workoutSession.findUnique({
      where: { userId_date: { userId, date } }, include: { sets: true },
    })
    if (existing) return { session: existing, created: false }
    return {
      session: await tx.workoutSession.create({ data: { id, date, userId }, include: { sets: true } }),
      created: true,
    }
  })
  res.status(created ? 201 : 200).json({ session: sessionView(session) })
}))

router.patch('/:id', wrap(async (req, res) => {
  const id = recordId.parse(req.params.id)
  const data = updateInput.parse(req.body)
  const session = await writeAccount(req.userId, async tx => {
    await findSession(tx, id, req.userId)
    return tx.workoutSession.update({ where: { id }, data, include: { sets: true } })
  })
  res.json({ session: sessionView(session) })
}))

router.post('/:id/sets', wrap(async (req, res) => {
  const sessionId = recordId.parse(req.params.id)
  const body = logInput.parse(req.body)
  const session = await writeAccount(req.userId, async tx => {
    const current = await findSession(tx, sessionId, req.userId)
    const exercise = await tx.exercise.findUnique({ where: { slug: body.exerciseSlug }, select: { id: true } })
    if (!exercise) throw accountError(404, 'NOT_FOUND', 'Exercise not found')
    const slot = { sessionId, exerciseSlug: body.exerciseSlug, setNumber: body.setNumber }
    const data = setValues(body, exercise.id)
    await tx.sessionSet.upsert({
      where: { sessionId_exerciseSlug_setNumber: slot },
      create: { id: body.id, ...slot, ...data },
      update: data,
    })
    const sets = await tx.sessionSet.findMany({ where: { sessionId } })
    const finishedAt = isSessionComplete(sets) ? current.finishedAt || new Date() : null
    return tx.workoutSession.update({ where: { id: sessionId }, data: { finishedAt }, include: { sets: true } })
  })
  res.json({ session: sessionView(session) })
}))

export default router
