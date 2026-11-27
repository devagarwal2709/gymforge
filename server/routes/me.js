import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { prisma } from '../db.js'
import { nutritionTargets } from '../../src/lib/nutrition.js'
import { requireAuth } from '../auth/middleware.js'
import {
  accountError, exerciseSlug, localDate, MAX_SESSION_SETS, profileInput, setInput, setValues, validSetSlot, writeAccount,
} from '../account-data.js'

const router = Router()
const wrap = fn => (req, res, next) => fn(req, res, next).catch(next)
router.use(requireAuth)

const importSession = z.object({
  date: localDate,
  sets: z.array(setInput.refine(validSetSlot, 'Unknown workout exercise or set')).min(1).max(MAX_SESSION_SETS),
}).refine(({ sets }) => new Set(sets.map(set => `${set.exerciseSlug}:${set.setNumber}`)).size === sets.length,
  { path: ['sets'], message: 'Duplicate set in session' })
const importInput = z.discriminatedUnion('action', [
  z.object({ action: z.literal('skip') }),
  z.object({
    action: z.literal('import'),
    profile: profileInput.nullable(),
    sessions: z.array(importSession),
    favourites: z.array(exerciseSlug).max(2000),
  }),
]).refine(body => body.action === 'skip' || new Set(body.sessions.map(session => session.date)).size === body.sessions.length,
  { path: ['sessions'], message: 'Duplicate session date' })

const accountSelect = {
  id: true, email: true, createdAt: true, localImportDecidedAt: true,
  profile: { include: { nutritionTarget: true } },
  _count: { select: { sessions: true, favourites: true } },
}
const canImport = account => !account.localImportDecidedAt && !account.profile &&
  account._count.sessions === 0 && account._count.favourites === 0

router.get('/', wrap(async (req, res) => {
  const account = await prisma.user.findUnique({ where: { id: req.userId }, select: accountSelect })
  if (!account) throw accountError(401, 'UNAUTHORIZED', 'Please log in')
  const { id, email, createdAt, profile } = account
  res.json({ user: { id, email, createdAt }, profile, canImport: canImport(account) })
}))

router.patch('/', wrap(async (req, res) => {
  const update = profileInput.partial().parse(req.body)
  const userId = req.userId
  const profile = await writeAccount(userId, async tx => {
    const current = await tx.profile.findUnique({ where: { userId } })
    return saveProfile(tx, userId, current ? update : profileInput.parse(update), current)
  })
  res.json({ profile })
}))

async function saveProfile(tx, userId, update, current = null) {
  const { planStartDate, ...fields } = update
  const start = current?.planStartDate ?? planStartDate ?? (current?.createdAt ?? new Date()).toISOString().slice(0, 10)
  const data = { ...fields, planStartDate: start }
  const profile = current
    ? await tx.profile.update({ where: { userId }, data })
    : await tx.profile.create({ data: { ...data, userId } })
  const target = nutritionTargets(profile)
  if (target) {
    await tx.nutritionTarget.upsert({
      where: { profileId: profile.id },
      create: { profileId: profile.id, ...target },
      update: target,
    })
  } else {
    await tx.nutritionTarget.deleteMany({ where: { profileId: profile.id } })
  }
  return { ...profile, nutritionTarget: target }
}

async function importData(tx, userId, data) {
  const slugs = new Set(data.favourites)
  for (const { sets } of data.sessions) {
    for (const set of sets) slugs.add(set.exerciseSlug)
  }
  const exercises = await tx.exercise.findMany({
    where: { slug: { in: [...slugs] } }, select: { id: true, slug: true },
  })
  const exerciseIds = new Map(exercises.map(({ slug, id }) => [slug, id]))
  const sessions = data.sessions.map(session => ({ ...session, id: randomUUID() }))
  if (data.profile) await saveProfile(tx, userId, data.profile)
  if (sessions.length) {
    await tx.workoutSession.createMany({
      data: sessions.map(({ id, date }) => ({ id, userId, date, startedAt: null })),
    })
    await tx.sessionSet.createMany({
      data: sessions.flatMap(({ id, sets }) => sets.map(set => ({
        sessionId: id,
        exerciseSlug: set.exerciseSlug,
        setNumber: set.setNumber,
        ...setValues(set, exerciseIds.get(set.exerciseSlug) ?? null),
      }))),
    })
  }
  const favourites = [...new Set(data.favourites)].filter(slug => exerciseIds.has(slug))
  if (favourites.length) {
    await tx.userFavourite.createMany({
      data: favourites.map(slug => ({ userId, exerciseId: exerciseIds.get(slug) })),
    })
  }
  return new Set(data.favourites).size - favourites.length
}

router.post('/local-import', wrap(async (req, res) => {
  const body = importInput.parse(req.body)
  const userId = req.userId
  const result = await writeAccount(userId, async (tx, user) => {
    if (user.localImportDecidedAt) return { imported: false, skippedFavourites: 0 }
    const account = await tx.user.findUnique({ where: { id: userId }, select: accountSelect })
    const imported = body.action === 'import' && canImport(account)
    const skippedFavourites = imported ? await importData(tx, userId, body) : 0
    await tx.user.update({ where: { id: userId }, data: { localImportDecidedAt: new Date() } })
    return { imported, skippedFavourites }
  })
  res.json(result)
}))

export default router
