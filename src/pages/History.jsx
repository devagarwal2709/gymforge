import { useEffect, useState } from 'react'
import { customSessions } from '../lib/customSessions.js'
import { setText } from '../lib/exerciseTracking.js'
import { Link, useSearchParams } from 'react-router-dom'
import Layout from '../components/Layout.jsx'
import { useAccountData } from '../lib/accountData.jsx'
import { useLocalDate } from '../lib/useLocalDate.js'
import { historyRange, summarizeHistory } from '../lib/workoutHistory.js'
import { dayNumber } from '../lib/bodyProgress.js'
import { WorkoutRecap } from '../components/WorkoutTools.jsx'

const label = key => new Date(key + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })

function Bars({ rows }) {
  const max = Math.max(1, ...rows.map(row => row.value))
  return <ul className="history-bars">{rows.map(({ name, value }) => <li key={name}>
    <span>{name}</span><span className="history-track"><i style={{ width: (100 * value / max) + '%' }} /></span><strong>{value}</strong>
  </li>)}</ul>
}

function Results({ days, trends, weeks, refresh, selectedDate, selectedSession }) {
  const {data}=useAccountData()
  const [error,setError]=useState('')
  const [resetting,setResetting]=useState(false)
  async function reset(day) {
    const count=day.lifts.reduce((total,lift)=>total+lift.sets.length,0)
    if(!window.confirm('Reset '+day.name+' on '+day.date+'? This clears '+count+' logged sets and its schedule credit.')) return
    setResetting(true)
    try { await data.resetCustom(day.date,day.id,count);refresh() }
    catch(err){setError(err.message)}finally{setResetting(false)}
  }
  const [choice, setChoice] = useState('')
  const [metric, setMetric] = useState('weight')
  const highlighted = days.find(day => day.date === selectedDate && (selectedSession ? day.id === selectedSession : !day.custom))
  useEffect(() => {
    if (highlighted) document.getElementById('history-recap-' + highlighted.id)?.focus()
  }, [highlighted])
  if (!days.length) return <p className="card">No workouts saved in this period.</p>
  const slug = trends.has(choice) ? choice : trends.keys().next().value
  const points = trends.get(slug)?.points ?? []
  const metrics = Object.entries({weight:'Heaviest set (kg)',reps:'Most reps in one set',seconds:'Longest set (seconds)',distance:'Longest distance (km)'})
    .filter(([key])=>points.some(p=>Number.isFinite(p[key])))
  const selected = metrics.some(([key])=>key===metric) ? metric : metrics[0]?.[0]
  const rows = points.filter(p => Number.isFinite(p[selected])).map(p => ({ name: label(p.date), value: p[selected] }))
  const workingSets = days.flatMap(day=>day.lifts).reduce((count,lift)=>count+lift.sets.length,0)
  const workouts = days.filter(day=>day.lifts.length).length
  return <>
    <p>{workouts} {workouts===1?'workout':'workouts'} · {workingSets} working {workingSets===1?'set':'sets'} in this period</p>
    {!!trends.size && <section className="card"><h2>Exercise progress</h2>
      <div className="history-filters"><label>Exercise<select value={slug} onChange={e => setChoice(e.target.value)}>
        {Array.from(trends, ([id, lift]) => <option key={id} value={id}>{lift.name}</option>)}</select></label>
        <label>Show<select value={selected ?? ''} onChange={e => setMetric(e.target.value)}>
          {metrics.map(([key,title])=><option key={key} value={key}>{title}</option>)}</select></label></div>
      {rows.length ? <Bars rows={rows} /> : <p>No recorded values for this measure.</p>}
    </section>}
    {!!weeks.size && <section className="card"><h2>Weekly muscle volume</h2><p className="muted small">Completed working sets per primary muscle. Weeks start on Monday.</p>
      {Array.from(weeks).reverse().map(([week, totals]) => <div key={week}><h3>Week of {label(week)}</h3>
        <Bars rows={Array.from(totals, ([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)} /></div>)}
    </section>}
    {days.length>0 && <section className="card"><h2>Workout log</h2>{days.map(day => <details key={day.date+day.id} open={day === highlighted || undefined}>
      <summary tabIndex={0} id={'history-recap-' + day.id}>
      {label(day.date)} · {day.name} · {day.status}</summary>
      {day.lifts.length > 0 && <WorkoutRecap name={day.name} partial={day.partial} total={day.total}
        completed={day.lifts.reduce((count, lift) => count + lift.sets.length, 0)} exercises={day.lifts.length}>
        {!day.custom && <Link className="amber-link" to={'/workout?date=' + day.date + '&view=recap'}>View personal bests and next target →</Link>}
      </WorkoutRecap>}
      {day.lifts.length ? day.lifts.map(lift => <div key={lift.name}><strong>{lift.name}</strong><ul>{lift.sets.map(set =>
        <li key={set.setNumber}>{day.custom ? <CustomSet date={day.date} set={set} refresh={refresh}/> : <>Set {set.setNumber} · {set.reps ?? '—'} reps · {set.weightKg == null ? 'Weight unrecorded' : set.weightKg + ' kg'}{set.rpe != null && ' · RPE ' + set.rpe}</>}</li>)}</ul></div>) : <p>No working sets logged.</p>}
      {day.custom ? <button disabled={resetting} onClick={()=>reset(day)}>Reset this workout</button>
        : <Link to={'/workout?date='+day.date}>Edit this workout</Link>}
    </details>)}{error && <p role="alert">{error}</p>}</section>}
  </>
}

function CustomSet({date,set,refresh}) {
  const {data}=useAccountData()
  const [editing,setEditing]=useState(false)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const fields=[['reps','Reps',10000],['weightKg','Weight (kg)',2000],['seconds','Seconds',86400],['distanceKm','Distance (km)',1000]].filter(([key])=>set[key]!=null)
  const row={id:set.id,date,kind:'set'}
  async function change(payload){
    setBusy(true)
    try {
      if(payload)await data.editCustom({...row,payload})
      else await data.removeCustom(row)
      setEditing(false);refresh()
    }catch(err){setError(err.message)}finally{setBusy(false)}
  }
  return <>Set {set.setNumber} · {setText(set)} <button onClick={()=>setEditing(!editing)}>Edit</button>
    {editing && <form className="stack" onSubmit={e=>{
      e.preventDefault()
      const payload={loggedAt:set.loggedAt,sessionId:set.sessionId,sessionName:set.sessionName,exercise:set.exercise}
      const values=new FormData(e.currentTarget)
      for(const [key] of fields)payload[key]=Number(values.get(key))
      change(payload)
    }}>{fields.map(([key,label,max])=><label key={key}>{label}<input type="number" name={key} required defaultValue={set[key]} max={max}
        min={key==='weightKg'?0:key==='distanceKm'?0.000001:1} step={['seconds','reps'].includes(key)?1:'any'}/></label>)}
      <button disabled={busy}>Save set</button><button type="button" disabled={busy} onClick={()=>{
        if(window.confirm('Delete this '+set.exercise.name+' set from '+date+'?'))change(null)
      }}>Delete set</button></form>}{error && <span role="alert">{error}</span>}</>
}

export default function History() {
  const { data, ready } = useAccountData()
  const [today] = useLocalDate()
  const [entryDate,setEntryDate]=useState(today)
  const [params] = useSearchParams()
  const selectedDate = params.get('date')
  const selectedSession = params.get('session')
  const [page, setPage] = useState(() => {
    const offset = dayNumber(historyRange(today, 0).from) - dayNumber(selectedDate ?? today)
    return Number.isFinite(offset) && offset > 0 ? Math.ceil(offset / 28) : 0
  })
  const [retry, setRetry] = useState(0)
  const { from, to } = historyRange(today, page)
  const [result, setResult] = useState(null)
  useEffect(() => {
    if (!ready) return
    let active = true
    Promise.all([data.sessionRange(from,to),data.listCustom('set',from,to),data.listCustom('credit',from,to),data.makeupHistory(from,to)]).then(([scheduled,sets,credits,changes])=>{
      const history=summarizeHistory([...scheduled,...customSessions([...sets,...credits])])
      if (active) setResult({ from, to, history,changes })
    }).catch(err => { if (active) setResult({ from, to, error: err.message }) })
    return () => { active = false }
  }, [data, ready, from, to, retry])
  const current = result?.from === from && result.to === to ? result : null
  return <Layout pageClass="history-page"><h1>Workout history</h1>
    <details className="card"><summary>Log a forgotten workout</summary>
      <label>Workout date<input type="date" max={today} value={entryDate} onChange={e=>setEntryDate(e.target.value)}/></label>
      {entryDate && entryDate<=today && <div className="btn-row"><Link className="btn-ghost" to={'/workout?date='+entryDate}>Open scheduled workout</Link>
        <Link className="btn-ghost" to={'/workout?mode=custom&date='+entryDate}>Open custom workout</Link></div>}
    </details>
    <div className="history-pager"><button className="btn-ghost" onClick={() => setPage(page + 1)}>Earlier</button>
      <strong>{label(from)} – {label(to)}</strong><button disabled={!page} className="btn-ghost" onClick={() => setPage(page - 1)}>Later</button></div>
    {!!current?.changes?.length && <section className="card"><h2>Schedule changes</h2>
      {current.changes.map(d=><details key={d.source}><summary>{label(d.source)} · {d.name} · {d.kind==='skip'?'Skipped':d.kind==='move'?'Moved':d.kind==='easy'?'Easy return':'Redistributed'}</summary>
        {d.changes.map(c=><p key={c.date}>{label(c.date)} · {c.details.join(' · ')}</p>)}</details>)}</section>}
    {!current ? <p role="status">Loading history…</p> : current.error ? <p role="alert">{current.error} <button onClick={() => { setResult(null); setRetry(retry + 1) }}>Try again</button></p>
      : <Results {...current.history} selectedDate={selectedDate} selectedSession={selectedSession} refresh={()=>setRetry(n=>n+1)} />}
  </Layout>
}
