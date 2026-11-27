export function appOrigin(env = process.env) {
  const value = env.APP_URL || env.RENDER_EXTERNAL_URL || (env.NODE_ENV !== 'production' ? 'http://localhost:5173' : '')
  let url
  try { url = new URL(value) } catch { throw new Error('Set APP_URL to the public application origin.') }
  if (!['http:', 'https:'].includes(url.protocol) || (env.NODE_ENV === 'production' && url.protocol !== 'https:') ||
      url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('APP_URL must be an origin without a path. Production requires HTTPS.')
  }
  return url.origin
}

export function checkProductionConfig(env = process.env) {
  if (env.NODE_ENV !== 'production') return
  appOrigin(env)
  for (const key of ['DATABASE_URL', 'JWT_SECRET', 'RESEND_API_KEY', 'RESET_EMAIL_FROM']) {
    if (!env[key]?.trim()) throw new Error('Missing production configuration: ' + key)
  }
}

export async function sendPasswordReset(email, token, env = process.env) {
  const link = new URL('/#/reset-password', appOrigin(env))
  link.hash += '?token=' + encodeURIComponent(token)
  if (!env.RESEND_API_KEY && env.NODE_ENV !== 'production') {
    console.log('[development password reset] ' + link.href)
    return
  }
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(5000),
    body: JSON.stringify({
      from: env.RESET_EMAIL_FROM,
      to: [email],
      subject: 'Reset your GymForge password',
      text: 'Open this link to set a new GymForge password:\n\n' + link.href +
        '\n\nThe link expires after one hour. If you did not request it, you can ignore this email.',
    }),
  })
  if (!response.ok) throw new Error('Reset email provider returned HTTP ' + response.status)
}
