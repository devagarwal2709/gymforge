import { z } from 'zod'
import { Router } from 'express'
import { prisma } from '../db.js'
import { requireAuth } from '../auth/middleware.js'
import { accountError, localDate, writeAccount } from '../account-data.js'
import { applyMealSwap, dietInputs, generateDiet, weekStart } from '../../src/lib/dietPlan.js'

const router = Router()
router.use(requireAuth)

async function current(db, userId, week, save) {
  const profile = await db.profile.findUnique({ where: { userId } })
  let inputs
  try { inputs = dietInputs(profile) } catch (err) {
    throw accountError(422, 'DIET_PREFERENCES', err.message)
  }
  const signature = JSON.stringify(inputs)
  const where = { userId_week: { userId, week } }
  const stored = await db.mealPlan.findUnique({ where, include: { items: { orderBy: [{ day: 'asc' }, { slot: 'asc' }] } } })
  if (stored?.signature === signature) {
    const days = Array.from({ length: 7 }, () => [])
    for (const item of stored.items) days[item.day].push(item.meal)
    return { week, inputs, days }
  }
  if (!save) return null
  let plan
  try { plan = generateDiet(inputs, week) } catch (err) { throw accountError(422, 'NO_MATCHING_PLAN', err.message) }
  const row = await db.mealPlan.upsert({ where, create: { userId, week, signature }, update: { signature } })
  await db.mealPlanItem.deleteMany({ where: { planId: row.id } })
  await db.mealPlanItem.createMany({ data: plan.days.flatMap((meals, day) => meals.map((meal, slot) => ({ planId: row.id, day, slot, meal }))) })
  return plan
}

router.get('/current', async (req, res, next) => {
  try { res.json({ plan: await current(prisma, req.userId, weekStart(localDate.parse(req.query.date)), false) }) }
  catch (err) { next(err) }
})
router.post('/generate', async (req, res, next) => {
  try {
    const week = weekStart(localDate.parse(req.body?.date))
    res.json({ plan: await writeAccount(req.userId, tx => current(tx, req.userId, week, true)) })
  } catch (err) { next(err) }
})
const swapInput = z.object({ date: localDate, day: z.number().int().min(0).max(6), slot: z.number().int().min(0).max(7),
  from: z.string().min(1).max(120), to: z.string().min(1).max(120) })

router.post('/swap', async (req, res, next) => {
  try {
    const change = swapInput.parse(req.body)
    const userId = req.userId, week = weekStart(change.date)
    const plan = await writeAccount(userId, async tx => {
      const stored = await current(tx, userId, week, false)
      let updated
      try { updated = applyMealSwap(stored, change) }
      catch (err) { throw accountError(409, 'PLAN_CHANGED', err.message) }
      if (updated !== stored) {
        await tx.mealPlanItem.updateMany({ where: { plan: { userId, week }, day: change.day, slot: change.slot },
          data: { meal: updated.days[change.day][change.slot] } })
      }
      return updated
    })
    res.json({ plan })
  } catch (err) { next(err) }
})
export default router
