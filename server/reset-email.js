export function appOrigin(env = process.env) {
  const vercelHost = env.VERCEL_ENV === 'preview'
    ? env.VERCEL_URL
    : env.VERCEL_PROJECT_PRODUCTION_URL || env.VERCEL_URL
  const vercelOrigin = vercelHost && 'https://' + vercelHost
  const value = env.APP_URL || vercelOrigin || env.RENDER_EXTERNAL_URL || (env.NODE_ENV !== 'production' ? 'http://localhost:5173' : '')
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
  for (const key of ['DATABASE_URL', 'JWT_SECRET', 'BREVO_API_KEY', 'BREVO_SENDER_EMAIL']) {
    if (!env[key]?.trim()) throw new Error('Missing production configuration: ' + key)
  }
}

export async function sendPasswordReset(email, token, env = process.env) {
  const link = new URL('/#/reset-password', appOrigin(env))
  link.hash += '?token=' + encodeURIComponent(token)
  if (!env.BREVO_API_KEY && env.NODE_ENV !== 'production') {
    console.log('[development password reset] ' + link.href)
    return
  }
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': env.BREVO_API_KEY, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(5000),
    body: JSON.stringify({
      sender: { name: 'LiftStreak', email: env.BREVO_SENDER_EMAIL },
      to: [{ email }],
      subject: 'Reset your LiftStreak password',
      textContent: 'Open this link to set a new LiftStreak password:\n\n' + link.href +
        '\n\nThe link expires after one hour. If you did not request it, you can ignore this email.',
    }),
  })
  if (!response.ok) throw new Error('Reset email provider returned HTTP ' + response.status)
}
