import { Router } from 'express'
import { prisma } from '../db.js'
import { requireAuth } from '../auth/middleware.js'
import { writeAccount } from '../account-data.js'
import { accountWorkoutPlan } from '../workout-plans.js'

const router = Router()
const wrap = fn => (req, res, next) => fn(req, res, next).catch(next)
router.use(requireAuth)

router.get('/current', wrap(async (req, res) => {
  res.json(await accountWorkoutPlan(prisma, req.userId))
}))

router.post('/generate', wrap(async (req, res) => {
  const result = await writeAccount(req.userId, tx => accountWorkoutPlan(tx, req.userId, { save: true }))
  res.json(result)
}))

export default router
