import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import Layout from '../components/Layout.jsx'
import Modal from '../components/Modal.jsx'
import { WARMUP, WORKOUT } from '../data.js'
import { planWeek } from '../lib/nutrition.js'
import { dateKey } from '../lib/storage.js'
import { useAccountData } from '../lib/accountData.jsx'

const ALL = [WARMUP, ...WORKOUT]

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

function Card({ ex, data, active, onTap, saving }) {
  const all = data.sets.every(s => s.done), any = data.sets.some(s => s.done)
  return (
    <div id={`lift-${ex.id}`} tabIndex={-1} aria-label={ex.name} className={'exercise-card' + (all ? ' done' : active || any ? ' active' : '')}>
      <div className="exercise-top">
        <div className="grow"><div className="exercise-name">{ex.name}</div><div className="muted small">{ex.muscles}</div></div>
        {ex.tip && <Link to={`/exercises/${ex.id}`} className="amber-link small">How to →</Link>}
      </div>
      <div className="sets-row">
        {data.sets.map((s, i) => {
          const next = !s.done && !all && (i === 0 || data.sets[i - 1].done)
          return (
            <button key={i} className={'set-box' + (s.done ? ' done-set' : next ? ' active-set' : '')} aria-label={`${ex.name}, ${ex.label || `set ${i + 1}`}`} aria-pressed={s.done} disabled={saving} onClick={() => onTap(ex.id, i)}>
              <div className="set-num">{ex.label || `Set ${i + 1}`}</div>
              <div className="set-reps">{s.reps ?? ex.reps}{ex.id !== 'warmup' && ' reps'}</div>
              <div className="set-weight">{s.weight != null ? `${s.weight} kg` : '—'}</div>
            </button>
          )
        })}
      </div>
      {ex.tip && <details className="form-cue"><summary>Form cue</summary><p>{ex.tip}</p></details>}
      {all && <div className="done-check">✓ Done</div>}
    </div>
  )
}

export default function Workout() {
  const { data, ready, error, profile } = useAccountData()
  const [date, setDate] = useState(dateKey)

  useEffect(() => {
    let timeout
    function refreshDay() {
      const now = new Date()
      setDate(dateKey(now))
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
      clearTimeout(timeout)
      timeout = setTimeout(refreshDay, midnight - now)
    }
    refreshDay()
    window.addEventListener('focus', refreshDay)
    document.addEventListener('visibilitychange', refreshDay)
    return () => {
      clearTimeout(timeout)
      window.removeEventListener('focus', refreshDay)
      document.removeEventListener('visibilitychange', refreshDay)
    }
  }, [])

  if (!ready) return <Layout back="/plan" backLabel="My plan">{!error && <p className="muted">Loading your workout…</p>}</Layout>
  return <WorkoutDay key={date} date={date} data={data} planStartDate={profile?.planStartDate} onDayChange={setDate} />
}

function WorkoutDay({ date, data, onDayChange, planStartDate }) {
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
    data.loadWorkout(today)
      .then(saved => { if (active) setSession(saved) })
      .catch(err => { if (active) setLoadingError(err.message) })
    return () => { active = false }
  }, [data, date, onDayChange, retry])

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

  const entries = session.entries
  const isDone = id => entries[id].sets.every(s => s.done)
  const doneCount = WORKOUT.filter(e => isDone(e.id)).length
  const firstUndone = ALL.find(e => !isDone(e.id))?.id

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
    if (s.done) return update(id, idx, { done: false, weight: null, reps: null })
    if (id === 'warmup') return update(id, idx, { done: true, weight: null, reps: null })
    const last = [...entries[id].sets].reverse().find(x => x.weight != null)
    setWeight(last ? String(last.weight) : '')
    setReps(String(WORKOUT.find(ex => ex.id === id).reps))
    setSaveError('')
    setPending({ id, idx })
  }

  function nextLabel(id, idx) {
    const ex = ALL.find(e => e.id === id)
    if (idx + 1 < ex.sets) return `${ex.name} · Set ${idx + 2}`
    const later = ALL.slice(ALL.indexOf(ex) + 1).find(e => !isDone(e.id))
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
    setTimer({ show: true, left: 120, next: nextLabel(id, idx) })
    setPending(null)
  }

  const pendingName = pending ? ALL.find(e => e.id === pending.id).name : ''
  const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'long' }).format(new Date(`${date}T12:00:00`))

  const totalSets = WORKOUT.reduce((sum, ex) => sum + ex.sets, 0)
  const loggedSets = WORKOUT.reduce((sum, ex) => sum + entries[ex.id].sets.filter(set => set.done).length, 0)

  function jumpToLift(id) {
    const card = document.getElementById(`lift-${id}`)
    card?.focus({ preventScroll: true })
    card?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }

  return (
    <Layout back="/plan" backLabel="My plan" pageClass="workout-page">
      <header className="workout-heading">
        <p className="eyebrow">{weekday} · Week 1</p>
        <h1>Full Body <em>A</em></h1>
        <p className="muted">45–55 min · {WORKOUT.length} exercises · Full gym</p>
      </header>
      <div className="session-layout">
      <aside className="session-index" aria-label="Session overview">
        <h2>Your session</h2>
        <div className="session-tally"><strong>{loggedSets}<small> / {totalSets}</small></strong><span>sets logged</span></div>
        <progress aria-label="Main sets logged" value={loggedSets} max={totalSets} />
        <div className="lift-jumps">
          {ALL.map(ex => {
            const sets = entries[ex.id].sets
            const count = sets.filter(set => set.done).length
            return <button type="button" key={ex.id} onClick={() => jumpToLift(ex.id)} className={count === sets.length ? 'finished' : ''}>
              <span>{ex.id === 'warmup' ? 'Warm up' : ex.name}</span>
              <small>{count} / {sets.length}</small>
            </button>
          })}
        </div>
      </aside>
      <section className="session-log" aria-label="Workout log">
      {!pending && saveError && <p className="error" role="alert">{saveError}</p>}

      <div className="mono-label">Warm up — 5 min</div>
      <div className="exercise-list">
        <Card ex={WARMUP} data={entries.warmup} active={firstUndone === 'warmup'} onTap={tap} saving={saving} />
      </div>

      <div className="mono-label gap-top">Main work</div>
      <div className="exercise-list" style={{ '--fill': doneCount / WORKOUT.length }}>
        {WORKOUT.map((ex, i) => (
          <div key={ex.id} className="contents">
            {i > 0 && <div className="rest-row"><span>Rest</span><i /><span>2–3 min</span></div>}
            <Card ex={ex} data={entries[ex.id]} active={firstUndone === ex.id} onTap={tap} saving={saving} />
          </div>
        ))}
      </div>

      {doneCount === WORKOUT.length && (
        <div className="cta-box">
          <h2>Session <em>Complete.</em></h2>
          <p className="muted">Full Body A done. Rest tomorrow. Wednesday is Full Body B — different exercises, same effort.</p>
          <div className="btn-row center">
            <Link to="/plan" className="btn-primary">Back to my plan →</Link>
            <Link to="/nutrition" className="btn-ghost">Check nutrition</Link>
          </div>
        </div>
      )}
      </section>
      </div>
      <div className={'timer-bar' + (timer.show ? ' visible' : '')} aria-hidden={!timer.show}>
        <div className="timer-track" aria-hidden="true"><div style={{ width: `${timer.left / 120 * 100}%` }} /></div>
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
