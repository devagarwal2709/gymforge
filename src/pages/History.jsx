import { useEffect, useState } from 'react'
import { setText } from '../lib/exerciseTracking.js'
import Layout from '../components/Layout.jsx'
import { useAccountData } from '../lib/accountData.jsx'
import { useLocalDate } from '../lib/useLocalDate.js'
import { historyRange, summarizeHistory } from '../lib/workoutHistory.js'

const label = key => new Date(key + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })

function Bars({ rows }) {
  const max = Math.max(1, ...rows.map(row => row.value))
  return <ul className="history-bars">{rows.map(({ name, value }) => <li key={name}>
    <span>{name}</span><span className="history-track"><i style={{ width: (100 * value / max) + '%' }} /></span><strong>{value}</strong>
  </li>)}</ul>
}

function Results({ days, trends, weeks, custom }) {
  const [choice, setChoice] = useState('')
  const [metric, setMetric] = useState('weight')
  if (!days.length && !custom.length) return <p className="card">No workouts saved in this period.</p>
  const slug = trends.has(choice) ? choice : trends.keys().next().value
  const points = trends.get(slug)?.points ?? []
  const rows = points.filter(p => p[metric] !== null).map(p => ({ name: label(p.date), value: p[metric] }))
  return <>
    {!!trends.size && <section className="card"><h2>Exercise progress</h2>
      <div className="history-filters"><label>Exercise<select value={slug} onChange={e => setChoice(e.target.value)}>
        {Array.from(trends, ([id, lift]) => <option key={id} value={id}>{lift.name}</option>)}</select></label>
        <label>Show<select value={metric} onChange={e => setMetric(e.target.value)}>
          <option value="weight">Heaviest set (kg)</option><option value="reps">Most reps in one set</option></select></label></div>
      {rows.length ? <Bars rows={rows} /> : <p>No recorded values for this measure.</p>}
    </section>}
    {!!weeks.size && <section className="card"><h2>Weekly muscle volume</h2><p className="muted small">Completed working sets per primary muscle. Weeks start on Monday.</p>
      {Array.from(weeks).reverse().map(([week, totals]) => <div key={week}><h3>Week of {label(week)}</h3>
        <Bars rows={Array.from(totals, ([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)} /></div>)}
    </section>}
    {custom.length>0 && <section className="card"><h2>Custom workouts</h2>{Array.from(custom.reduce((groups,row)=>{
      const key=row.date + ':' + row.payload.sessionId
      if (!groups.has(key)) groups.set(key,[])
      groups.get(key).push(row)
      return groups
    },new Map())).map(([key,rows])=><details key={key}><summary>{label(rows[0].date)} · {rows[0].payload.sessionName} · {rows.length} {rows.length===1?'set':'sets'}</summary>
      <ol>{rows.map(row=><li key={row.id}><strong>{row.payload.exercise.name}</strong> · {setText(row.payload)}</li>)}</ol></details>)}</section>}
    {days.length>0 && <section className="card"><h2>Workout log</h2>{days.map(day => <details key={day.date}><summary>
      {label(day.date)} · {day.name} · {day.status}</summary>
      {day.lifts.length ? day.lifts.map(lift => <div key={lift.name}><strong>{lift.name}</strong><ul>{lift.sets.map(set =>
        <li key={set.setNumber}>Set {set.setNumber} · {set.reps ?? '—'} reps · {set.weightKg == null ? 'Weight unrecorded' : set.weightKg + ' kg'}{set.rpe != null && ' · RPE ' + set.rpe}</li>)}</ul></div>) : <p>No working sets logged.</p>}
    </details>)}</section>}
  </>
}

export default function History() {
  const { data, ready } = useAccountData()
  const [today] = useLocalDate()
  const [page, setPage] = useState(0)
  const [retry, setRetry] = useState(0)
  const { from, to } = historyRange(today, page)
  const [result, setResult] = useState(null)
  useEffect(() => {
    if (!ready) return
    let active = true
    Promise.all([data.sessionRange(from, to).then(summarizeHistory),data.listCustom('set',from,to)]).then(([summary,rows]) => {
      const history = {...summary,custom:rows.sort((a,b)=>b.date.localeCompare(a.date) || a.payload.loggedAt-b.payload.loggedAt)}
      if (active) setResult({ from, to, history })
    }).catch(err => { if (active) setResult({ from, to, error: err.message }) })
    return () => { active = false }
  }, [data, ready, from, to, retry])
  const current = result?.from === from && result.to === to ? result : null
  return <Layout pageClass="history-page"><h1>Workout history</h1>
    <div className="history-pager"><button className="btn-ghost" onClick={() => setPage(page + 1)}>Earlier</button>
      <strong>{label(from)} – {label(to)}</strong><button disabled={!page} className="btn-ghost" onClick={() => setPage(page - 1)}>Later</button></div>
    {!current ? <p role="status">Loading history…</p> : current.error ? <p role="alert">{current.error} <button onClick={() => { setResult(null); setRetry(retry + 1) }}>Try again</button></p>
      : <Results {...current.history} />}
  </Layout>
}
