import { useState } from 'react'
import { Link } from 'react-router-dom'
import { DAYS, SPLITS } from '../data.js'
import Layout from '../components/Layout.jsx'

export default function Home() {
  const [days, setDays] = useState(3)
  const split = SPLITS[days]

  return (
    <Layout pageClass="home-page">
      <section className="forge-hero">
        <div className="hero-image" aria-hidden="true">
          <div className="barbell-art">
            <div className="iron-plate rear" />
            <div className="iron-plate middle" />
            <div className="iron-plate face">
              <b>GYMFORGE</b><i /><span>20 KG</span>
            </div>
          </div>
        </div>
        <div className="hero-content">
          <p className="eyebrow hero-eyebrow"><span /> Training for your first 90 days</p>
          <h1>Walk in<br />with <em>a plan.</em></h1>
          <p className="hero-description">Build a routine around your schedule. Know what to lift, what to log, and what to do next.</p>
          <div className="btn-row">
            <Link to="/onboarding" className="btn-primary">Build my plan <span className="link-arrow" aria-hidden="true">↗</span></Link>
            <Link to="/exercises" className="btn-ghost">Browse exercises</Link>
          </div>
        </div>
        <Link className="hero-session" to="/workout">
          <span className="session-marker" aria-hidden="true" />
          <span><span className="mono-label">Sample session</span><strong>Full Body A</strong></span>
          <span className="link-arrow" aria-hidden="true">↗</span>
        </Link>
      </section>

      <section className="home-preview" aria-labelledby="preview-title">
        <div className="preview-heading">
          <h2 id="preview-title">Preview your training week.</h2>
          <div className="preview-switch" role="group" aria-label="Training days per week">
            {[3, 4, 5].map(count => (
              <button key={count} type="button" aria-pressed={count === days} onClick={() => setDays(count)}>
                {count} days
              </button>
            ))}
          </div>
        </div>
        <div className="schedule-preview" key={days} aria-live="polite">
          <h3>{split.name}</h3>
          <ol className="sample-week">
            {split.schedule.map((session, index) => (
              <li key={DAYS[index]} className={session === 'Rest' ? 'rest' : 'training'}>
                <span>{DAYS[index]}</span><strong>{session}</strong>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </Layout>
  )
}
