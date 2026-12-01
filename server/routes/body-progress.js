import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../db.js'
import { accountError, localDate, writeAccount } from '../account-data.js'
import { requireAuth } from '../auth/middleware.js'
import { nutritionTargets } from '../../src/lib/nutrition.js'
import { adaptiveEstimate, measures, shiftDate } from '../../src/lib/bodyProgress.js'

export const metricInput = z.object({
  date: localDate, intakeComplete: z.boolean(),
  ...Object.fromEntries(Object.entries(measures).map(([key, { min, max }]) => [key, z.number().min(min).max(max).nullable()])),
})
async function progress(db, userId, today) {
  const [rows, profile, logs] = await Promise.all([
    db.bodyMetric.findMany({ where: { userId, date: { lte: today } }, orderBy: { date: 'asc' }, omit: { userId: true } }),
    db.profile.findUnique({ where: { userId } }),
    db.mealLog.findMany({ where: { userId, date: { gte: shiftDate(today, -21), lt: today } },
      select: { date: true, items: { select: { food: true, grams: true } } } }),
  ])
  const entries = logs.flatMap(log => log.items.map(item => ({ ...item, date: log.date })))
  return { rows, estimate: adaptiveEstimate(profile, rows, entries, today) }
}

const router = Router()
router.use(requireAuth)
const wrap = fn => (req, res, next) => fn(req, res).catch(next)
router.get('/measurements', wrap(async (req, res) => {
  const { from, to } = z.object({ from: localDate, to: localDate }).refine(range => range.from <= range.to, 'Choose a valid date range').parse(req.query)
  const rows = await prisma.bodyMetric.findMany({
    where: { userId: req.userId, date: { gte: from, lte: to } },
    select: { date: true, weightKg: true, waistCm: true, bodyFatPct: true },
    orderBy: { date: 'asc' },
  })
  res.json({ rows })
}))
router.get('/', wrap(async (req, res) => res.json(await progress(prisma, req.userId, localDate.parse(req.query.today)))))
router.put('/', wrap(async (req, res) => {
  const { date, ...values } = metricInput.parse(req.body)
  const empty = !values.intakeComplete && Object.keys(measures).every(key => values[key] == null)
  await writeAccount(req.userId, tx => empty
    ? tx.bodyMetric.deleteMany({ where: { userId: req.userId, date } })
    : tx.bodyMetric.upsert({ where: { userId_date: { userId: req.userId, date } },
    create: { userId: req.userId, date, ...values }, update: values }))
  res.json({ ok: true })
}))
router.post('/target', wrap(async (req, res) => {
  const { today, reset } = z.object({ today: localDate, reset: z.boolean() }).parse(req.body)
  await writeAccount(req.userId, async tx => {
    const maintenance = reset ? null : (await progress(tx, req.userId, today)).estimate.maintenance
    if (maintenance === undefined) throw accountError(422, 'INSUFFICIENT_DATA', 'More complete records are needed.')
    const existing = await tx.profile.findUnique({ where: { userId: req.userId } })
    if (!nutritionTargets(existing)) throw accountError(422, 'PROFILE_REQUIRED', 'An eligible nutrition profile is required.')
    const profile = await tx.profile.update({ where: { userId: req.userId }, data: { adaptiveMaintenance: maintenance } })
    const target = nutritionTargets(profile)
    await tx.nutritionTarget.upsert({ where: { profileId: profile.id }, create: { profileId: profile.id, ...target }, update: target })
  })
  res.json({ ok: true })
}))
export default router
