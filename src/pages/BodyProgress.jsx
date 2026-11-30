import { useEffect, useState } from 'react'
import Layout from '../components/Layout.jsx'
import { useAccountData } from '../lib/accountData.jsx'
import { useLocalDate } from '../lib/useLocalDate.js'
import { dayNumber, measures, shiftDate } from '../lib/bodyProgress.js'

function Entry({ date, row, busy, save }) {
  function submit(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const values = Object.fromEntries(Object.keys(measures).map(key => [key, form.get(key) === '' ? null : Number(form.get(key))]))
    save({ date, ...values, intakeComplete: form.has('complete') })
  }
  return <form onSubmit={submit} className="meal-fields">
    {Object.entries(measures).map(([key, m]) => <label key={key}>{m.label} ({m.unit})
      <input type="number" name={key} min={m.min} max={m.max} step="0.1" defaultValue={row?.[key] ?? ''} /></label>)}
    <label className="body-check"><input type="checkbox" name="complete" defaultChecked={row?.intakeComplete} />I logged everything I ate and drank on this date.</label>
    <button disabled={busy} className="btn-primary">Save entry</button>
  </form>
}

function Trend({ rows }) {
  const [metric, setMetric] = useState('weightKg')
  const { label, unit } = measures[metric]
  const points = rows.filter(r => r[metric] != null)
  const start = points[0], end = points.at(-1)
  const values = points.map(p => p[metric])
  const low = Math.min(...values), high = Math.max(...values)
  const coords = points.map(p => ({
    x: 5 + 310 * (dayNumber(p.date) - dayNumber(start.date)) / (dayNumber(end.date) - dayNumber(start.date) || 1),
    y: high === low ? 42 : 80 - 75 * (p[metric] - low) / (high - low),
  }))
  return <section className="card meal-fields"><h2>Measurement trends</h2>
    <label>Measurement<select value={metric} onChange={e => setMetric(e.target.value)}>
      {Object.entries(measures).map(([key, m]) => <option key={key} value={key}>{m.label}</option>)}</select></label>
    {start ? <><p>{start.date} · {start[metric]} {unit}{start !== end && <> → {end.date} · {end[metric]} {unit}</>}</p>
      <svg viewBox="0 0 320 85" role="img" aria-label={label + ' trend in ' + unit}>
        <polyline points={coords.map(p => p.x + ',' + p.y).join(' ')} fill="none" stroke="var(--amber)" strokeWidth="2" />
        {coords.map((p, i) => <circle key={points[i].date} cx={p.x} cy={p.y} r="2.5" fill="var(--amber)"><title>{points[i].date} · {values[i]} {unit}</title></circle>)}
      </svg><details><summary>Recorded values</summary>{points.slice().reverse().map(p => <p key={p.date}>{p.date} · {p[metric]} {unit}</p>)}</details></> :
      <p>No {label.toLowerCase()} entries yet.</p>}
  </section>
}

function Tracker({ today }) {
  const { data, profile, changeTarget } = useAccountData()
  const [date, setDate] = useState(today)
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let active = true
    data.progress(today).then(r => { if (active) setResult(r) }).catch(err => { if (active) setError(err.message) })
    return () => { active = false }
  }, [data, today, retry])
  async function update(fn, message) {
    setBusy(true); setError(''); setNotice('')
    try { await fn(); setResult(await data.progress(today)); setNotice(message) }
    catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  const estimate = result?.estimate
  const row = result?.rows.find(r => r.date === date)
  return <div className="meal-diary"><h1>Body progress</h1>
    {error && <p role="alert" className="error">{error} <button onClick={() => { setError(''); setRetry(n => n + 1) }}>Reload</button></p>}
    {!result ? !error && <p role="status">Loading measurements…</p> : <>
      <section className="card meal-fields"><h2>Daily entry</h2>
        <label>Date<input type="date" max={today} disabled={busy} value={date} onChange={e => { if (e.target.value && e.target.value <= today) { setDate(e.target.value); setNotice('') } }} /></label>
        <Entry key={date} row={row} busy={busy} date={date} save={r => update(() => data.saveMetric(r), 'Entry saved.')} />
      </section>
      <Trend rows={result.rows} />
      <section className="card meal-fields"><h2>Adaptive calorie target</h2>
        {profile?.nutrition && <p>Current target · {profile.nutrition.calories} kcal/day</p>}
        <small>Review period · {shiftDate(today, -21)} to {shiftDate(today, -1)}</small>
        {estimate.reason ? <p>{estimate.reason}</p> : <>
          <p>Average logged intake was {estimate.intake} kcal/day across {estimate.days} complete food days. Your seven-day average weight changed by {estimate.change.toFixed(2)} kg over {estimate.span} days.</p>
          <p>The trend suggests maintenance near {estimate.observed} kcal/day. Water shifts and incomplete records can affect this estimate. LiftStreak limits the change in estimated maintenance to 150 kcal/day from your profile estimate.</p>
          <button className="btn-primary" disabled={busy || profile?.adaptiveMaintenance === estimate.maintenance} onClick={() => update(() => changeTarget(today, false), 'Target updated.')}>Use {estimate.calories} kcal/day</button>
        </>}
        {profile?.adaptiveMaintenance != null && <button className="btn-ghost" disabled={busy} onClick={() => update(() => changeTarget(today, true), 'Profile target restored.')}>Restore profile target</button>}
      </section>
      <p role="status">{notice}</p>
    </>}
  </div>
}

export default function BodyProgress() {
  const { ready } = useAccountData()
  const [today] = useLocalDate()
  return <Layout back="/nutrition" backLabel="Nutrition">{ready ? <Tracker key={today} today={today} /> : <p>Loading profile…</p>}</Layout>
}
