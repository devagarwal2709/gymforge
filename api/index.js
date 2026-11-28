import { createApp } from '../server/app.js'

const app = createApp()

export default function handler(req, res) {
  const url = new URL(req.url, 'http://localhost')
  // Vercel can present either the public path or the rewrite destination.
  if (url.pathname === '/api/index') {
    const paths = url.searchParams.getAll('__gymforge_path')
    if (paths.length === 1) {
      const path = paths[0].split('/').map(encodeURIComponent).join('/')
      url.searchParams.delete('__gymforge_path')
      req.url = '/api/v1/' + path + url.search
    }
  }
  return app(req, res)
}
