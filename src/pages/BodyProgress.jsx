import { useEffect, useState } from 'react'
import Layout from '../components/Layout.jsx'
import { useAccountData } from '../lib/accountData.jsx'
import { useLocalDate } from '../lib/useLocalDate.js'
import { dayNumber, measures, shiftDate } from '../lib/bodyProgress.js'

const asShown=(value,key,pounds)=>key==='weightKg' && pounds && value!=null ? Number((value*2.20462262185).toFixed(2)) : value
const unitFor=(key,pounds)=>key==='weightKg' && pounds ? 'lb' : measures[key].unit

function Entry({ date, row, busy, save, pounds }) {
  function submit(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const values = Object.fromEntries(Object.keys(measures).map(key => [key, form.get(key) === '' ? null : Number(form.get(key))]))
    if(pounds && values.weightKg!=null) values.weightKg=values.weightKg===asShown(row?.weightKg,'weightKg',true)
      ? row.weightKg : values.weightKg/2.20462262185
    save({ date, ...values, intakeComplete: form.has('complete') })
  }
  return <form onSubmit={submit} className="meal-fields">
    {Object.entries(measures).map(([key, m]) => <label key={key}>{m.label} ({unitFor(key,pounds)})
      <input type="number" name={key} min={asShown(m.min,key,pounds)} max={asShown(m.max,key,pounds)} step="any" defaultValue={asShown(row?.[key],key,pounds) ?? ''} /></label>)}
    <label className="body-check"><input type="checkbox" name="complete" defaultChecked={row?.intakeComplete} />I logged everything I ate and drank on this date.</label>
    <button disabled={busy} className="btn-primary">Save entry</button>
  </form>
}

function Trend({ rows, edit, pounds }) {
  const [metric, setMetric] = useState('weightKg')
  const { label } = measures[metric]
  const unit=unitFor(metric,pounds)
  const points = rows.filter(r => r[metric] != null).map(r=>({...r,[metric]:asShown(r[metric],metric,pounds)}))
  const start = points[0], end = points.at(-1)
  const values = points.map(p => p[metric])
  const low = Math.min(...values), high = Math.max(...values)
  const coords = points.map(p => ({
    x: 5 + 310 * (dayNumber(p.date) - dayNumber(start.date)) / (dayNumber(end.date) - dayNumber(start.date) || 1),
    y: high === low ? 42 : 80 - 75 * (p[metric] - low) / (high - low),
  }))
  return <section className="card meal-fields"><h2>{metric==='weightKg'?'Weight by date':'Measurement trends'}</h2>
    <label>Measurement<select value={metric} onChange={e => setMetric(e.target.value)}>
      {Object.entries(measures).map(([key, m]) => <option key={key} value={key}>{m.label}</option>)}</select></label>
    {start ? <><p>{start.date} · {start[metric]} {unit}{start !== end && <> → {end.date} · {end[metric]} {unit}</>}</p>
      <svg viewBox="0 0 320 85" role="img" aria-label={label + ' trend in ' + unit}>
        <polyline points={coords.map(p => p.x + ',' + p.y).join(' ')} fill="none" stroke="var(--amber)" strokeWidth="2" />
        {coords.map((p, i) => <circle key={points[i].date} cx={p.x} cy={p.y} r="2.5" fill="var(--amber)"><title>{points[i].date} · {values[i]} {unit}</title></circle>)}
      </svg><ul className="measurement-list">{points.slice().reverse().map(p => <li key={p.date}>
        <span>{p.date} · {p[metric]} {unit}</span><button className="btn-ghost sm" onClick={()=>edit(p.date)}>Edit entry</button></li>)}</ul></> :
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
      <Trend pounds={profile?.unit==='lbs'} rows={result.rows} edit={selected=>{setDate(selected);document.getElementById('entry-date')?.focus()}} />
      <section className="card meal-fields"><h2>{row?'Edit daily entry':'Daily entry'}</h2>
        <label>Date<input id="entry-date" type="date" max={today} disabled={busy} value={date} onChange={e => { if (e.target.value && e.target.value <= today) { setDate(e.target.value); setNotice('') } }} /></label>
        <Entry pounds={profile?.unit==='lbs'} key={JSON.stringify([date,row])} row={row} busy={busy} date={date} save={r => update(() => data.saveMetric(r), 'Entry saved.')} />
        {row && <button className="btn-ghost" disabled={busy} onClick={()=>{
          if(window.confirm('Delete all measurements and the intake-complete mark for '+date+'?'))
            update(()=>data.saveMetric({date,weightKg:null,bodyFatPct:null,waistCm:null,intakeComplete:false}),'Dated entry deleted.')
        }}>Delete this entry</button>}
      </section>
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
