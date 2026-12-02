import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

const slides = [
  { verb: 'Train', title: 'Build a custom workout', to: '/workout?mode=custom', art: 'bars' },
  { verb: 'Fuel', title: 'Open the food diary', to: '/nutrition?view=diary', art: 'plate' },
  { verb: 'Learn', title: 'Browse exercise guides', to: '/exercises', art: 'trend' },
]

// Keep the real slide title readable while the decorative dial settles.
function Dial({ word }) {
  const [code, setCode] = useState(word)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let frame = 0
    const timer = setInterval(() => {
      frame++
      setCode(word.slice(0, frame) + '·'.repeat(Math.max(0, word.length - frame)))
      if (frame >= word.length) clearInterval(timer)
    }, 40)
    return () => clearInterval(timer)
  }, [word])
  return <span className="dial-word">{code}</span>
}

function pointAt(event) {
  if (event.pointerType !== 'mouse' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const el = event.currentTarget
  const rect = el.getBoundingClientRect()
  const x = (event.clientX - rect.left) / rect.width
  const y = (event.clientY - rect.top) / rect.height
  el.style.setProperty('--px', x * 100 + '%')
  el.style.setProperty('--py', y * 100 + '%')
  el.style.setProperty('--tilt-x', (x - .5) * 12)
  el.style.setProperty('--tilt-y', (.5 - y) * 10)
  const button = event.target.closest('button')
  if (button) {
    const box = button.getBoundingClientRect()
    button.style.setProperty('--mag-x', (event.clientX - box.left - box.width / 2) * .1 + 'px')
    button.style.setProperty('--mag-y', (event.clientY - box.top - box.height / 2) * .1 + 'px')
  }
}

export default function TrainingCarousel() {
  const [index, setIndex] = useState(0)
  const [direction, setDirection] = useState(1)
  const slide = slides[index]
  function turn(step) {
    setDirection(step)
    setIndex(current => (current + step + slides.length) % slides.length)
  }
  return <>
    <section className="hero-image training-carousel" aria-label="Explore LiftStreak" aria-roledescription="carousel"
      onPointerMove={pointAt} onPointerLeave={e => {
        e.currentTarget.style.removeProperty('--px')
        e.currentTarget.style.removeProperty('--py')
        e.currentTarget.style.removeProperty('--tilt-x')
        e.currentTarget.style.removeProperty('--tilt-y')
      }}>
      <div className="training-art" aria-hidden="true">
        <svg className="dial-ring" viewBox="0 0 200 200">
          <defs><path id="dial-circle" d="M100,100 m-86,0 a86,86 0 1,1 172,0 a86,86 0 1,1 -172,0"/></defs>
          <text><textPath href="#dial-circle" textLength="540">LIFTSTREAK · TRAIN · FUEL · LEARN · </textPath></text>
        </svg>
        <div key={slide.art} className={'dial-icon ' + slide.art}><i/><i/><i/></div>
      </div>
      <div className="dial-controls">
        <button type="button" aria-label="Previous feature" onClick={() => turn(-1)}>←</button>
        <div className="dial-window" aria-hidden="true">
          <div className="dial-strip" key={index} style={{ '--step': direction }}>
            {[-2,-1,0,1,2].map(offset => {
              const word = slides[(index + offset + slides.length) % slides.length].verb
              return offset === 0 ? <Dial key={offset} word={word}/> : <span key={offset}>{word}</span>
            })}
          </div>
        </div>
        <button type="button" aria-label="Next feature" onClick={() => turn(1)}>→</button>
      </div>
    </section>
    <Link className="hero-session" to={slide.to}>
      <span className="session-marker" aria-hidden="true" />
      <span aria-live="polite">
        <span className="mono-label feature-verb" aria-hidden="true">
          {Array.from(slide.verb.toUpperCase(), (letter, i) =>
            <span key={letter} style={{ '--letter': i }}>{letter}</span>)}
        </span>
        <strong key={slide.title}>{slide.title}</strong>
      </span>
      <span className="link-arrow" aria-hidden="true">→</span>
    </Link>
  </>
}
