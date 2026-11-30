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
          <div className="streak-emblem"><i/><i/><i/></div>
        </div>
        <div className="hero-content">
          <p className="eyebrow hero-eyebrow"><span /> Training for your first 90 days</p>
          <h1>Your next<br /><em>stronger set.</em></h1>
          <p className="hero-description">Build a beginner plan or choose from 889 exercises to create your own routine. Time a plank, log your bench press, and see your progress after every session.</p>
          <div className="btn-row">
            <Link to="/onboarding" className="btn-primary">Build my plan <span className="link-arrow" aria-hidden="true">↗</span></Link>
            <Link to="/exercises" className="btn-ghost">Browse exercises</Link>
          </div>
        </div>
        <Link className="hero-session" to="/workout?mode=custom">
          <span className="session-marker" aria-hidden="true" />
          <span><span className="mono-label">Train your way</span><strong>Build a custom workout</strong></span>
          <span className="link-arrow" aria-hidden="true">↗</span>
        </Link>
      </section>

      <section className="home-preview" aria-labelledby="preview-title">
        <div className="preview-heading">
          <h2 id="preview-title">Preview your training week.</h2>
          <div className="preview-switch" role="group" aria-label="Training days per week">
            {[3, 4, 5, 6].map(count => (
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
      <section className="streak-tools" aria-label="Training tools">
        <Link to="/history"><h2>Training history ↗</h2><p>Compare your reps and weights across sessions, or revisit a timed hold from your last custom workout.</p></Link>
        <Link to="/nutrition"><h2>Food diary ↗</h2><p>Log portions, review your daily nutrients, and plan meals around your training week.</p></Link>
      </section>
    </Layout>
  )
}
