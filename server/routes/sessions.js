import { combineDays } from '../../src/lib/customSessions.js'
import { readCustomSessions } from '../custom-sessions.js'
import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../db.js'
import { requireAuth } from '../auth/middleware.js'
import {
  accountError, exerciseSlug, exerciseSlot, isSessionComplete, localDate, recordId, sessionView, setInput, setValues, writeAccount,
} from '../account-data.js'
import { accountWorkoutPlan } from '../workout-plans.js'
import { scheduledWorkout } from '../../src/lib/workoutPlan.js'
import { adjustWorkout } from '../../src/lib/workoutAdjustments.js'
import { accountWorkoutProgress } from '../workout-progress.js'

const router = Router()
const wrap = fn => (req, res, next) => fn(req, res, next).catch(next)
router.use(requireAuth)

const dateRange = z.object({ from: localDate.optional(), to: localDate.optional(), summary: z.literal('1').optional() })
  .refine(({ from, to }) => !from || !to || from <= to, { path: ['to'], message: 'End date must be on or after start date' })
const createInput = z.object({ id: recordId, date: localDate, planVersion: z.string().regex(/^[a-f0-9]{64}$/).optional() })
const updateInput = z.object({ notes: z.string().max(2000).nullable() })
const revision = z.number().int().nonnegative().max(1_000_000)
const logInput = setInput.extend({ id: recordId, adjustmentVersion: revision.default(0) })
const actionInput = z.object({
  adjustmentVersion: revision,
  action: z.discriminatedUnion('type', [
    z.object({ type: z.literal('swap'), from: exerciseSlug, to: exerciseSlug, scope: z.enum(['today','future','both']).optional() }),
    z.object({ type: z.literal('skip'),reason:z.enum(['sick','injured','travelling','other']).optional() }),
    z.object({type:z.enum(['resume','shorten','finish'])}),
  ]),
})
const progressInput = z.object({
  before: localDate,
  slugs: z.string().max(1607).transform(value => value.split(',')).pipe(z.array(exerciseSlug).min(1).max(8)),
})

async function findSession(db, id, userId) {
  const session = await db.workoutSession.findFirst({ where: { id, userId } })
  if (!session) throw accountError(404, 'NOT_FOUND', 'Workout session not found')
  return session
}

function checkVersion(session, version) {
  if (session.adjustmentVersion !== version) {
    throw accountError(409, 'WORKOUT_CHANGED', 'Your workout changed in another tab. Reload to get the saved version.')
  }
}

async function saveCompletion(tx, current) {
  const sets = await tx.sessionSet.findMany({ where: { sessionId: current.id } })
  const completed = !current.skippedAt && isSessionComplete(sets, current.prescription)
  const finishedAt = completed ? current.finishedAt || new Date() : null
  return tx.workoutSession.update({ where: { id: current.id }, data: { finishedAt }, include: { sets: true } })
}

router.get('/progress', wrap(async (req, res) => {
  const { before, slugs } = progressInput.parse(req.query)
  res.json({ progress: await accountWorkoutProgress(req.userId, [...new Set(slugs)], before) })
}))

router.get('/', wrap(async (req, res) => {
  const { from, to, summary } = dateRange.parse(req.query)
  const where = { userId: req.userId, date: { gte: from, lte: to } }
  if (summary) {
    const sessions = await prisma.workoutSession.findMany({
      where,
      select: { date: true, skippedAt: true, endedEarlyAt: true, startedAt: true, prescription: true,
        sets: { select: { exerciseSlug: true, setNumber: true, done: true } } },
    })
    return res.json({ sessions: combineDays(sessions.map(({ date, sets, prescription, skippedAt, endedEarlyAt, startedAt }) => ({
      date, skipped: Boolean(skippedAt), endedEarly: Boolean(endedEarlyAt),
      started: Boolean(startedAt) || sets.some(set => set.done),
      completed: !skippedAt && !endedEarlyAt && isSessionComplete(sets, prescription),
    })), await readCustomSessions(prisma,req.userId,where.date)) })
  }
  const sessions = await prisma.workoutSession.findMany({
    where,
    include: { sets: true },
    orderBy: { date: 'desc' },
  })
  res.json({ sessions: sessions.map(sessionView) })
}))

router.post('/', wrap(async (req, res) => {
  const { id, date, planVersion } = createInput.parse(req.body)
  const userId = req.userId
  const { session, created } = await writeAccount(userId, async tx => {
    const byId = await tx.workoutSession.findFirst({ where: { id, userId }, include: { sets: true } })
    if (byId && byId.date !== date) throw accountError(409, 'CONFLICT', 'Session ID is already used for another date')
    const existing = byId || await tx.workoutSession.findUnique({
      where: { userId_date: { userId, date } }, include: { sets: true },
    })
    if (existing) return { session: existing, created: false }
    const { plan, needsGeneration } = await accountWorkoutPlan(tx, userId)
    if (needsGeneration || (plan && plan.version !== planVersion)) {
      throw accountError(409, 'PLAN_CHANGED', 'Your plan changed. Reload the workout and try again.')
    }
    if (!plan) throw accountError(409, 'PLAN_REQUIRED', 'Finish onboarding to get a workout plan.')
    const prescription = scheduledWorkout(plan, date)
    if (!prescription) throw accountError(409, 'REST_DAY', 'There is no workout scheduled for this day.')
    return {
      session: await tx.workoutSession.create({ data: { id, date, userId, prescription }, include: { sets: true } }),
      created: true,
    }
  })
  res.status(created ? 201 : 200).json({ session: sessionView(session) })
}))

router.post('/:id/reset', wrap(async(req,res)=>{
  const id=recordId.parse(req.params.id)
  const input=z.object({adjustmentVersion:revision, count:z.number().int().nonnegative()}).parse(req.body)
  const session=await writeAccount(req.userId,async tx=>{
    const current=await findSession(tx,id,req.userId)
    checkVersion(current,input.adjustmentVersion)
    const count=await tx.sessionSet.count({where:{sessionId:id,done:true}})
    if(count!==input.count)throw accountError(409,'WORKOUT_CHANGED','Your sets changed. Refresh before resetting.')
    await tx.sessionSet.deleteMany({where:{sessionId:id}})
    return tx.workoutSession.update({where:{id},data:{adjustmentVersion:{increment:1},finishedAt:null,endedEarlyAt:null,skippedAt:null},include:{sets:true}})
  })
  res.json({session:sessionView(session)})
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
    checkVersion(current, body.adjustmentVersion)
    if (current.skippedAt) throw accountError(409, 'WORKOUT_SKIPPED', 'Resume this workout before logging sets.')
    if (current.endedEarlyAt) throw accountError(409, 'WORKOUT_FINISHED', 'Resume this workout before logging sets.')
    const planned = exerciseSlot(current.prescription, body)
    if (!planned) throw accountError(400, 'BAD_REQUEST', 'This exercise or set is outside the saved workout.')
    if (body.done && !planned.timed && body.reps === null) {
      throw accountError(400, 'BAD_REQUEST', 'Enter the reps you completed.')
    }
    const exercise = await tx.exercise.findUnique({ where: { slug: body.exerciseSlug }, select: { id: true } })
    const slot = { sessionId, exerciseSlug: body.exerciseSlug, setNumber: body.setNumber }
    const data = setValues(body, exercise?.id ?? null, planned.timed)
    const update = { ...data }
    if (body.done && body.rpe === undefined && !planned.timed) delete update.rpe
    await tx.sessionSet.upsert({
      where: { sessionId_exerciseSlug_setNumber: slot },
      create: { id: body.id, ...slot, ...data },
      update,
    })
    return saveCompletion(tx, current)
  })
  res.json({ session: sessionView(session) })
}))

router.delete('/:id/sets/:slug/:number', wrap(async (req, res) => {
  const sessionId = recordId.parse(req.params.id)
  const slug = exerciseSlug.parse(req.params.slug)
  const setNumber = z.coerce.number().int().min(1).max(5).parse(req.params.number)
  const version = z.coerce.number().pipe(revision).parse(req.query.version)
  const session = await writeAccount(req.userId, async tx => {
    const current = await findSession(tx, sessionId, req.userId)
    checkVersion(current, version)
    if (current.skippedAt) throw accountError(409, 'WORKOUT_SKIPPED', 'Resume this workout before deleting sets.')
    if (current.endedEarlyAt) throw accountError(409, 'WORKOUT_FINISHED', 'Resume this workout before deleting sets.')
    await tx.sessionSet.deleteMany({ where: { sessionId, exerciseSlug: slug, setNumber } })
    return saveCompletion(tx, current)
  })
  res.json({ session: sessionView(session) })
}))

router.post('/:id/adjust', wrap(async (req, res) => {
  const sessionId = recordId.parse(req.params.id)
  const { adjustmentVersion, action } = actionInput.parse(req.body)
  const session = await writeAccount(req.userId, async tx => {
    const current = await findSession(tx, sessionId, req.userId)
    checkVersion(current, adjustmentVersion)
    const skipped = Boolean(current.skippedAt)
    const sets = await tx.sessionSet.findMany({ where: { sessionId } })
    const profile = action.type === 'swap' ? await tx.profile.findUnique({ where: { userId: req.userId } }) : null
    const endedEarly = Boolean(current.endedEarlyAt)
    const adjusted = adjustWorkout({ prescription: current.prescription, skipped, endedEarly }, sets, action, profile)
    if (adjusted.error) throw accountError(409, 'WORKOUT_LIMIT', adjusted.error)
    if (adjusted.swapPreference) {
      await tx.profile.update({ where: { userId: req.userId },
        data: { exerciseSwaps: { ...profile.exerciseSwaps, ...adjusted.swapPreference } } })
    }
    if (adjusted.prescription === current.prescription && adjusted.skipped === skipped && Boolean(adjusted.endedEarly) === endedEarly) return { ...current, sets }
    const record = await tx.workoutSession.update({
      where: { id: sessionId }, data: {
        prescription: adjusted.prescription,
        skippedAt: adjusted.skipped ? current.skippedAt ?? new Date() : null,
        endedEarlyAt: adjusted.endedEarly ? current.endedEarlyAt ?? new Date() : null,
        adjustmentVersion: { increment: 1 },
      },
    })
    return saveCompletion(tx, record)
  })
  res.json({ session: sessionView(session) })
}))

export default router
