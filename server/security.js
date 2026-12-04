import helmet from 'helmet'
import pino from 'pino'
import * as Sentry from '@sentry/node'
import { createHmac, randomUUID } from 'node:crypto'
import { prisma } from './db.js'

const log = pino()
if (process.env.SENTRY_DSN) Sentry.init({
  dsn: process.env.SENTRY_DSN, sendDefaultPii: false, defaultIntegrations: false,
  beforeSend(event) {
    return { event_id: event.event_id, timestamp: event.timestamp, level: 'error',
      message: 'LiftStreak API error', tags: { requestId: event.tags?.requestId } }
  },
})
export function reportFailure(req) {
  log.error({ requestId: req.requestId }, 'Internal API error')
  if (process.env.SENTRY_DSN) return Sentry.captureMessage('LiftStreak API error', { tags: { requestId: req.requestId } })
}
export function protect(app) {
  app.use(helmet({ contentSecurityPolicy: { directives: {
    'frame-src': ['https://www.youtube-nocookie.com'],
    'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
    'font-src': ["'self'", 'https://fonts.gstatic.com', 'data:'],
  } } }))
  app.use('/api', (req,res,next) => {
    req.requestId = randomUUID()
    res.set('X-Request-ID',req.requestId)
    const start = Date.now()
    res.on('finish', () => log.info({ requestId: req.requestId, method: req.method, status: res.statusCode,
      durationMs: Date.now()-start }, 'API request'))
    next()
  })
  app.use('/api/v1/auth', async (req,res,next) => {
    const action = req.path.toLowerCase().replace(/\/+$/, '')
    if (req.method !== 'POST' || !['/register','/login','/forgot','/reset'].includes(action)) return next()
    try {
      const ip = (process.env.VERCEL === '1' && req.get('x-vercel-forwarded-for')) || req.socket.remoteAddress || 'unknown'
      const window = Math.floor(Date.now()/900000)
      const key = createHmac('sha256',process.env.JWT_SECRET).update([ip,action,window].join('|')).digest('hex')
      await prisma.$executeRaw`DELETE FROM auth_throttles WHERE expires < now()`
      const [row] = await prisma.$queryRaw`INSERT INTO auth_throttles(key,count,expires) VALUES (${key},1,now()+interval '15 minutes')
        ON CONFLICT(key) DO UPDATE SET count=auth_throttles.count+1 RETURNING count`
      if (row.count > 20) return res.status(429).set('Retry-After','900').json({error:{code:'RATE_LIMIT',message:'Too many attempts. Try again in 15 minutes.'}})
      next()
    } catch (err) { next(err) }
  })
}
