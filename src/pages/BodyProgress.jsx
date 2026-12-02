import { useEffect, useState } from 'react'
import Layout from '../components/Layout.jsx'
import ViewStatus from '../components/ViewStatus.jsx'
import { displayDate } from '../lib/displayDate.js'
import { useAccountData } from '../lib/accountData.jsx'
import { useLocalDate } from '../lib/useLocalDate.js'
import { measures, shiftDate } from '../lib/bodyProgress.js'

import MeasurementTrend, { asShown, unitFor } from '../components/MeasurementTrend.jsx'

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
  return <>
    <div className="page-header progress-heading"><h1>Body progress</h1><p className="muted">Record measurements and review your changes over time.</p></div>
    {error && <ViewStatus kind="error" title={result ? 'Couldn’t update progress' : 'Couldn’t load measurements'}
      retry={() => { setError(''); setRetry(n => n + 1) }}>{error}</ViewStatus>}
    {!result ? !error && <ViewStatus kind="loading" title="Loading measurements…" /> : <div className="body-progress-layout">
      <MeasurementTrend pounds={profile?.unit==='lbs'} rows={result.rows} edit={selected=>{setDate(selected);document.getElementById('entry-date')?.focus()}} />
      <div className="body-progress-controls meal-diary">
      <section className="card meal-fields"><h2>{row?'Edit daily entry':'Daily entry'}</h2>
        <label>Date<input id="entry-date" type="date" max={today} disabled={busy} value={date} onChange={e => { if (e.target.value && e.target.value <= today) { setDate(e.target.value); setNotice('') } }} /></label>
        <Entry pounds={profile?.unit==='lbs'} key={JSON.stringify([date,row])} row={row} busy={busy} date={date} save={r => update(() => data.saveMetric(r), 'Entry saved.')} />
        {row && <button className="btn-ghost is-destructive" disabled={busy} onClick={()=>{
          if(window.confirm('Delete all measurements and the intake-complete mark for '+displayDate(date)+'?'))
            update(()=>data.saveMetric({date,weightKg:null,bodyFatPct:null,waistCm:null,intakeComplete:false}),'Dated entry deleted.')
        }}>Delete this entry</button>}
      </section>
      <section className="card meal-fields"><h2>Adaptive calorie target</h2>
        {profile?.nutrition && <p>Current target · {profile.nutrition.calories} kcal/day</p>}
        <small>Review period · {displayDate(shiftDate(today, -21))} to {displayDate(shiftDate(today, -1))}</small>
        {estimate.reason ? <p>{estimate.reason}</p> : <>
          <p>Average logged intake was {estimate.intake} kcal/day across {estimate.days} complete food days. Your seven-day average weight changed by {estimate.change.toFixed(2)} kg over {estimate.span} days.</p>
          <p>The trend suggests maintenance near {estimate.observed} kcal/day. Water shifts and incomplete records can affect this estimate. LiftStreak limits the change in estimated maintenance to 150 kcal/day from your profile estimate.</p>
          <button className="btn-primary" disabled={busy || profile?.adaptiveMaintenance === estimate.maintenance} onClick={() => update(() => changeTarget(today, false), 'Target updated.')}>Use {estimate.calories} kcal/day</button>
        </>}
        {profile?.adaptiveMaintenance != null && <button className="btn-ghost" disabled={busy} onClick={() => update(() => changeTarget(today, true), 'Profile target restored.')}>Restore profile target</button>}
      </section>
      <p role="status">{notice}</p>
      </div>
    </div>}
  </>
}

export default function BodyProgress() {
  const { ready } = useAccountData()
  const [today] = useLocalDate()
  return <Layout back="/nutrition" backLabel="Nutrition" pageClass="body-progress-page">{ready ? <Tracker key={today} today={today} /> :
    <><h1>Body progress</h1><ViewStatus kind="loading" title="Loading profile…" /></>}</Layout>
}
