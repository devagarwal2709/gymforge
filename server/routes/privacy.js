import { Router } from 'express'
import argon2 from 'argon2'
import { z } from 'zod'
import { prisma } from '../db.js'
import { requireAuth } from '../auth/middleware.js'
import { clearAuthCookies } from '../auth/tokens.js'

const router = Router()
router.use(requireAuth)
const wrap = fn => (req,res,next) => fn(req,res).catch(next)
router.post('/consent', wrap(async (req,res) => {
  z.object({ consent: z.literal(true) }).parse(req.body)
  await prisma.user.update({ where: {id:req.userId}, data:{privacyConsentAt:new Date()} })
  res.json({saved:true})
}))
router.get('/export', wrap(async (req,res) => {
  const account = await prisma.user.findUniqueOrThrow({where:{id:req.userId},select:{
    id:true,email:true,createdAt:true,updatedAt:true,privacyConsentAt:true,localImportDecidedAt:true,
    profile:{include:{nutritionTarget:true}}, sessions:{include:{sets:true}}, favourites:{include:{exercise:{select:{slug:true,name:true}}}},
    workoutPlan:{include:{days:{include:{exercises:true}}}}, coachConversations:{include:{messages:true}},
    customWorkouts:true,bodyMetrics:true,mealPlans:{include:{items:true}},mealLogs:{include:{items:true}},mealPresets:true,
    behaviourEvents:true,reminderSettings:true,notifications:true,
  }})
  res.set('Cache-Control','no-store').attachment('liftstreak-account.json').json(account)
}))
router.delete('/', wrap(async (req,res) => {
  const {password} = z.object({password:z.string().min(1).max(128)}).parse(req.body)
  const user = await prisma.user.findUnique({where:{id:req.userId}})
  if (!user || !(await argon2.verify(user.passwordHash,password))) return res.status(403).json({error:{code:'PASSWORD_REQUIRED',message:'Enter your current password.'}})
  await prisma.user.delete({where:{id:req.userId}})
  clearAuthCookies(res)
  res.json({deleted:true})
}))
export default router
