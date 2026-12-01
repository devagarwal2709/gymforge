import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import Layout from '../components/Layout.jsx'
import { useAuth } from '../lib/AuthProvider.jsx'
import { useAccountData } from '../lib/accountData.jsx'
import { fetchExercises } from '../lib/library.js'
import { trackingLabels, setText } from '../lib/exerciseTracking.js'
import { dateKey } from '../lib/storage.js'
import { customDraftKey, readCustomDraft } from '../lib/customWorkoutData.js'
import { hasTrainingProfile } from '../lib/workoutPlan.js'

const uuid = () => crypto.randomUUID()
const blank = () => ({ name:'', exercises:[], sessionId:null })
function makeRow(kind,payload) { return { id:uuid(), kind, date:dateKey(), payload } }

export default function CustomWorkout() {
  const { user, loading } = useAuth()
  const { data,profile,favourites } = useAccountData()
  return <Layout back="/workout" backLabel="Scheduled workout">
    <div className="page-header"><div className="eyebrow">Workout</div><h1>Custom workout</h1></div>
    {loading ? <p role="status">Loading…</p> : <Builder key={user?.id || 'guest'} owner={user?.id || 'guest'} data={data} profile={profile} favourites={favourites}/>}
  </Layout>
}

function Builder({ owner, data, profile, favourites }) {
  const key = customDraftKey(owner)
  const [params]=useSearchParams()
  const [draft,setDraft] = useState(() => {
    const saved=readCustomDraft(owner) ?? blank(), date=params.get('date')
    return !saved.sessionId && date && date<=dateKey() && dateKey(new Date(date+'T12:00:00'))===date ? {...saved,date} : saved
  })
  const [routines,setRoutines] = useState([])
  const [personal,setPersonal] = useState([])
  const [scheduled,setScheduled]=useState(false)
  const chosenDate=draft.date || dateKey()
  useEffect(()=>{
    let active=true
    if(hasTrainingProfile(profile)) data.getPlan(profile,favourites).then(plan=>{
      const day=(new Date(chosenDate+'T12:00:00').getDay()+6)%7
      if(active)setScheduled(Boolean(plan?.days[day]?.exercises.length))
    }).catch(()=>{if(active)setScheduled(false)})
    return ()=>{active=false}
  },[data,profile,favourites,chosenDate])
  const [logged,setLogged] = useState([])
  useEffect(() => {
    let active=true
    if (draft.sessionId) {
      const today=chosenDate
      data.listCustom('set',today,today).then(rows=>{
        if(active)setLogged(current=>[...new Map([...rows.filter(r=>r.payload.sessionId===draft.sessionId),...current].map(r=>[r.id,r])).values()])
      }).catch(err=>{if(active)setError(err.message)})
    } else setLogged([])
    return ()=>{active=false}
  },[data,draft.sessionId,chosenDate])
  const [query,setQuery] = useState('')
  const [matches,setMatches] = useState([])
  const [searchError,setSearchError] = useState('')
  const [mode,setMode] = useState('reps')
  const [error,setError] = useState('')
  const [notice,setNotice] = useState('')
  const [busy,setBusy] = useState(false)
  const [searched,setSearched] = useState(false)
  useEffect(() => { sessionStorage.setItem(key,JSON.stringify(draft)) },[draft,key])
  useEffect(() => {
    let active = true
    Promise.all([data.listCustom('routine'),data.listCustom('movement')]).then(([saved, moves]) => {
      if (active) { setRoutines(saved); setPersonal(moves) }
    }).catch(err => { if (active) setError(err.message) })
    return () => { active = false }
  },[data])
  useEffect(() => {
    let active = true
    setMatches([]); setSearchError(''); setSearched(false)
    if (!query.trim()) return
    const timer = setTimeout(() => fetchExercises({q:query.trim(),limit:18}).then(result => {
      if (active) { setMatches(result.items); setSearched(true) }
    }).catch(() => { if (active) setSearchError('Library search needs a connection. You can still use saved exercises.') }),180)
    return () => { active = false; clearTimeout(timer) }
  },[query])
  async function persist(kind,payload) {
    setBusy(true); setError('')
    try { return await data.saveCustom(makeRow(kind,payload)) }
    catch (err) { setError(err.message); return null }
    finally { setBusy(false) }
  }
  function add(ex) {
    const exercise = {slug:ex.slug,name:ex.name,mode:ex.mode,...(ex.primary?.length ? {primary:ex.primary} : {})}
    setDraft(d => ({...d,exercises:[...d.exercises,exercise]}))
    setQuery(''); setNotice(ex.name + ' added.')
  }
  function move(index,offset) {
    const exercises=[...draft.exercises]
    const [ex]=exercises.splice(index,1)
    exercises.splice(index+offset,0,ex)
    setDraft({...draft,exercises})
  }
  const personalMatches = personal.map(row=>row.payload).filter(ex=>ex.name.toLowerCase().includes(query.trim().toLowerCase()))
  if (draft.sessionId) return <>
    <h2>{draft.name || 'Custom workout'}</h2>
    {draft.exercises.map((ex,i)=><SetLogger key={i + ex.slug} exercise={ex} session={draft} data={data} saved={logged.filter(row=>row.payload.exercise.slug===ex.slug)} onLog={row=>setLogged(items=>[...items,row])}/>)}
    {logged.length>0 && <button className="btn-ghost" disabled={busy} onClick={async()=>{
      if(!window.confirm('Reset '+draft.name+' on '+chosenDate+' and clear '+logged.length+' sets?'))return
      setBusy(true)
      try {
        await data.resetCustom(chosenDate,draft.sessionId,logged.length)
        setLogged([])
        setDraft({...draft,sessionId:null,credited:false})
        setNotice('Workout reset. Your exercise list is ready to use again.')
      }catch(err){setError(err.message)}finally{setBusy(false)}
    }}>Reset this workout</button>}
    {error && <p role="alert">{error}</p>}
    {scheduled && logged.length>0 && <button className="btn-ghost" disabled={busy || draft.credited} onClick={async()=>{
      setBusy(true)
      try {
        await data.saveCustom({kind:'credit',id:draft.sessionId,date:chosenDate,payload:{sessionId:draft.sessionId}})
        setDraft({...draft,credited:true})
      } catch(err){setError(err.message)} finally{setBusy(false)}
    }}>{draft.credited?'Counted toward your schedule':'Count as scheduled workout for '+chosenDate}</button>}
    <div className="btn-row spaced"><button className="btn-primary" onClick={() => { setDraft(blank()); setNotice('Workout finished. Your logged sets are in History.') }}>Finish workout</button>
    <Link className="btn-ghost" to="/history">View History</Link></div>
  </>
  return <div className="stack">
    {routines.length>0 && <section className="card"><h2>My routines</h2>{routines.map(row=><button key={row.id} className="btn-ghost" onClick={()=>{
      setDraft({...row.payload,routineId:row.id,routineDate:row.date,sessionId:null}); setNotice('Routine loaded. Review the order or start logging.')
    }}>{row.payload.name}</button>)}</section>}
    <section className="card stack"><label>Workout name (optional)<input className="search-input" maxLength={100} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
    <label>Workout date<input type="date" required max={dateKey()} value={chosenDate} onChange={e=>{if(e.target.value && e.target.value<=dateKey())setDraft({...draft,date:e.target.value})}}/></label>
    <label>Find an exercise<input className="search-input" type="search" maxLength={100} placeholder="Try forearm plank or bench press" value={query} onChange={e=>setQuery(e.target.value)}/></label>
    {query.trim() && <div className="stack">
      {searchError && <p role="status">{searchError}</p>}
      {[...personalMatches,...matches].map(ex=><button key={ex.slug} className="btn-ghost" disabled={draft.exercises.length>=40 || draft.exercises.some(x=>x.slug===ex.slug)} onClick={()=>add(ex)}>{ex.name} · {trackingLabels[ex.mode]}</button>)}
      {(searched || searchError) && ![...personalMatches,...matches].some(ex=>ex.name.toLowerCase()===query.trim().toLowerCase()) && <details><summary>Add “{query.trim()}” as a personal exercise</summary>
        <label>How do you track it?<select value={mode} onChange={e=>setMode(e.target.value)}>{Object.entries(trackingLabels).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
        <button className="btn-ghost" disabled={busy || draft.exercises.length>=40} onClick={async()=>{
          const ex={slug:'personal-'+uuid(),name:query.trim(),mode}
          const row=await persist('movement',ex)
          if(row){setPersonal(items=>[...items,row]);add(ex)}
        }}>Save personal exercise</button></details>}
    </div>}</section>
    {draft.exercises.length>0 && <section className="card stack"><h2>Exercise order</h2>
      {draft.exercises.map((ex,i)=><div key={ex.slug} className="routine-row"><strong>{i+1}. {ex.name}</strong>
        <select aria-label={'Tracking for '+ex.name} value={ex.mode} onChange={e=>setDraft({...draft,exercises:draft.exercises.map((x,j)=>j===i?{...x,mode:e.target.value}:x)})}>
          {Object.entries(trackingLabels).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select>
        <div className="btn-row"><button className="btn-ghost sm" disabled={!i} aria-label={'Move '+ex.name+' up'} onClick={()=>move(i,-1)}>↑</button>
        <button className="btn-ghost sm" disabled={i===draft.exercises.length-1} aria-label={'Move '+ex.name+' down'} onClick={()=>move(i,1)}>↓</button>
        <button className="btn-ghost sm" onClick={()=>setDraft({...draft,exercises:draft.exercises.filter((_,j)=>j!==i)})}>Remove</button></div></div>)}
      <div className="btn-row"><button className="btn-primary" disabled={busy} onClick={()=>setDraft({...draft,date:chosenDate,name:draft.name.trim()||'Custom workout',sessionId:uuid()})}>Start logging</button>
      {draft.routineId && <button className="btn-ghost" disabled={busy || !draft.name.trim()} onClick={async()=>{
        setBusy(true)
        try {const row=await data.editCustom({id:draft.routineId,date:draft.routineDate,kind:'routine',payload:{name:draft.name.trim(),exercises:draft.exercises}})
          setRoutines(items=>items.map(x=>x.id===row.id?row:x));setNotice('Routine changes saved.')
        }catch(err){setError(err.message)}finally{setBusy(false)}
      }}>Save changes</button>}
      {draft.routineId && <button className="btn-ghost" disabled={busy} onClick={async()=>{
        if(!window.confirm('Delete this saved routine? Previously logged sets will stay in History.'))return
        setBusy(true)
        try{await data.removeCustom({id:draft.routineId,date:draft.routineDate,kind:'routine'});setRoutines(items=>items.filter(x=>x.id!==draft.routineId));setDraft(blank());setNotice('Routine deleted.')}
        catch(err){setError(err.message)}finally{setBusy(false)}
      }}>Delete routine</button>}
      <button className="btn-ghost" disabled={busy || !draft.name.trim()} onClick={async()=>{
        const row=await persist('routine',{name:draft.name.trim(),exercises:draft.exercises})
        if(row){setRoutines(items=>[...items,row]);setNotice('Routine saved for next time.')}
      }}>{draft.routineId?'Save as new routine':'Save named routine'}</button></div></section>}
    {notice && <p role="status">{notice}</p>}{error && <p className="error" role="alert">{error}</p>}
  </div>
}

function SetLogger({exercise,session,data,saved,onLog}) {
  const [start,setStart]=useState(null)
  const [now,setNow]=useState(Date.now)
  const [seconds,setSeconds]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const timed=['time','distance'].includes(exercise.mode)
  useEffect(()=>{
    if(start===null) return
    const timer=setInterval(()=>setNow(Date.now()),250)
    return ()=>clearInterval(timer)
  },[start])
  async function submit(e) {
    e.preventDefault()
    const form=new FormData(e.currentTarget)
    const payload={sessionId:session.sessionId,sessionName:session.name,exercise,loggedAt:Date.now()}
    for(const k of ['reps','weightKg','distanceKm','seconds']) if(form.has(k))payload[k]=Number(form.get(k))
    setBusy(true);setError('')
    try { const row=await data.saveCustom({...makeRow('set',payload),date:session.date || dateKey()});onLog(row) }
    catch(err){setError(err.message)}
    finally{setBusy(false)}
  }
  return <section className="card spaced"><h3>{exercise.name}</h3>
    <form className="stack" onSubmit={submit}>
      {!timed && <label>Reps<input name="reps" type="number" min="1" max="10000" required/></label>}
      {exercise.mode==='weight' && <label>Weight (kg)<input name="weightKg" type="number" min="0" max="2000" step="any" required/></label>}
      {timed && <><label>Time (seconds)<input name="seconds" type="number" min="1" max="86400" required disabled={start!==null} value={seconds} onChange={e=>setSeconds(e.target.value)}/></label>
        <button type="button" className="btn-ghost" onClick={()=>{
          if(start===null){const t=Date.now();setNow(t);setStart(t)}
          else{setSeconds(String(Math.max(1,Math.round((Date.now()-start)/1000))));setStart(null)}
        }}>{start===null?'Start timer':'Stop timer · '+Math.floor((now-start)/1000)+' s'}</button></>}
      {exercise.mode==='distance' && <label>Distance (km)<input name="distanceKm" type="number" step="any" min="0.000001" max="1000" required/></label>}
      <button className="btn-primary" disabled={busy || start!==null}>Log set</button>
    </form>
    <ul aria-live="polite">{[...saved].sort((a,b)=>a.payload.loggedAt-b.payload.loggedAt).map((row,i)=><li key={row.id}>Set {i+1} · {setText(row.payload)}</li>)}</ul>
    {error && <p role="alert">{error}</p>}</section>
}
