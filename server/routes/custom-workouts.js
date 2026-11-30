import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../db.js'
import { requireAuth } from '../auth/middleware.js'
import { localDate, writeAccount } from '../account-data.js'

const router = Router()
router.use(requireAuth)
const wrap = fn => (req,res,next) => fn(req,res).catch(next)
const name = z.string().trim().min(1).max(100)
const mode = z.enum(['reps','weight','time','distance'])
const movement = z.object({ slug: z.string().min(1).max(200), name, mode }).strict()
const measuredSet = z.object({
  loggedAt:z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER), sessionId: z.string().uuid(), sessionName: name, exercise: movement,
  reps: z.number().int().min(1).max(10000).optional(),
  weightKg: z.number().min(0).max(2000).optional(),
  seconds: z.number().int().min(1).max(86400).optional(),
  distanceKm: z.number().positive().max(1000).optional(),
}).strict().superRefine((set,ctx) => {
  const fields = { reps:['reps'], weight:['reps','weightKg'], time:['seconds'], distance:['seconds','distanceKm'] }[set.exercise.mode]
  for (const key of ['reps','weightKg','seconds','distanceKm']) {
    if ((set[key] !== undefined) !== fields.includes(key)) ctx.addIssue({code:'custom',path:[key],message:'Enter the measurements for this exercise.'})
  }
})
const base = z.object({ id:z.string().uuid(), date:localDate })
export const customEntry = z.discriminatedUnion('kind',[
  base.extend({kind:z.literal('set'), payload:measuredSet}),
  base.extend({kind:z.literal('routine'), payload:z.object({name, exercises:z.array(movement).min(1).max(40)})}),
  base.extend({kind:z.literal('movement'), payload:movement}),
])
const fields = {id:true, kind:true, date:true, payload:true}
router.get('/',wrap(async (req,res) => {
  const {kind,from,to}=z.object({kind:z.enum(['routine','movement','set']),from:localDate.optional(),to:localDate.optional()}).parse(req.query)
  if(kind==='set' && (!from || !to || from>to)) return res.status(400).json({error:{code:'BAD_RANGE',message:'Choose a workout date range.'}})
  const rows=await prisma.customWorkoutEntry.findMany({where:{userId:req.userId,kind,...(from && to ? {date:{gte:from,lte:to}} : {})},select:fields,orderBy:[{createdAt:'asc'},{id:'asc'}]})
  res.json({rows})
}))
router.post('/',wrap(async (req,res)=>{
  const row=customEntry.parse(req.body)
  await writeAccount(req.userId, tx => tx.customWorkoutEntry.createMany({data:[{...row,userId:req.userId}],skipDuplicates:true}))
  const saved=await prisma.customWorkoutEntry.findUniqueOrThrow({where:{userId_id:{userId:req.userId,id:row.id}},select:fields})
  res.json(saved)
}))
export default router
