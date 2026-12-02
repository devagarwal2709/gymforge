import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { DAYS, SPLITS } from '../data.js'
import Layout from '../components/Layout.jsx'
import TrainingCarousel from '../components/TrainingCarousel.jsx'
import { useAccountData } from '../lib/accountData.jsx'
import { useAuth } from '../lib/AuthProvider.jsx'
import { dayIndex, hasTrainingProfile, scheduledWorkout, workoutComplete } from '../lib/workoutPlan.js'
import { shiftDate } from '../lib/bodyProgress.js'
import { readCustomDraft } from '../lib/customWorkoutData.js'
import { useLocalDate } from '../lib/useLocalDate.js'

const customWorkout = '/workout?mode=custom'

function todayAction({ session, plan, today, customDraft, customLogged, credited }) {
  const workout = plan?.makeupSources?.[today] && !session?.saved ? null : session?.prescription
  if (customDraft?.sessionId) return {
    title: customDraft.name || 'Custom workout', label: 'Resume workout', to: customWorkout, detail: 'Your custom session is in progress.',
  }
  if (credited || session?.endedEarly || (!session?.skipped && workout && workoutComplete(workout, (id, set) => session.entries[id]?.sets[set - 1]?.done))) {
    return { title: workout?.name ?? 'Workout logged', label: 'View results', to: '/history', detail: 'Your sets are saved in History.' }
  }
  if (session?.skipped) return { title: 'Workout skipped', label: 'View weekly plan', to: '/plan', detail: 'Check your schedule for the next session.' }
  if (workout) {
    const logged = Object.values(session.entries).flatMap(entry => entry.sets).filter(set => set.done).length
    return { title: workout.name, label: logged ? 'Resume workout' : 'Start today’s workout', to: '/workout',
      detail: logged ? `${logged} ${logged === 1 ? 'set' : 'sets'} logged so far.` : `${workout.exercises.length} exercises${plan?.minutes ? ` · About ${plan.minutes} min` : ''}` }
  }
  if (plan) {
    for (let offset = 1; offset <= 14; offset++) {
      const date = shiftDate(today, offset)
      const next = plan.makeupSources?.[date] ? null : scheduledWorkout(plan, date)
      if (next) return { title: 'Rest day', label: 'View weekly plan', to: '/plan',
        detail: offset === 1 ? `Tomorrow · ${next.name}` : `Up next · ${DAYS[dayIndex(date)]}, ${next.name}` }
    }
    return { title: 'No workout scheduled', label: 'View weekly plan', to: '/plan', detail: 'Open your plan to see your training schedule.' }
  }
  if (customLogged) return { title: 'Ready to train?', label: 'Log a workout', to: customWorkout, detail: 'Start a custom session or check your previous results.' }
  return null
}

function Today({ action }) {
  return <section className="today-dashboard" aria-labelledby="today-title">
    <div>
      <p className="eyebrow">Today</p>
      <h1 id="today-title">{action.title}</h1>
      <p className="muted">{action.detail}</p>
      <Link to={action.to} className="btn-primary">{action.label} <span aria-hidden="true">→</span></Link>
    </div>
    <nav className="today-links" aria-label="Quick actions">
      {action.to !== customWorkout && <Link to={customWorkout}>Log a custom workout <span aria-hidden="true">→</span></Link>}
      {action.to === customWorkout && <Link to="/plan">Training plan <span aria-hidden="true">→</span></Link>}
      <Link to="/nutrition?view=diary">Log food <span aria-hidden="true">→</span></Link>
      <Link to="/body-progress">Log bodyweight <span aria-hidden="true">→</span></Link>
      <Link to="/history">Training history <span aria-hidden="true">→</span></Link>
      <Link to="/exercises">Browse exercises <span aria-hidden="true">→</span></Link>
    </nav>
  </section>
}

export default function Home() {
  const [days, setDays] = useState(3)
  const { ready, data, profile, favourites } = useAccountData()
  const { user } = useAuth()
  const [today] = useLocalDate()
  const [snapshot, setSnapshot] = useState(null)
  const customDraft = readCustomDraft(user?.id ?? 'guest')
  const trained = hasTrainingProfile(profile)
  useEffect(() => {
    if (!ready) return
    let active = true
    const workout = trained ? data.loadWorkout(today, profile, favourites) : null
    const custom = trained ? data.history(today) : data.listCustom('set', shiftDate(today, -28), today)
    Promise.allSettled([workout, custom]).then(([workoutResult, customResult]) => {
      if (!active) return
      const session = workoutResult.value
      const records = customResult.value ?? []
      setSnapshot({ date: today, data, session, plan: session?.plan,
        credited: trained && records.some(row => row.date === today && row.customSessionId),
        customLogged: !trained && records.length > 0, failed: trained && workoutResult.status === 'rejected' })
    })
    return () => { active = false }
  }, [ready, trained, data, profile, favourites, today])
  const current = snapshot?.date === today && snapshot?.data === data ? snapshot : null
  const action = ready && todayAction({ ...current, today, customDraft })
  const split = SPLITS[days]

  return (
    <Layout pageClass="home-page">
      {action ? <Today action={action} /> : trained ? current?.failed
        ? <Today action={{ title: 'Today', detail: 'Your workout status couldn’t load.', label: 'Open workout', to: '/workout' }} />
        : <p className="notice" role="status">Loading today’s workout…</p> : <>
      <section className="forge-hero">
        <div className="hero-content">
          <p className="eyebrow hero-eyebrow"><span /> Training for your first 90 days</p>
          <h1>Train<br /><em>your way.</em></h1>
          <p className="hero-description">Follow a plan or track the workouts you already do.</p>
          <div className="home-starts">
            <Link to="/onboarding"><strong>Build a workout plan <span aria-hidden="true">→</span></strong><span>Get a weekly routine around your schedule and equipment.</span></Link>
            <Link to={customWorkout}><strong>Log a workout <span aria-hidden="true">→</span></strong><span>Record your sets and see what you lifted last time.</span></Link>
          </div>
          <nav className="home-quick-links" aria-label="More ways to start">
            <Link to={profile?.nutrition ? '/nutrition' : '/onboarding?setup=nutrition'}>{profile?.nutrition ? 'View meal plan' : 'Build a meal plan'}</Link>
            <Link to="/nutrition?view=diary">Log food</Link>
            <Link to="/exercises">Browse exercises</Link>
          </nav>
        </div>
        <TrainingCarousel />
      </section>
      <section className="home-preview" aria-labelledby="preview-title">
        <div className="preview-heading">
          <h2 id="preview-title">Preview your training week.</h2>
          <div className="preview-switch" style={{ "--selected": days - 3 }} role="group" aria-label="Training days per week">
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
      </>}
      {!trained && !action && <section className="streak-tools" aria-label="Training tools">
        <Link to="/history"><h2>Training history →</h2><p>Compare your reps and weights across sessions, or revisit a timed hold from your last custom workout.</p></Link>
        <Link to="/nutrition"><h2>Food diary →</h2><p>Log portions, review your daily nutrients, and plan meals around your training week.</p></Link>
      </section>}
    </Layout>
  )
}
