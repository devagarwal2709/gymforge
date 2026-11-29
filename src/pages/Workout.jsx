import { useState, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import Layout from '../components/Layout.jsx'
import Modal from '../components/Modal.jsx'
import { DAYS } from '../data.js'
import { planWeek } from '../lib/nutrition.js'
import { dateKey } from '../lib/storage.js'
import { useAccountData } from '../lib/accountData.jsx'
import { dayIndex, workoutAlternatives } from '../lib/workoutPlan.js'
import { useLocalDate } from '../lib/useLocalDate.js'

function beep() {
  try {
    const c = new (window.AudioContext || window.webkitAudioContext)()
    const o = c.createOscillator(), g = c.createGain()
    o.connect(g); g.connect(c.destination)
    o.frequency.value = 880
    g.gain.setValueAtTime(0.3, c.currentTime)
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.6)
    o.start(); o.stop(c.currentTime + 0.6)
  } catch {}
  navigator.vibrate?.([200, 100, 200])
}

function Card({ ex, data, active, onTap, saving, profile }) {
  const all = data.sets.every(s => s.done), any = data.sets.some(s => s.done)
  const alternatives = workoutAlternatives(ex.id, profile)
  return (
    <div id={`lift-${ex.id}`} tabIndex={-1} aria-label={ex.name} className={'exercise-card' + (all ? ' done' : active || any ? ' active' : '')}>
      <div className="exercise-top">
        <div className="grow"><div className="exercise-name">{ex.name}</div><div className="muted small">{ex.muscles}</div></div>
        <Link to={`/exercises/${encodeURIComponent(ex.guide ?? ex.id)}`} state={{ fromWorkout: true }} className="amber-link small">How to →</Link>
      </div>
      <div className="sets-row">
        {data.sets.map((s, i) => {
          const next = !s.done && !all && (i === 0 || data.sets[i - 1].done)
          return (
            <button key={i} className={'set-box' + (s.done ? ' done-set' : next ? ' active-set' : '')} aria-label={`${ex.name}, ${ex.label || `set ${i + 1}`}`} aria-pressed={s.done} disabled={saving} onClick={() => onTap(ex.id, i)}>
              <div className="set-num">{ex.label || `Set ${i + 1}`}</div>
              <div className="set-reps">{s.reps ?? ex.repRange}{!ex.timed && ' reps'}</div>
              <div className="set-weight">{s.weight != null ? `${s.weight} kg` : '—'}</div>
            </button>
          )
        })}
      </div>
      {ex.cue && <details className="form-cue"><summary>{ex.reason ? 'Why this lift and how to do it' : 'Form cue'}</summary>
        {ex.reason && <p>{ex.reason}</p>}<p>{ex.cue}</p>{ex.mistake && <p>{ex.mistake}</p>}
        {alternatives.length > 0 && <p>Alternatives{' '}{alternatives.map((option, i) =>
          <span key={option.slug}>{i > 0 && ' · '}<Link className="amber-link" to={`/exercises/${encodeURIComponent(option.slug)}`} state={{ fromWorkout: true }}>{option.name}</Link></span>
        )}</p>}
      </details>}
      {all && <div className="done-check">✓ Done</div>}
    </div>
  )
}

export default function Workout() {
  const { data, ready, error, profile, favourites } = useAccountData()
  const [date, setDate] = useLocalDate()
  const [params] = useSearchParams()
  const rawDay = params.get('day')
  const preview = rawDay && /^[0-6]$/.test(rawDay) && Number(rawDay) !== dayIndex(date) ? Number(rawDay) : null

  if (!ready) return <Layout back="/plan" backLabel="My plan">{!error && <p className="muted">Loading your workout…</p>}</Layout>
  return <WorkoutDay key={date + ':' + preview} date={date} preview={preview} data={data}
    profile={profile} favourites={favourites} onDayChange={setDate} />
}

function WorkoutDay({ date, preview, data, onDayChange, profile, favourites }) {
  const [session, setSession] = useState(null)
  const [loadingError, setLoadingError] = useState('')
  const [retry, setRetry] = useState(0)
  const [pending, setPending] = useState(null)
  const [weight, setWeight] = useState('')
  const [reps, setReps] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [timer, setTimer] = useState({ show: false, left: 0, next: '' })

  useEffect(() => {
    const today = dateKey()
    if (today !== date) {
      onDayChange(today)
      return
    }
    let active = true
    const load = preview === null
      ? data.loadWorkout(today, profile, favourites)
      : data.getPlan(profile, favourites).then(plan => ({ plan }))
    load
      .then(saved => { if (active) setSession(saved) })
      .catch(err => { if (active) setLoadingError(err.message) })
    return () => { active = false }
  }, [data, date, onDayChange, preview, profile, favourites, retry])

  // countdown tick
  useEffect(() => {
    if (!timer.show || timer.left <= 0) return
    const t = setTimeout(() => setTimer(s => ({ ...s, left: s.left - 1 })), 1000)
    return () => clearTimeout(t)
  }, [timer.show, timer.left])

  // at zero: beep, then hide after 3s
  useEffect(() => {
    if (!timer.show || timer.left !== 0) return
    beep()
    const t = setTimeout(() => setTimer(s => ({ ...s, show: false })), 3000)
    return () => clearTimeout(t)
  }, [timer.show, timer.left])

  if (!session) {
    return (
      <Layout back="/plan" backLabel="My plan">
        {loadingError ? <p className="error" role="alert">
          {loadingError} <button className="amber-link" onClick={() => { setLoadingError(''); setRetry(value => value + 1) }}>Try again</button>
        </p> : <p className="muted">Loading your workout…</p>}
      </Layout>
    )
  }

  if (preview !== null || !session.prescription) {
    const day = preview === null ? null : session.plan?.days[preview]
    const plannedDays = session.plan?.days.filter(item => item.exercises.length) ?? []
    const next = plannedDays.find(item => item.index > dayIndex(date)) ?? plannedDays[0]
    return <Layout back="/plan" backLabel="My plan">
      <header className="workout-heading">
        <p className="eyebrow">{preview === null ? 'Today' : DAYS[preview] + ' · Session preview'}</p>
        <h1>{day?.exercises.length ? day.name : !session.plan ? 'Build your plan' : next ? 'Rest day' : 'No scheduled workout'}</h1>
        {preview !== null && day?.exercises.length > 0 && <p className="muted">Open Workout on this day to log your sets.</p>}
      </header>
      {day?.exercises.length > 0 && <div className="stack">
        {day.exercises.map(ex => <div className="card" key={ex.id}>
          <div className="row-name">{ex.name}</div>
          <p className="muted small">{ex.sets} sets × {ex.repRange} reps · {ex.restSeconds}s rest</p>
          <p className="muted para">{ex.reason}</p>
        </div>)}
      </div>}
      <div className="btn-row spaced">
        {!session.plan && <Link className="btn-primary" to="/onboarding">Set up your plan</Link>}
        {preview === null && next && <Link className="btn-primary" to={'/workout?day=' + next.index}>Preview {DAYS[next.index]}’s workout →</Link>}
        {preview !== null && <Link className="btn-primary" to="/workout">Go to today</Link>}
        <Link className="btn-ghost" to="/plan">View weekly plan</Link>
      </div>
    </Layout>
  }

  const { entries, prescription } = session
  const exercises = prescription.exercises
  const main = exercises.filter(ex => !ex.timed)
  const isDone = id => entries[id].sets.every(s => s.done)
  const doneCount = main.filter(e => isDone(e.id)).length
  const firstUndone = exercises.find(e => !isDone(e.id))?.id

  async function update(id, idx, patch) {
    const today = dateKey()
    if (today !== date) {
      onDayChange(today)
      return false
    }
    if (saving) return false
    setSaving(true)
    setSaveError('')
    try {
      const saved = await data.saveSet(today, session, id, idx, patch)
      setSession(saved)
      return true
    } catch (err) {
      setSaveError(err.message)
      return false
    } finally {
      setSaving(false)
    }
  }

  function tap(id, idx) {
    const today = dateKey()
    if (today !== date) {
      onDayChange(today)
      return
    }
    const s = entries[id].sets[idx]
    const ex = exercises.find(e => e.id === id)
    if (s.done) return update(id, idx, { done: false, weight: null, reps: null })
    if (ex.timed) return update(id, idx, { done: true, weight: null, reps: null })
    const last = [...entries[id].sets].reverse().find(x => x.weight != null)
    setWeight(last ? String(last.weight) : '')
    setReps(String(ex.reps))
    setSaveError('')
    setPending({ id, idx })
  }

  function nextLabel(id, idx) {
    const ex = exercises.find(e => e.id === id)
    if (idx + 1 < ex.sets) return `${ex.name} · Set ${idx + 2}`
    const later = exercises.slice(exercises.indexOf(ex) + 1).find(e => !isDone(e.id))
    return later ? `${later.name} · Set 1` : 'Session complete'
  }

  async function finishSet(skip) {
    if (!pending || saving) return
    const { id, idx } = pending
    const completedReps = Number(reps)
    if (!Number.isInteger(completedReps) || completedReps < 1 || completedReps > 999) {
      setSaveError('Enter the reps you completed, from 1 to 999.')
      return
    }
    const w = skip || weight === '' ? null : Number(weight)
    if (w !== null && (!Number.isFinite(w) || w < 0)) {
      setSaveError('Enter a weight of zero or more, or skip the weight.')
      return
    }
    if (!await update(id, idx, { done: true, weight: w, reps: completedReps })) return
    const duration = exercises.find(e => e.id === id).restSeconds
    setTimer({ show: true, left: duration, duration, next: nextLabel(id, idx) })
    setPending(null)
  }

  const pendingName = pending ? exercises.find(e => e.id === pending.id).name : ''
  const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'long' }).format(new Date(`${date}T12:00:00`))

  const totalSets = main.reduce((sum, ex) => sum + ex.sets, 0)
  const loggedSets = main.reduce((sum, ex) => sum + entries[ex.id].sets.filter(set => set.done).length, 0)

  function jumpToLift(id) {
    const card = document.getElementById(`lift-${id}`)
    card?.focus({ preventScroll: true })
    card?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }

  return (
    <Layout back="/plan" backLabel="My plan" pageClass="workout-page">
      <header className="workout-heading">
        <p className="eyebrow">{weekday} · Week {planWeek(profile?.planStartDate, date)}</p>
        <h1>{prescription.name}</h1>
        <p className="muted">{main.length} exercises · {totalSets} working sets</p>
      </header>
      <div className="session-layout">
      <aside className="session-index" aria-label="Session overview">
        <h2>Your session</h2>
        <div className="session-tally"><strong>{loggedSets}<small> / {totalSets}</small></strong><span>sets logged</span></div>
        <progress aria-label="Main sets logged" value={loggedSets} max={totalSets} />
        <div className="lift-jumps">
          {exercises.map(ex => {
            const sets = entries[ex.id].sets
            const count = sets.filter(set => set.done).length
            return <button type="button" key={ex.id} onClick={() => jumpToLift(ex.id)} className={count === sets.length ? 'finished' : ''}>
              <span>{ex.timed ? 'Warm up' : ex.name}</span>
              <small>{count} / {sets.length}</small>
            </button>
          })}
        </div>
      </aside>
      <section className="session-log" aria-label="Workout log">
      {!pending && saveError && <p className="error" role="alert">{saveError}</p>}

      <div className="mono-label">Warm up</div>
      {exercises.some(ex => ex.timed) ? <div className="exercise-list">
        {exercises.filter(ex => ex.timed).map(ex =>
          <Card key={ex.id} ex={ex} data={entries[ex.id]} active={firstUndone === ex.id} onTap={tap} saving={saving} profile={profile} />
        )}
      </div> : <p className="muted para">Start with a few minutes of easy movement and practise each exercise lightly before your working sets.</p>}

      <div className="mono-label gap-top">Main work</div>
      <div className="exercise-list" style={{ '--fill': doneCount / main.length }}>
        {main.map((ex, i) => (
          <div key={ex.id} className="contents">
            {i > 0 && <div className="rest-row"><span>Rest</span><i /><span>{main[i - 1].restSeconds}s</span></div>}
            <Card ex={ex} data={entries[ex.id]} active={firstUndone === ex.id} onTap={tap} saving={saving} profile={profile} />
          </div>
        ))}
      </div>

      {doneCount === main.length && (
        <div className="cta-box">
          <h2>Session <em>Complete.</em></h2>
          <p className="muted">You logged all {totalSets} working sets. Check your plan for your next session.</p>
          <div className="btn-row center">
            <Link to="/plan" className="btn-primary">Back to my plan →</Link>
            <Link to="/nutrition" className="btn-ghost">Check nutrition</Link>
          </div>
        </div>
      )}
      </section>
      </div>
      <div className={'timer-bar' + (timer.show ? ' visible' : '')} aria-hidden={!timer.show}>
        <div className="timer-track" aria-hidden="true"><div style={{ width: `${timer.duration ? timer.left / timer.duration * 100 : 0}%` }} /></div>
        <div className="nav-inner">
          <div>
            <div className="mono-label tight">Rest timer</div>
            <div className={'timer-value' + (timer.left <= 10 && timer.left > 0 ? ' urgent' : '')}>{Math.floor(timer.left / 60)}:{String(timer.left % 60).padStart(2, '0')}</div>
          </div>
          <div className="timer-next muted small">Up next<strong>{timer.next}</strong></div>
          <button className="btn-ghost sm" disabled={!timer.show} onClick={() => setTimer(s => ({ ...s, show: false }))}>Skip rest</button>
        </div>
      </div>

      <Modal open={Boolean(pending)} titleId="log-set-title" onClose={saving ? undefined : () => setPending(null)}>
          <h3 className="lg" id="log-set-title">{pendingName} · Set {pending ? pending.idx + 1 : ''}</h3>
          <p className="muted small">Record the reps you completed. Weight is optional.</p>
          <label className="mono-label tight" htmlFor="set-reps">Reps completed</label>
          <div className="input-row">
            <input id="set-reps" className="input-field" type="number" inputMode="numeric" min="1" max="999" step="1"
              value={reps} disabled={saving} onChange={e => setReps(e.target.value)} onKeyDown={e => e.key === 'Enter' && finishSet(false)} />
          </div>
          <label className="mono-label tight" htmlFor="set-weight">Weight lifted</label>
          <div className="input-row">
            <input id="set-weight" className="input-field" type="number" inputMode="decimal" min="0" placeholder="0" value={weight}
              disabled={saving} onChange={e => setWeight(e.target.value)} onKeyDown={e => e.key === 'Enter' && finishSet(false)} />
            <div className="unit-badge">kg</div>
          </div>
          {pending && saveError && <p className="error" role="alert">{saveError}</p>}
          <div className="btn-row">
            <button className="btn-primary grow" disabled={saving} onClick={() => finishSet(false)}>{saving ? 'Saving…' : 'Done'}</button>
            <button className="btn-ghost" disabled={saving} onClick={() => finishSet(true)}>Skip weight</button>
          </div>
      </Modal>
    </Layout>
  )
}
