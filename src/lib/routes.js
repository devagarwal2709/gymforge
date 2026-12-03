const returnPaths = new Set([
  '/', '/home', '/onboarding', '/plan', '/workout', '/history', '/body-progress',
  '/exercises', '/nutrition', '/coach', '/settings', '/privacy',
])

export function returnDestination(value, fallback = '/') {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') ||
      /[\\#\x00-\x20\x7f]/.test(value)) return fallback

  const path = value.split('?')[0].replace(/\/$/, '') || '/'
  if (!returnPaths.has(path) && !/^\/exercises\/[a-z0-9_-]+$/i.test(path)) return fallback
  return value
}

export function routeWithReturn(path, destination) {
  const returnTo = returnDestination(destination, '')
  return returnTo && returnTo !== '/' ? path + '?' + new URLSearchParams({ returnTo }) : path
}
