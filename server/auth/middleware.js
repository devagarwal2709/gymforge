import { prisma } from '../db.js'
import { verifyAccess } from './tokens.js'

// Put this in front of any route that needs a logged-in user.
// After it runs, req.userId is available.
export async function requireAuth(req, res, next) {
  try {
    req.userId = verifyAccess(req.cookies.gf_access).sub
    if (req.get('X-Workout-Owner') && req.get('X-Workout-Owner') !== req.userId) {
      return res.status(409).json({ error: { code: 'ACCOUNT_CHANGED', message: 'Sign back into the account that logged this set.' } })
    }
  } catch {
    return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Please log in' } })
  }
  try {
    if (!['GET','HEAD','OPTIONS'].includes(req.method) && !req.baseUrl.endsWith('/privacy')) {
      const user = await prisma.user.findUnique({ where: { id: req.userId }, select: { privacyConsentAt: true } })
      if (!user) return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Please log in' } })
      if (!user.privacyConsentAt) return res.status(403).json({ error: { code: 'CONSENT_REQUIRED', message: 'Review the privacy notice to continue.' } })
    }
    next()
  } catch (err) { next(err) }
}
