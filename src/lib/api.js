// Small fetch wrapper for the LiftStreak API: JSON in, JSON out. Cookies are sent automatically.
let refreshing = null

async function send(method, path, body, signal, owner) {
  const res = await fetch(`/api/v1${path}`, {
    method,
    signal,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(owner ? { 'X-Workout-Owner': owner } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!res.ok) {
    const data = await res.json().catch(() => null)
    const fieldErrors = data?.error?.details
    const firstFieldError = fieldErrors && Object.values(fieldErrors).flat()[0]
    const err = new Error(firstFieldError || data?.error?.message || `Request failed (${res.status})`)
    err.status = res.status
    err.code = data?.error?.code
    throw err
  }
  return res
}

export async function authenticatedFetch(method, path, body, signal, owner) {
  try {
    return await send(method, path, body, signal, owner)
  } catch (err) {
    // Access token expired? Get a fresh one (once, even if several requests fail together), then retry.
    if (err.status === 401 && !path.startsWith('/auth/')) {
      refreshing ??= send('POST', '/auth/refresh').finally(() => { refreshing = null })
      await refreshing
      return send(method, path, body, signal, owner)
    }
    throw err
  }
}
export async function api(method, path, body, owner) {
  const response = await authenticatedFetch(method, path, body, undefined, owner)
  return response.json().catch(() => null)
}
