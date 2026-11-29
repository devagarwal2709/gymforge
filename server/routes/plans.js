import { Router } from 'express'
import { prisma } from '../db.js'
import { requireAuth } from '../auth/middleware.js'
import { trainingDays } from '../../src/lib/behaviour.js'
import { localDate, writeAccount } from '../account-data.js'
import { accountWorkoutPlan } from '../workout-plans.js'

const router = Router()
const wrap = fn => (req, res, next) => fn(req, res, next).catch(next)
router.use(requireAuth)

router.get('/current', wrap(async (req, res) => {
  res.json(await accountWorkoutPlan(prisma, req.userId))
}))

router.post('/generate', wrap(async (req, res) => {
  const date = localDate.parse(req.body?.date ?? new Date().toISOString().slice(0,10))
  const result = await writeAccount(req.userId, async tx => {
    const result = await accountWorkoutPlan(tx, req.userId, { save: true })
    if (result.plan) {
      const payload = { date, weekdays: trainingDays(result.plan) }
      await tx.behaviourEvent.upsert({ where: { userId_type_key: { userId: req.userId, type: 'schedule', key: date } },
        create: { userId: req.userId, type: 'schedule', key: date, payload }, update: { payload } })
    }
    return result
  })
  res.json(result)
}))

export default router
