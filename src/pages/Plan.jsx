import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Layout from '../components/Layout.jsx'
import { DAYS } from '../data.js'
import { getStreak, dateKey } from '../lib/storage.js'
import { planWeek, nutritionStatus } from '../lib/nutrition.js'
import { useAccountData } from '../lib/accountData.jsx'
import { dayIndex, equipmentLabel } from '../lib/workoutPlan.js'
import { useLocalDate } from '../lib/useLocalDate.js'

export default function Plan() {
  const { data, ready, error, profile: p, favourites } = useAccountData()
  const [today] = useLocalDate()
  const [plan, setPlan] = useState(null)
  const [planError, setPlanError] = useState('')
  const [history, setHistory] = useState(null)
  const [historyError, setHistoryError] = useState('')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (!ready || !p) return
    let active = true
    data.getPlan(p, favourites)
      .then(result => { if (active) setPlan(result) })
      .catch(err => { if (active) setPlanError(err.message) })
    return () => { active = false }
  }, [data, ready, p, favourites, retry])
  useEffect(() => {
    if (!ready) return
    let active = true
    data.history()
      .then(sessions => { if (active) setHistory(sessions) })
      .catch(err => { if (active) setHistoryError(err.message) })
    return () => { active = false }
  }, [data, ready, retry])

  if (!ready) return <Layout>{!error && <p className="muted">Loading your plan…</p>}</Layout>
  if (!p) return <Layout><div className="card spaced"><h1>Build your plan</h1>
    <p className="muted para">Tell GymForge what equipment you have and how often you can train.</p>
    <Link to="/onboarding" className="btn-primary">Set up your plan</Link>
  </div></Layout>
  if (!plan || planError) return <Layout>{planError
    ? <p className="error" role="alert">{planError} <button className="amber-link" onClick={() => {
      setPlanError(''); setRetry(value => value + 1)
    }}>Try again</button></p> : <p className="muted">Building your plan…</p>}</Layout>
  const n = p.nutrition
  const week = planWeek(p.planStartDate, today)
  const current = new Date(today + 'T12:00:00')
  const { streak, done, todayDone } = getStreak(history ?? [], current)
  const todaySkipped = history?.some(session => session.date === today && session.skipped)
  const todayIdx = dayIndex(today)
  const last7 = Array.from({ length: 7 }, (_, i) => { const d = new Date(current); d.setDate(d.getDate() - (6 - i)); return dateKey(d) })
  const sessions = plan.days.filter(day => day.exercises.length)

  const streakIcon = streak === 0 ? '💪' : streak >= 7 ? '🔥' : '⚡'
  const streakSub = todaySkipped ? 'Today’s workout was skipped.' : streak === 0
    ? "Complete today's workout to start your streak" : todayDone ? 'Trained today — keep it going' : 'Train today to keep your streak alive'

  return (
    <Layout right={<Link to="/onboarding" className="nav-link">Edit answers <span aria-hidden="true">↗</span></Link>}>
      <div className="page-header plan-intro">
        <div className="eyebrow">Your Plan — Week {week} of 12</div>
        <h1>{plan.name}</h1>
        <p className="muted">{equipmentLabel[plan.equipment]} · {plan.minutes} min available per workout</p>
        <div className="btn-row">
          <Link to="/workout" className="btn-primary">{todaySkipped ? 'Review skipped workout' : todayDone ? 'Review today’s workout' : plan.days[todayIdx]?.exercises.length
            ? 'Start today’s workout' : 'View today’s schedule'} <span className="link-arrow" aria-hidden="true">↗</span></Link>
        </div>
      </div>

      {historyError && <p className="error" role="alert">
        {historyError} <button className="amber-link" onClick={() => { setHistoryError(''); setRetry(value => value + 1) }}>Try again</button>
      </p>}
      {!history && !historyError && <p className="muted">Loading your streak…</p>}
      {history && <div className={'streak-card' + (streak >= 7 ? ' fire' : '')}>
        <div className="streak-icon" aria-hidden="true">{streakIcon}</div>
        <div className="grow">
          <div className="mono-label tight">Current streak</div>
          <div className="streak-num">{streak} {streak === 1 ? 'day' : 'days'}</div>
          <div className="muted small">{streakSub}</div>
        </div>
        <div className="streak-dots">{last7.map(d => <span key={d} className={done.has(d) ? (d === today ? 'today' : 'done') : ''} />)}</div>
      </div>}

      <div className="plan-card">
        <div className="between">
          <div><div className="plan-name">{plan.name}</div><div className="muted">{sessions.map(day => DAYS[day.index]).join(' · ') || 'No training days scheduled'}</div></div>
          <span className="badge amber">{p?.experience === 'over_6mo' ? 'Intermediate' : 'Beginner'}</span>
        </div>
        <div className="hairline-grid three">
          {[[sessions.length, 'Days / week'], [plan.minutes, 'Min / session'], [12, 'Week program']].map(([v, l]) => (
            <div key={l}><div className="cell-num">{v}</div><div className="cell-label">{l}</div></div>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="mono-label">Why this plan</div>
        {plan.reasons.map(t => <p className="muted para" key={t}>{t}</p>)}
      </div>

      <h3 className="section-heading">Your week</h3>
      <div className="week-grid">
        {plan.days.map(({ index, name, exercises }) => {
          const rest = !exercises.length
          return <div key={index} aria-current={index === todayIdx ? 'date' : undefined} className={'day-cell' + (rest ? ' rest' : ' active') + (index === todayIdx ? ' today' : '')}><div className="day-name">{DAYS[index]}</div><div className="day-type">{rest ? 'Rest' : name.split(' ')[0]}</div></div>
        })}
      </div>

      {sessions.length > 0 && <><h3 className="section-heading">Sessions</h3>
      <div className="stack">
        {sessions.map(({ index, name, exercises }) => (
          <Link to={index === todayIdx ? '/workout' : '/workout?day=' + index} key={index} className={'card row-link' + (index === todayIdx ? ' hot' : '')}>
            <div className="grow"><div className="mono-label tight">{DAYS[index]}</div><div className="row-name">{name}</div><div className="muted small">{exercises.map(ex => ex.name).join(' · ')}</div></div>
            {index === todayIdx && <span className="badge amber">Today</span>}<span className="muted">→</span>
          </Link>
        ))}
      </div></>}

      <div className="card spaced">
        <div className="between"><h3 className="lg">Nutrition targets</h3><Link to="/nutrition" className="amber-link">Full breakdown →</Link></div>
        {n ? <div className="macro-row">
          {[['calories', n.calories.toLocaleString(), 'Calories', 'kcal / day'], ['protein', n.protein, 'Protein', 'g / day'], ['carbs', n.carbs, 'Carbs', 'g / day'], ['fat', n.fat, 'Fat', 'g / day']].map(([c, v, l, u]) => (
            <div className="macro-cell" key={l}><div className={'macro-num ' + c}>{v}</div><div className="cell-label">{l}</div><div className="muted small">{u}</div></div>
          ))}
        </div> : <p className="muted para">{nutritionStatus(p) === 'restricted'
          ? 'For nutrition targets, consult a qualified healthcare professional.'
          : <Link className="amber-link" to="/onboarding">Complete your nutrition profile</Link>}</p>}
      </div>

    </Layout>
  )
}
