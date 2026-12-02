import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import Layout from '../components/Layout.jsx'
import { useAuth } from '../lib/AuthProvider.jsx'
import { useAccountData } from '../lib/accountData.jsx'
import { fetchExercises } from '../lib/library.js'
import { trackingLabels, setText } from '../lib/exerciseTracking.js'
import { dateKey } from '../lib/storage.js'
import { customDraftKey, readCustomDraft } from '../lib/customWorkoutData.js'
import { hasTrainingProfile, scheduledWorkout } from '../lib/workoutPlan.js'
import { shiftDate } from '../lib/bodyProgress.js'
import { useRestTimer } from '../lib/useRestTimer.js'
import { PlateCalculator, RecapHistoryLink, RestBar, WorkoutRecap } from '../components/WorkoutTools.jsx'
import { beginnerRoutines, previousExerciseResults } from '../lib/routinePresets.js'

const uuid = () => crypto.randomUUID()
const blank = () => ({ name:'', exercises:[], sessionId:null })
function makeRow(kind,payload) { return { id:uuid(), kind, date:dateKey(), payload } }

export default function CustomWorkout() {
  const { user, loading } = useAuth()
  const { data,profile,favourites,notice } = useAccountData()
  return <Layout back="/workout" backLabel="Scheduled workout">
    <div className="page-header"><div className="eyebrow">Workout</div><h1>Custom workout</h1></div>
    {loading ? <p role="status">Loading…</p> : <Builder key={user?.id || 'guest'} owner={user?.id || 'guest'} data={data} profile={profile} favourites={favourites} syncNotice={notice}/>}
  </Layout>
}

function Builder({ owner, data, profile, favourites, syncNotice }) {
  const key = customDraftKey(owner)
  const [params]=useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const [incomingRoutine, setIncomingRoutine] = useState(null)
  const drag = useRef(null)
  const [dragging, setDragging] = useState(null)
  const [draft,setDraft] = useState(() => {
    const saved=readCustomDraft(owner) ?? blank(), date=params.get('date')
    return !saved.sessionId && date && date<=dateKey() && dateKey(new Date(date+'T12:00:00'))===date ? {...saved,date} : saved
  })
  const [routines,setRoutines] = useState([])
  const [personal,setPersonal] = useState([])
  const [scheduled,setScheduled]=useState(false)
  const [plateOpen, setPlateOpen] = useState(false)
  const [recap, setRecap] = useState(null)
  const [pendingSets, setPendingSets] = useState(0)
  const [queuedSets, setQueuedSets] = useState(0)
  const [retryingSync, setRetryingSync] = useState(false)
  const chosenDate=draft.date || dateKey()
  const rest = useRestTimer(JSON.stringify([owner, 'custom']), Boolean(draft.sessionId) && chosenDate === dateKey())
  useEffect(()=>{
    let active=true
    if(hasTrainingProfile(profile)) data.getPlan(profile,favourites).then(plan=>{
      if(active)setScheduled(Boolean(scheduledWorkout(plan, chosenDate)))
    }).catch(()=>{if(active)setScheduled(false)})
    return ()=>{active=false}
  },[data,profile,favourites,chosenDate])
  const [logged,setLogged] = useState([])
  const [recent, setRecent] = useState([])
  const [previousSets, setPreviousSets] = useState([])
  const hasExercises = draft.exercises.length > 0
  const previous = useMemo(() => previousExerciseResults(previousSets, recent), [previousSets, recent])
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
  useEffect(() => {
    if (!hasExercises) return
    let active = true
    const from = shiftDate(chosenDate, -84), to = shiftDate(chosenDate, -1)
    Promise.allSettled([data.sessionRange(from, to), data.listCustom('set', from, to)]).then(([scheduled, custom]) => {
      if (!active) return
      setPreviousSets(scheduled.value ?? [])
      setRecent(custom.value ?? [])
    })
    return () => { active = false }
  }, [data, chosenDate, hasExercises])
  useEffect(() => {
    if (!data.pendingCustomSets || !draft.sessionId) return
    let active = true
    data.pendingCustomSets(chosenDate, draft.sessionId).then(count => { if (active) setQueuedSets(count) }).catch(() => {})
    return () => { active = false }
  }, [data, draft.sessionId, chosenDate, logged, syncNotice])
  const [query,setQuery] = useState('')
  const [matches,setMatches] = useState([])
  const [searchError,setSearchError] = useState('')
  const [mode,setMode] = useState('reps')
  const [error,setError] = useState('')
  const [notice,setNotice] = useState('')
  const [busy,setBusy] = useState(false)
  const [searched,setSearched] = useState(false)
  useEffect(() => {
    try { sessionStorage.setItem(key, JSON.stringify(draft)) } catch {}
  }, [draft, key])
  useEffect(() => {
    const exercise = location.state?.addExercise
    const routine = location.state?.repeatWorkout
    if (!exercise && !routine) return
    if (routine) setIncomingRoutine(routine)
    if (exercise && Object.hasOwn(trackingLabels, exercise.mode)) {
      setDraft(current => {
        if (current.exercises.length >= 40 || current.exercises.some(ex => ex.slug === exercise.slug)) return current
        return { ...current, exercises: [...current.exercises, exercise] }
      })
      if (draft.exercises.some(ex => ex.slug === exercise.slug)) setNotice(exercise.name + ' is already in this workout.')
      else if (draft.exercises.length >= 40) setNotice('This workout already has 40 exercises.')
      else setNotice(exercise.name + ' added to this workout.')
    }
    navigate(location.pathname + location.search, { replace: true, state: null })
  }, [location, navigate, draft.exercises])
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
    if (offset === 0 || index + offset < 0 || index + offset >= draft.exercises.length) return
    const exercises=[...draft.exercises]
    const [ex]=exercises.splice(index,1)
    exercises.splice(index+offset,0,ex)
    setDraft({...draft,exercises})
    setNotice(ex.name + ' moved to position ' + (index + offset + 1) + '.')
  }
  function loadRoutine(routine, row, date = chosenDate) {
    if (draft.exercises.length && !window.confirm('Replace the exercise list in this draft? Saved workouts stay in History.')) return
    setDraft({ name: routine.name, exercises: routine.exercises, date,
      ...(row ? { routineId: row.id, routineDate: row.date } : {}), sessionId: null })
    setIncomingRoutine(null)
    setNotice(routine.name + ' loaded. Review the exercises before you start.')
  }
  const personalMatches = personal.map(row=>row.payload).filter(ex=>ex.name.toLowerCase().includes(query.trim().toLowerCase()))
  if (recap) return <WorkoutRecap {...recap}>
    <div className="btn-row">
      <RecapHistoryLink date={recap.date} id={recap.id} />
      <button className="btn-ghost" type="button" onClick={() => setRecap(null)}>Start another workout</button>
    </div>
  </WorkoutRecap>

  function finish() {
    const movements = draft.exercises.filter(ex => logged.some(row => row.payload.exercise.slug === ex.slug))
    const records = movements.flatMap(ex => {
      const earlier = recent.filter(row => row.payload.exercise.slug === ex.slug).map(row => row.payload)
      const current = logged.filter(row => row.payload.exercise.slug === ex.slug).map(row => row.payload)
      const metric = { weight: 'weightKg', reps: 'reps', time: 'seconds', distance: 'distanceKm' }[ex.mode]
      const previous = earlier.map(set => set[metric]).filter(Number.isFinite)
      return previous.length && Math.max(...current.map(set => set[metric])) > Math.max(...previous) ? [ex.name + ' · Best in the last 12 weeks'] : []
    })
    const first = movements[0]
    const last = first && logged.filter(row => row.payload.exercise.slug === first.slug).sort((a, b) => b.payload.loggedAt - a.payload.loggedAt)[0]
    rest.stop()
    setRecap({ name: draft.name, date: chosenDate, id: draft.sessionId, completed: logged.length, exercises: movements.length,
      records, next: last && 'Start with ' + setText(last.payload) + ' on ' + first.name + ' if it felt manageable.' })
    setDraft(blank())
  }

  if (draft.sessionId) return <>
    <h2>{draft.name || 'Custom workout'}</h2>
    {incomingRoutine && <p className="notice">Finish this workout or return to its exercise list before loading {incomingRoutine.name}.</p>}
    {notice && <p className="notice" role="status">{notice}</p>}
    <div className="gym-actions btn-row">
      <button className="btn-ghost" type="button" onClick={() => setPlateOpen(true)}>Plate calculator</button>
      <button className="btn-primary" type="button" onClick={() => {
        const last = logged.at(-1)?.payload.exercise.slug
        const index = draft.exercises.findIndex(ex => ex.slug === last)
        document.getElementById('custom-lift-' + draft.exercises[(index + 1) % draft.exercises.length]?.slug)?.focus()
      }}>Next exercise</button>
    </div>
    {draft.exercises.map((ex, i) => <SetLogger key={i + ex.slug} exercise={ex} session={draft} data={data}
      timerKey={JSON.stringify([owner, draft.sessionId, ex.slug])}
      saved={logged.filter(row => row.payload.exercise.slug === ex.slug)}
      lastSession={previous.get(ex.slug + ':' + ex.mode)?.set}
      onPending={change => setPendingSets(count => count + change)}
      onLog={row => { setLogged(items => [...items, row]); rest.start(90, ex.name) }} />)}
    {logged.length > 0 && <p className="workout-sync muted small" role="status">
      {pendingSets || retryingSync ? 'Saving or syncing…' : owner === 'guest' ? 'Saved on this device' :
        queuedSets ? 'Saved on this device · Sync pending' : 'Synced to your account'}
      {queuedSets > 0 && data.sync && <button className="amber-link" disabled={retryingSync} onClick={async () => {
        setRetryingSync(true)
        setError('')
        try {
          await data.sync()
          setQueuedSets(await data.pendingCustomSets(chosenDate, draft.sessionId))
        } catch (err) { setError(err.message) }
        finally { setRetryingSync(false) }
      }}>Try sync again</button>}
    </p>}
    {logged.length>0 && <button className="btn-ghost" disabled={busy || pendingSets > 0} onClick={async()=>{
      if(!window.confirm('Reset '+draft.name+' on '+chosenDate+' and clear '+logged.length+' sets?'))return
      setBusy(true)
      try {
        await data.resetCustom(chosenDate,draft.sessionId,logged.length)
        setLogged([])
        rest.stop()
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
    <div className="btn-row spaced"><button className="btn-primary" disabled={busy || pendingSets > 0 || !logged.length} onClick={finish}>Finish workout</button>
    <Link className="btn-ghost" to="/history">View History</Link></div>
    {!logged.length && <button className="btn-ghost" disabled={pendingSets > 0} onClick={() => {
      rest.stop()
      setDraft({ ...draft, sessionId: null })
    }}>Back to exercise list</button>}
    <PlateCalculator open={plateOpen} close={() => setPlateOpen(false)} />
    <RestBar rest={rest} />
  </>
  return <div className="stack">
    {incomingRoutine && <section className="card stack"><h2>Repeat {incomingRoutine.name}</h2>
      <p className="muted small">Start a new workout today with the exercises you logged last time.</p>
      <div className="btn-row">
        <button type="button" className="btn-primary" onClick={() => loadRoutine(incomingRoutine, null, dateKey())}>Use this workout</button>
        <button type="button" className="btn-ghost" onClick={() => setIncomingRoutine(null)}>Cancel</button>
      </div>
    </section>}
    <section className="routine-library" aria-label="Workout routines">
      {routines.length > 0 && <section className="card stack saved-routines"><h2>Saved routines</h2>{routines.map(row => <div className="routine-choice" key={row.id}>
        <div><strong>{row.payload.name}</strong><p className="muted small">{row.payload.exercises.length} exercises</p></div>
        <div className="btn-row">
          <button type="button" className="btn-ghost sm" onClick={() => loadRoutine(row.payload, row)}>Load</button>
          <button type="button" className="btn-ghost sm" disabled={busy} aria-label={'Duplicate ' + row.payload.name} onClick={async () => {
            const copy = await persist('routine', { ...row.payload, name: row.payload.name.slice(0, 93) + ' (copy)' })
            if (copy) {
              setRoutines(items => [...items, copy])
              setNotice('Saved ' + copy.payload.name + '.')
            }
          }}>Duplicate</button>
        </div>
      </div>)}</section>}
      <details className="card routine-templates"><summary>Beginner templates</summary>
        {beginnerRoutines.map(routine => <div className="routine-choice" key={routine.name}>
          <div><strong>{routine.name}</strong><p className="muted small">{routine.equipment} · {routine.exercises.length} exercises</p></div>
          <button type="button" className="btn-ghost sm" onClick={() => loadRoutine(routine)}>Use template</button>
        </div>)}
      </details>
      <Link className="amber-link" to="/history">Start from a past workout →</Link>
    </section>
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
      {draft.exercises.map((ex,i)=><div key={ex.slug} data-routine-index={i} className={'routine-row' + (dragging === i ? ' dragging' : '')}>
        <div className="routine-row-title">
          <span className="routine-grip" aria-hidden="true" onPointerDown={e => {
            if (e.button !== 0) return
            drag.current = i
            setDragging(i)
            e.currentTarget.setPointerCapture(e.pointerId)
          }} onPointerUp={e => {
            const from = drag.current
            drag.current = null
            setDragging(null)
            const target = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-routine-index]')
            if (from !== null && target) move(from, Number(target.dataset.routineIndex) - from)
          }} onPointerCancel={() => { drag.current = null; setDragging(null) }}>⠿</span>
          <strong>{i+1}. {ex.name}</strong>
        </div>
        {previous.has(ex.slug + ':' + ex.mode) && <p className="muted small">Last session · {setText(previous.get(ex.slug + ':' + ex.mode).set)}</p>}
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

function SetLogger({ exercise, session, data, saved, lastSession, onLog, onPending, timerKey }) {
  const holdKey = 'gf-exercise-timer-' + timerKey
  const [start, setStart] = useState(() => {
    try { return Number(sessionStorage.getItem(holdKey)) || null } catch { return null }
  })
  const [now,setNow]=useState(Date.now)
  const [seconds,setSeconds]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const timed=['time','distance'].includes(exercise.mode)
  const last = [...saved].sort((a, b) => b.payload.loggedAt - a.payload.loggedAt)[0]?.payload ?? lastSession
  useEffect(()=>{
    if(start===null) return
    const timer=setInterval(()=>setNow(Date.now()),250)
    return ()=>clearInterval(timer)
  },[start])
  async function save(values) {
    if (busy || start !== null) return
    const payload = { sessionId: session.sessionId, sessionName: session.name, exercise, loggedAt: Date.now() }
    for (const field of ['reps', 'weightKg', 'distanceKm', 'seconds']) {
      if (values[field] != null) payload[field] = Number(values[field])
    }
    setBusy(true);setError('');onPending(1)
    try { const row=await data.saveCustom({...makeRow('set',payload),date:session.date || dateKey()});onLog(row) }
    catch(err){setError(err.message)}
    finally{setBusy(false);onPending(-1)}
  }
  function toggleTimer() {
    if (start === null) {
      const time = Date.now()
      setNow(time)
      setStart(time)
      try { sessionStorage.setItem(holdKey, String(time)) } catch {}
    } else {
      setSeconds(String(Math.min(86400, Math.max(1, Math.round((Date.now() - start) / 1000)))))
      setStart(null)
      try { sessionStorage.removeItem(holdKey) } catch {}
    }
  }
  return <section className={'card spaced custom-gym-lift' + (timed ? ' custom-timed-lift' : '')} id={'custom-lift-' + exercise.slug} tabIndex={-1}>
    <h3>{exercise.name}</h3><p className="muted small custom-tracking">{exercise.mode === 'time' ? 'Timed hold' : trackingLabels[exercise.mode]}</p>
    {lastSession && <p className="muted small">Last session · {setText(lastSession)}</p>}
    <form className="stack" onSubmit={e => {
      e.preventDefault()
      save(Object.fromEntries(new FormData(e.currentTarget)))
    }}>
      {!timed && <label>Reps<input name="reps" type="number" min="1" max="10000" required/></label>}
      {exercise.mode==='weight' && <label>Weight (kg)<input name="weightKg" type="number" min="0" max="2000" step="any" required/></label>}
      {timed && <><label>{exercise.mode === 'time' ? 'Hold time' : 'Time'} (seconds)<input name="seconds" type="number" min="1" max="86400" required disabled={start!==null} value={seconds} onChange={e=>setSeconds(e.target.value)}/></label>
        <button type="button" className="btn-ghost" onClick={toggleTimer}>{start===null?'Start timer':'Stop timer · '+Math.floor((now-start)/1000)+' s'}</button></>}
      {exercise.mode==='distance' && <label>Distance (km)<input name="distanceKm" type="number" step="any" min="0.000001" max="1000" required/></label>}
      <button className="btn-primary" disabled={busy || start!==null}>{exercise.mode === 'time' ? 'Log hold' : 'Log set'}</button>
    </form>
    {last && <button type="button" className="btn-ghost" disabled={busy || start !== null}
      onClick={() => save(last)}>Repeat last set · {setText(last)}</button>}
    <ul aria-live="polite">{[...saved].sort((a,b)=>a.payload.loggedAt-b.payload.loggedAt).map((row,i)=><li key={row.id}>Set {i+1} · {setText(row.payload)}</li>)}</ul>
    {error && <p role="alert">{error}</p>}</section>
}
