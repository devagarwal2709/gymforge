import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../db.js'
import { requireAuth } from '../auth/middleware.js'
import { accountError, exerciseSlug, writeAccount } from '../account-data.js'
import { aliasMatches, trackingMode } from '../../src/lib/exerciseTracking.js'
import { catalogueTag } from '../../src/lib/workoutPlan.js'

const router = Router()

// Express 4 doesn't catch errors from async routes, so we forward them ourselves.
const wrap = fn => (req, res, next) => fn(req, res, next).catch(next)

const toListItem = e => ({
  slug: e.slug, name: e.name, mode: trackingMode(e), level: e.level, category: e.category, equipment: e.equipment, primary: e.primaryMuscles,
})
const toDetail = e => ({
  slug: e.slug, name: e.name, mode: trackingMode(e), level: e.level, force: e.force, mechanic: e.mechanic, movementPattern: catalogueTag(e),
  category: e.category, equipment: e.equipment, primary: e.primaryMuscles,
  secondary: e.secondaryMuscles, instructions: e.instructions, images: process.env.NODE_ENV === 'production' ? [] : e.images,
})

const pageSize = z.coerce.number().int().min(1).max(100)
const listQuery = z.object({
  q: z.string().trim().max(100).optional(),
  muscle: z.string().max(40).optional(),
  equipment: z.string().max(40).optional(),
  category: z.string().max(40).optional(),
  level: z.enum(['beginner', 'intermediate', 'expert']).optional(),
  sort: z.enum(['name-asc', 'name-desc']).default('name-asc'),
  slugs: z.string().max(4000).optional(), // comma-separated, used by the Favorites filter
  limit: pageSize.default(30),
  offset: z.coerce.number().int().min(0).default(0),
})

function exerciseFilters({ q, muscle, equipment, category, level, slugs }) {
  const words = (q || '').toLowerCase().split(/\s+/).filter(Boolean)
  return {
    AND: [
      ...(words.length ? [{ OR: [{ AND: words.map(w => ({ name: { contains: w, mode: 'insensitive' } })) }, { slug: { in: aliasMatches(q) } }] }] : []),
      ...(muscle ? [{ primaryMuscles: { has: muscle } }] : []),
      ...(equipment ? [{ equipment }] : []),
      ...(category ? [{ category }] : []),
      ...(level ? [{ level }] : []),
      ...(slugs ? [{ slug: { in: slugs.split(',').slice(0, 200) } }] : []),
    ],
  }
}

async function listExercises(where, { limit, offset, sort }) {
  const orderBy = [{ name: sort === 'name-desc' ? 'desc' : 'asc' }, { slug: 'asc' }]
  const [rows, total] = await prisma.$transaction([
    prisma.exercise.findMany({ where, orderBy, skip: offset, take: limit }),
    prisma.exercise.count({ where }),
  ])
  return { items: rows.map(toListItem), total, limit, offset }
}

// GET /api/v1/exercises?q=squat&muscle=quadriceps&equipment=barbell&category=strength&level=beginner
router.get('/', wrap(async (req, res) => {
  const query = listQuery.parse(req.query)
  res.json(await listExercises(exerciseFilters(query), query))
}))

// GET /api/v1/exercises/meta  -> options for the filter dropdowns
// (must be defined before '/:slug' so "meta" isn't treated as a slug)
router.get('/meta', wrap(async (req, res) => {
  const [muscles, equipment, categories, total] = await Promise.all([
    prisma.$queryRaw`SELECT DISTINCT unnest("primaryMuscles") AS muscle FROM exercises ORDER BY muscle`,
    prisma.exercise.findMany({ select: { equipment: true }, distinct: ['equipment'], orderBy: { equipment: 'asc' } }),
    prisma.exercise.findMany({ select: { category: true }, distinct: ['category'], orderBy: { category: 'asc' } }),
    prisma.exercise.count(),
  ])
  res.json({
    muscles: muscles.map(r => r.muscle),
    equipment: equipment.map(r => r.equipment),
    categories: categories.map(r => r.category),
    levels: ['beginner', 'intermediate', 'expert'],
    total,
  })
}))

const favouriteQuery = listQuery.omit({ slugs: true }).extend({
  limit: pageSize.optional(),
})

// Like /meta, this literal route must be before /:slug.
router.get('/favourites', requireAuth, wrap(async (req, res) => {
  const query = favouriteQuery.parse(req.query)
  if (query.limit === undefined) {
    const favourites = await prisma.userFavourite.findMany({
      where: { userId: req.userId }, select: { exercise: { select: { slug: true } } },
    })
    return res.json({ slugs: favourites.map(({ exercise }) => exercise.slug) })
  }
  const where = {
    ...exerciseFilters(query),
    favourites: { some: { userId: req.userId } },
  }
  res.json(await listExercises(where, query))
}))

async function changeFavourite(userId, slug, save) {
  return writeAccount(userId, async tx => {
    const exercise = await tx.exercise.findUnique({ where: { slug }, select: { id: true } })
    if (!exercise) throw accountError(404, 'NOT_FOUND', 'Exercise not found')
    const key = { userId, exerciseId: exercise.id }
    if (save) {
      await tx.userFavourite.upsert({ where: { userId_exerciseId: key }, create: key, update: {} })
    } else {
      await tx.userFavourite.deleteMany({ where: key })
    }
  })
}

router.post('/:slug/favourite', requireAuth, wrap(async (req, res) => {
  await changeFavourite(req.userId, exerciseSlug.parse(req.params.slug), true)
  res.json({ saved: true })
}))

router.delete('/:slug/favourite', requireAuth, wrap(async (req, res) => {
  await changeFavourite(req.userId, exerciseSlug.parse(req.params.slug), false)
  res.json({ saved: false })
}))

router.get('/:slug/alternatives', wrap(async (req, res) => {
  const slug = exerciseSlug.parse(req.params.slug)
  const exercise = await prisma.exercise.findUnique({ where: { slug }, select: { id: true } })
  if (!exercise) throw accountError(404, 'NOT_FOUND', 'Exercise not found')
  const alternatives = await prisma.exerciseAlternative.findMany({
    where: { exerciseId: exercise.id },
    select: { reason: true, alternative: { select: { slug: true, name: true, equipment: true } } },
    orderBy: { alternative: { name: 'asc' } },
  })
  res.json({ alternatives: alternatives.map(({ reason, alternative }) => ({ ...alternative, reason })) })
}))

// GET /api/v1/exercises/:slug  -> one exercise plus a few similar ones
router.get('/:slug', wrap(async (req, res) => {
  const e = await prisma.exercise.findUnique({ where: { slug: req.params.slug } })
  if (!e) {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Exercise not found' } })
  }
  const [similar, alternatives] = await Promise.all([e.primaryMuscles[0]
    ? await prisma.exercise.findMany({
        where: { slug: { not: e.slug }, equipment: e.equipment, primaryMuscles: { has: e.primaryMuscles[0] } },
        select: { slug: true, name: true },
        orderBy: { name: 'asc' },
        take: 4,
      })
    : [], prisma.exerciseAlternative.findMany({
      where: { exerciseId: e.id },
      select: { reason: true, alternative: { select: { slug: true, name: true, equipment: true } } },
      orderBy: { alternative: { name: 'asc' } },
      take: 6,
    })])
  res.json({ ...toDetail(e), similar, alternatives: alternatives.map(({ reason, alternative }) => ({ ...alternative, reason })) })
}))

export default router
