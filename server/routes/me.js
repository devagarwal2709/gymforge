import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { decisionKey, upcomingDecision } from '../../src/lib/makeup.js'
import { trainingSnapshot } from '../training-snapshot.js'
import { mondayOf } from '../../src/lib/behaviour.js'
import { metricInput } from './body-progress.js'
import { customEntry } from './custom-workouts.js'
import { diaryImport, importDiary } from './meals.js'
import { prisma } from '../db.js'
import { keepAdaptiveMaintenance, nutritionTargets } from '../../src/lib/nutrition.js'
import { requireAuth } from '../auth/middleware.js'
import {
  accountError, exerciseSlug, exerciseSlot, localDate, profileInput, setInput, setValues, writeAccount,
} from '../account-data.js'
import { hasTrainingProfile, legacyWorkout, plannedExercises } from '../../src/lib/workoutPlan.js'

const router = Router()
const wrap = fn => (req, res, next) => fn(req, res, next).catch(next)
router.use(requireAuth)

const importedWorkout = z.object({
  name: z.string().min(1).max(80),
  shortened: z.boolean().optional(),
  recovery: z.boolean().optional(),
  makeupFrom:localDate.optional(), skipReason:z.enum(['sick','injured','travelling','other']).optional(),
  exercises: z.array(z.object({
    id: exerciseSlug.refine(slug => plannedExercises.has(slug) || legacyWorkout.exercises.some(ex => ex.id === slug),
      'Unknown workout exercise'),
    sets: z.number().int().min(1).max(5),
    reps: z.union([z.number().int().min(1).max(20), z.literal('5 min')]),
    repRange: z.string().max(12),
    restSeconds: z.number().int().min(30).max(180),
    cue: z.string().max(200).optional(),
    mistake: z.string().max(200).optional(),
    reason: z.string().max(240).optional(),
    swapAdjusted: z.boolean().optional(),
  })).min(1).max(8).refine(exercises => new Set(exercises.map(exercise => exercise.id)).size === exercises.length, 'Duplicate exercise'),
}).transform(({ name, shortened, recovery, makeupFrom, skipReason, exercises }) => ({
  name, ...(makeupFrom?{makeupFrom}:{}), ...(skipReason?{skipReason}:{}), shortened: Boolean(shortened), recovery: Boolean(recovery), exercises: exercises.map(exercise => {
    const source = plannedExercises.get(exercise.id)
    if (!source) {
      const known = legacyWorkout.exercises.find(item => item.id === exercise.id)
      if (known.timed) return known
      const reps = typeof exercise.reps === 'number' ? exercise.reps : known.reps
      return { ...known, sets: exercise.sets, reps }
    }
    const { name, equipment, primary, pattern } = source
    const reps = typeof exercise.reps === 'number' ? exercise.reps : 8
    return { ...exercise, name, equipment, reps, muscles: primary.join(' Â· '), pattern }
  }),
}))
const importSession = z.object({
  date: localDate,
  skipped: z.boolean().optional(),
  endedEarly: z.boolean().optional(),
  prescription: importedWorkout.optional(),
  sets: z.array(setInput).max(24),
}).refine(({ sets }) => new Set(sets.map(set => `${set.exerciseSlug}:${set.setNumber}`)).size === sets.length,
  { path: ['sets'], message: 'Duplicate set in session' })
  .refine(({ sets, prescription }) => sets.every(set => exerciseSlot(prescription, set)),
    { path: ['sets'], message: 'Unknown workout exercise or set' })
  .refine(({ sets, prescription }) => sets.length > 0 || Boolean(prescription),
    { path: ['sets'], message: 'This workout is empty' })
const importInput = z.discriminatedUnion('action', [
  z.object({ action: z.literal('skip') }),
  z.object({
    action: z.literal('import'),
    profile: profileInput.nullable(),
    custom: z.array(customEntry).max(20000).optional(),
    diary: diaryImport.optional(),
    metrics: z.array(metricInput).optional(),
    coaching: z.object({
      makeup:z.array(z.object({source:localDate,appliedOn:localDate,name:z.string().max(80),kind:z.enum(['move','easy','spread','skip']),reason:z.string().max(20).nullable(),upcoming:z.boolean().optional(),
        changes:z.array(z.object({date:localDate,workout:importedWorkout,details:z.array(z.string().max(150)).max(12)})).max(7)
      })).max(2000).optional(),
      freezes: z.array(localDate), schedules: z.array(z.object({ date: localDate, weekdays: z.array(z.number().int().min(0).max(6)).max(7) })),
      minute:z.number().int().min(0).max(1439).optional(),weekdays:z.array(z.number().int().min(0).max(6)).max(7).optional(),
      minutesByDay: z.record(z.string().regex(/^[0-6]$/), z.number().int().min(0).max(1439)).optional(),
      weeklyGoal: z.number().int().min(0).max(7).optional(),
      pausedUntil: localDate.nullable().optional(),reminders: z.boolean(), zone: z.string().max(80).refine(zone => {
        try { new Intl.DateTimeFormat('en', { timeZone: zone }); return true } catch { return false }
      }),
    }).optional(),
    sessions: z.array(importSession),
    favourites: z.array(exerciseSlug).max(2000),
  }),
]).refine(body => body.action === 'skip' || new Set(body.sessions.map(session => session.date)).size === body.sessions.length,
  { path: ['sessions'], message: 'Duplicate session date' })

const accountSelect = {
  privacyConsentAt: true, id: true, email: true, createdAt: true, localImportDecidedAt: true,
  profile: { include: { nutritionTarget: true } },
  _count: { select: { sessions: true, favourites: true, mealLogs: true, mealPresets: true, bodyMetrics: true, customWorkouts: true } },
}
const canImport = account => !account.localImportDecidedAt && !account.profile &&
  account._count.sessions === 0 && account._count.favourites === 0 && account._count.mealLogs === 0 && account._count.mealPresets === 0 && account._count.bodyMetrics === 0 && account._count.customWorkouts === 0

router.get('/', wrap(async (req, res) => {
  const account = await prisma.user.findUnique({ where: { id: req.userId }, select: accountSelect })
  if (!account) throw accountError(401, 'UNAUTHORIZED', 'Please log in')
  const { id, email, createdAt, profile } = account
  res.json({ user: { id, email, createdAt, privacyConsentAt: account.privacyConsentAt }, profile, canImport: canImport(account) })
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
  const training = hasTrainingProfile({ ...current, ...fields })
  const weekdays = fields.trainingWeekdays ?? current?.trainingWeekdays ?? []
  const days = fields.days ?? current?.days
  if (fields.trainingWeekdays?.length && weekdays.length !== Number(days)) {
    throw accountError(400, 'BAD_REQUEST', 'Choose the same number of weekdays as workouts in your plan.')
  }
  const start = training ? current?.planStartDate ?? planStartDate ??
    (hasTrainingProfile(current) ? current.createdAt : new Date()).toISOString().slice(0, 10) : null
  const data = { ...fields, ...(weekdays.length !== Number(days) ? { trainingWeekdays: [] } : {}),
    planStartDate: start, adaptiveMaintenance: keepAdaptiveMaintenance(current, { ...current, ...fields }) }
  const profile = current
    ? await tx.profile.update({ where: { userId }, data })
    : await tx.profile.create({ data: { injuries: '', ...data, userId } })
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
  if (data.coaching) {
    const { freezes, schedules, reminders, zone,minute,weekdays,minutesByDay,pausedUntil,weeklyGoal } = data.coaching
    await tx.behaviourEvent.createMany({ data: [
      ...freezes.map(date => ({ userId, type: 'freeze', key: mondayOf(date), payload: { date } })),
      ...schedules.map(payload => ({ userId, type: 'schedule', key: payload.date, payload })),
      ...(weeklyGoal ? [{ userId, type: 'weekly-goal', key: 'days', payload: { days: weeklyGoal } }] : []),
    ], skipDuplicates: true })
    if (reminders) await tx.reminderSettings.create({ data: { userId, zone, minute:minute ?? 1080,
      weekdays: weekdays ?? schedules.at(-1)?.weekdays ?? [], minutesByDay, pausedUntil } })
  }
  if (data.metrics?.length) await tx.bodyMetric.createMany({ data: data.metrics.map(row => ({ ...row, userId })) })
  if (data.custom?.length) await tx.customWorkoutEntry.createMany({data:data.custom.map(row => ({...row,userId})),skipDuplicates:true})
  await importDiary(tx, userId, data.diary)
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
      data: sessions.map(({ id, date, prescription, skipped, endedEarly }) => ({
        id, userId, date, startedAt: null, prescription, skippedAt: skipped ? new Date() : null,
        endedEarlyAt: endedEarly && !skipped ? new Date() : null,
      })),
    })
    await tx.sessionSet.createMany({
      data: sessions.flatMap(({ id, sets, prescription }) => sets.map(set => ({
        sessionId: id,
        exerciseSlug: set.exerciseSlug,
        setNumber: set.setNumber,
        ...setValues(set, exerciseIds.get(set.exerciseSlug) ?? null, exerciseSlot(prescription, set).timed),
      }))),
    })
  }
  const favourites = [...new Set(data.favourites)].filter(slug => exerciseIds.has(slug))
  if (favourites.length) {
    await tx.userFavourite.createMany({
      data: favourites.map(slug => ({ userId, exerciseId: exerciseIds.get(slug) })),
    })
  }
  for(const decision of data.coaching?.makeup ?? []){
    // Preserve historical choices. Only a currently valid server preview may alter pending workouts.
    const {source,appliedOn,kind,reason,name,changes,upcoming}=decision
    const now=new Intl.DateTimeFormat('sv-SE',{timeZone:data.coaching.zone}).format(new Date())
    let type='makeup.archive',payload={source,appliedOn,kind,reason,name,changes, ...(upcoming ? { upcoming } : {})}
    if(mondayOf(now)===mondayOf(source) && (source<now || upcoming)){
      const {plan,result}=await trainingSnapshot(tx,userId,now,data.coaching.zone)
      let match
      if (upcoming) {
        try { match = upcomingDecision(result, now, source, changes[0]?.date, plan?.version) } catch {}
      } else match=result.offer?.source===source && result.offer.options.find(o=>decisionKey(o)===decisionKey(decision))
      if(match){type='makeup';payload={...payload,...match,version:plan.version}}
    }
    await tx.behaviourEvent.createMany({data:[{userId,type,key:source,payload}],skipDuplicates:true})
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
