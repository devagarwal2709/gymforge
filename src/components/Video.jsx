import { useState } from 'react'
import { VIDEOS } from '../data/videos.js'

export default function Video({ slug }) {
  const [failed, setFailed] = useState(false)
  const url = VIDEOS[slug]
  if (!url) return null
  if (/^https:\/\//.test(url)) return <a className="amber-link" href={url}>Watch exercise video ↗</a>
  if (failed) return <p className="muted" role="status">The video couldn’t load. Follow the written steps below.</p>
  return <video className="video-el" src={url} aria-label="Exercise video" controls playsInline preload="none" onError={() => setFailed(true)} />
}
