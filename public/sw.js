// Only public app files are cached. Account API responses always use the network.
const cacheName = 'gymforge-shell-' + (new URL(self.location.href).searchParams.get('v') || 'v1')
self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(cacheName)
  const response = await fetch('/', { cache: 'reload' })
  if (!response.ok) throw new Error('Shell unavailable')
  const html = await response.clone().text()
  const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(match => match[1])
  await cache.addAll(assets)
  await cache.put('/', response)
  await self.skipWaiting()
})()))
self.addEventListener('activate', event => event.waitUntil((async () => {
  await self.clients.claim()
  for (const key of await caches.keys()) if (key.startsWith('gymforge-shell-') && key !== cacheName) await caches.delete(key)
})()))
self.addEventListener('fetch', event => {
  const req = event.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== self.location.origin) return
  if (req.mode === 'navigate' && url.pathname === '/') {
    event.respondWith(fetch(req).catch(async () => (await caches.open(cacheName)).match('/')))
  } else if (url.pathname.startsWith('/assets/')) {
    event.respondWith((async () => {
      const cache = await caches.open(cacheName)
      const cached = await cache.match(req)
      if (cached) return cached
      const response = await fetch(req)
      if (response.ok) await cache.put(req, response.clone())
      return response
    })())
  }
})
