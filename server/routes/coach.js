import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../db.js'
import { requireAuth } from '../auth/middleware.js'
import { accountError, recordId, writeAccount } from '../account-data.js'
import { coachBoundary, reviewCoachReply } from '../coach/safety.js'
import { coachConfig, REPLY_RESERVE_MICROS } from '../coach/provider.js'
import { getProfile, getPlan, getRecentLogs, searchExercises, localCoachReply } from '../coach/context.js'

const router = Router()
const wrap = fn => (req, res, next) => fn(req, res, next).catch(next)
const MAX_DAILY_MESSAGES = 12
const timezoneField = z.string().max(80).refine(value => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value })
    return true
  } catch {
    return false
  }
}, 'Invalid time zone')
const replyLimit = z.object({
  text: z.string().trim().min(1).max(600),
  conversationId: recordId.optional(),
  timezone: timezoneField.optional(),
})
const summary = { id: true, title: true, updatedAt: true }
const messageFields = { id: true, role: true, text: true }

router.use(requireAuth)

router.get('/conversations', wrap(async (req, res) => {
  const conversations = await prisma.coachConversation.findMany({
    where: { userId: req.userId }, select: summary, orderBy: { updatedAt: 'desc' }, take: 30,
  })
  res.json({ conversations, aiEnabled: Boolean(coachConfig()) })
}))

router.get('/conversations/:id', wrap(async (req, res) => {
  const id = recordId.parse(req.params.id)
  const conversation = await prisma.coachConversation.findFirst({
    where: { id, userId: req.userId },
    select: { ...summary, messages: { select: messageFields, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 80 } },
  })
  if (!conversation) throw accountError(404, 'NOT_FOUND', 'Conversation not found')
  res.json({ ...conversation, messages: conversation.messages.reverse() })
}))

async function reserveReply(tx, cap, now) {
  const month = now.toISOString().slice(0, 7)
  const reserved = await tx.$queryRaw`
    INSERT INTO "ai_budgets" ("month", "reservedMicros") VALUES (${month}, ${REPLY_RESERVE_MICROS})
    ON CONFLICT ("month") DO UPDATE
      SET "reservedMicros" = "ai_budgets"."reservedMicros" + EXCLUDED."reservedMicros"
      WHERE "ai_budgets"."reservedMicros" + EXCLUDED."reservedMicros" <= ${cap}
    RETURNING "month"
  `
  return reserved.length > 0
}

router.post('/messages', wrap(async (req, res) => {
  const { text, conversationId, timezone } = replyLimit.parse(req.body)
  const userId = req.userId
  const provider = coachConfig()
  const now = new Date()
  const turn = await writeAccount(userId, async tx => {
    const profile = await getProfile(tx, userId)
    const count = await tx.coachMessage.count({
      where: { role: 'user', createdAt: { gte: new Date(now.getTime() - 86_400_000) }, conversation: { userId } },
    })
    if (count >= MAX_DAILY_MESSAGES) throw accountError(429, 'COACH_LIMIT', 'You’ve used your 12 coach messages for the past 24 hours.')
    const conversation = conversationId
      ? await tx.coachConversation.findFirst({ where: { id: conversationId, userId } })
      : await tx.coachConversation.create({ data: { userId, title: text.slice(0, 65) } })
    if (!conversation) throw accountError(404, 'NOT_FOUND', 'Conversation not found')
    if (conversation.pendingUntil > now) throw accountError(409, 'COACH_BUSY', 'A reply is already in progress for this chat.')
    const history = await tx.coachMessage.findMany({
      where: { conversationId: conversation.id }, select: messageFields,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 8,
    })
    const boundary = coachBoundary(text, profile, history.length > 0)
    const useAI = !boundary && provider && await reserveReply(tx, provider.monthlyMicros, now)
    const message = await tx.coachMessage.create({
      data: { conversationId: conversation.id, role: 'user', text }, select: messageFields,
    })
    await tx.coachConversation.update({
      where: { id: conversation.id },
      data: { pendingMessageId: message.id, pendingUntil: new Date(now.getTime() + 45_000) },
    })
    return { id: conversation.id, message, profile, history: history.reverse(), boundary, useAI }
  })

  res.set({ 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' })
  const emit = (type, data) => {
    if (!res.destroyed) res.write(JSON.stringify({ type, ...data }) + '\n')
  }
  emit('started', { conversationId: turn.id, message: turn.message })
  try {
    let answer = turn.boundary
    let exercises = []
    if (!answer) {
      const [plan, logs, matches] = await Promise.all([
        getPlan(prisma, userId), getRecentLogs(prisma, userId, timezone), searchExercises(prisma, text),
      ])
      exercises = matches
      const context = { plan, logs, exercises }
      if (turn.useAI) {
        // Exclude sensitive or out-of-scope turns and constrain the history sent to the provider.
        const history = turn.history
          .filter(message => !coachBoundary(message.text, turn.profile, true))
          .map(message => ({ role: message.role, text: message.text.slice(0, 500) }))
        try {
          const modelContext = {
            ...context,
            logs: logs.map(log => ({ ...log, sets: log.sets.slice(0, 5) })),
          }
          answer = reviewCoachReply(await provider.answer(modelContext, history, text))
        } catch {
          answer = localCoachReply(text, context)
        }
      } else {
        answer = localCoachReply(text, context)
      }
    }
    const reply = await writeAccount(userId, async tx => {
      const claimed = await tx.coachConversation.updateMany({
        where: { id: turn.id, userId, pendingMessageId: turn.message.id },
        data: { pendingMessageId: null, pendingUntil: null },
      })
      if (claimed.count !== 1) return null
      return tx.coachMessage.create({
        data: { conversationId: turn.id, role: 'assistant', text: answer }, select: messageFields,
      })
    })
    if (reply) emit('reply', { message: reply, exercises })
    else emit('error', { message: 'This reply expired. Send your question again.' })
  } catch {
    emit('error', { message: 'The coach couldn’t finish this reply. Try again in a moment.' })
  } finally {
    try {
      await prisma.coachConversation.updateMany({
        where: { id: turn.id, userId, pendingMessageId: turn.message.id },
        data: { pendingMessageId: null, pendingUntil: null },
      })
    } catch {
      // The lease expires automatically if the database is temporarily unavailable.
    }
    res.end()
  }
}))

export default router
