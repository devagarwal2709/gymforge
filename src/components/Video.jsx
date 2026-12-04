import { useState } from 'react'
import { VIDEOS } from '../data/videos.js'

export default function Video({ slug }) {
  const [failed, setFailed] = useState(false)
  const [opened, setOpened] = useState(false)
  const url = VIDEOS[slug]
  if (!url) return null
  const youtube = /^https:\/\/www\.youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})$/.exec(url)
  if (youtube) return <div className="publisher-demo">
    {opened ? <iframe title="Exercise demonstration" referrerPolicy="strict-origin-when-cross-origin"
      allow="autoplay; fullscreen" allowFullScreen src={'https://www.youtube-nocookie.com/embed/' + youtube[1] + '?autoplay=1'} /> :
      <button className="btn-primary" type="button" onClick={() => setOpened(true)}>Play movement demonstration</button>}
    <a className="amber-link" href={url} target="_blank" rel="noreferrer">Open on YouTube ↗</a>
  </div>
  if (/^https:\/\//.test(url)) return <a className="amber-link" href={url}>Watch exercise video ↗</a>
  if (failed) return <p className="muted" role="status">The video couldn’t load. Follow the written steps below.</p>
  return <video className="video-el" src={url} aria-label="Exercise video" controls playsInline preload="none" onError={() => setFailed(true)} />
}
