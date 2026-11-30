import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { setTimeout } from 'node:timers/promises'

const origin = 'http://127.0.0.1:' + (process.env.PORT || 4000)
let health
for (let i = 0; i < 30; i++) {
  health = await fetch(origin + '/api/v1/health').catch(() => null)
  if (health?.ok) break
  await setTimeout(1000)
}
assert.ok(health?.ok, 'Production health endpoint must be ready')
const page = await fetch(origin + '/plan', { headers: { Accept: 'text/html' } })
assert.equal(page.status, 200)
const asset = (await page.text()).match(/src="(\/assets\/[^"]+\.js)"/)?.[1]
assert.ok(asset)
assert.equal((await fetch(origin + asset)).status, 200)
assert.equal((await fetch(origin + '/api/no-such-endpoint')).status, 404)
const library = await fetch(origin + '/api/v1/exercises?limit=1').then(response => response.json())
assert.ok(library.total > 0)
assert.equal(library.items.length, 1)
const detail = await fetch(origin + '/api/v1/exercises/' + encodeURIComponent(library.items[0].slug))
assert.equal(detail.status, 200)
assert.deepEqual((await detail.json()).images, [])

const email = randomUUID() + '@gymforge.example'
const body = JSON.stringify({ email, password: 'DeploymentCheck1', consent: true })
const post = (path, sender = process.env.APP_URL) => fetch(origin + '/api/v1/auth/' + path, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Origin: sender },
  body,
})
assert.equal((await post('register', 'https://other.example')).status, 403)
const invalid = await fetch(origin + '/api/v1/auth/register', {
  method: 'POST', headers: { 'Content-Type': 'application/json', Origin: process.env.APP_URL }, body: '{}',
})
assert.equal(invalid.status, 400)
assert.ok((await invalid.json()).error.details.email)
assert.equal((await post('register')).status, 201)
const login = await post('login')
assert.equal(login.status, 200)
const cookies = login.headers.getSetCookie()
assert.equal(cookies.length, 2)
for (const cookie of cookies) {
  assert.match(cookie, /;\s*Secure/i)
  assert.match(cookie, /;\s*HttpOnly/i)
}
const me = await fetch(origin + '/api/v1/me', {
  headers: { Cookie: cookies.map(cookie => cookie.split(';')[0]).join('; ') },
})
assert.equal((await me.json()).user.email, email)
console.log('Production app, exercise library and authenticated account verified.')
