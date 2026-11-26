import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import Layout from '../components/Layout.jsx'
import { WARMUP, WORKOUT } from '../data.js'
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
    <div className={'exercise-card' + (all ? ' done' : active || any ? ' active' : '')}>
      <div className="exercise-top">
        <div className="grow"><div className="exercise-name">{ex.name}</div><div className="muted small">{ex.muscles}</div></div>
        {ex.tip && <Link to={`/exercises/${ex.id}`} className="amber-link small">How to →</Link>}
      </div>
      <div className="sets-row">
        {data.sets.map((s, i) => {
          const next = !s.done && !all && (i === 0 || data.sets[i - 1].done)
          return (
            <button key={i} className={'set-box' + (s.done ? ' done-set' : next ? ' active-set' : '')} disabled={saving} onClick={() => onTap(ex.id, i)}>
              <div className="set-num">{ex.label || `Set ${i + 1}`}</div>
              <div className="set-reps">{s.reps ?? ex.reps}</div>
              <div className="set-weight">{s.weight != null ? `${s.weight} kg` : '—'}</div>
            </button>
          )
        })}
      </div>
      {ex.tip && <div className="tip"><strong>Focus today:</strong> {ex.tip}</div>}
      {all && <div className="done-check">✓ Done</div>}
    </div>
  )
}

export default function Workout() {
  const { data, ready, error } = useAccountData()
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
  return <WorkoutDay key={date} date={date} data={data} onDayChange={setDate} />
}

function WorkoutDay({ date, data, onDayChange }) {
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

  return (
    <Layout back="/plan" backLabel="My plan">
      <div className="page-header">
        <div className="eyebrow">Monday · Full Body A · Week 1</div>
        <h1>Today's Session</h1>
        <div className="mono-label tight">45–55 min · 5 exercises · Full gym</div>
      </div>

      <div className="card progress-card">
        <div className="grow">
          <div className="mono-label tight">Session progress</div>
          <div className="track"><div className="fill" style={{ width: `${(doneCount / WORKOUT.length) * 100}%` }} /></div>
        </div>
        <div className="progress-count"><span>{doneCount}</span> / {WORKOUT.length}</div>
      </div>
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
      <div style={{ height: 70 }} />

      <div className={'timer-bar' + (timer.show ? ' visible' : '')}>
        <div className="nav-inner">
          <div>
            <div className="mono-label tight">Rest timer</div>
            <div className={'timer-value' + (timer.left <= 10 && timer.left > 0 ? ' urgent' : '')}>{Math.floor(timer.left / 60)}:{String(timer.left % 60).padStart(2, '0')}</div>
          </div>
          <div className="timer-next muted small">Up next<strong>{timer.next}</strong></div>
          <button className="btn-ghost sm" onClick={() => setTimer(s => ({ ...s, show: false }))}>Skip →</button>
        </div>
      </div>

      <div className={'modal-overlay' + (pending ? ' open' : '')} onClick={e => !saving && e.target === e.currentTarget && setPending(null)}>
        <div className="modal">
          <h3 className="lg">{pendingName} · Set {pending ? pending.idx + 1 : ''}</h3>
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
        </div>
      </div>
    </Layout>
  )
}
