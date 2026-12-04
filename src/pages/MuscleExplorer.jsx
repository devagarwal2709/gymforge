import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import Layout from '../components/Layout.jsx'
import { createAtlasRenderer } from '../lib/atlasRenderer.js'
import { fetchExercises } from '../lib/library.js'

const muscles = 'chest shoulders biceps triceps forearms lats traps abdominals glutes quadriceps hamstrings calves'.split(' ')
const label = name => name[0].toUpperCase() + name.slice(1)
const initial = { yaw:0, pitch:0, zoom:1 }
const clamp = (n,low,high) => Math.max(low,Math.min(high,n))

function Atlas({ muscle, select, onMetadata }) {
  const canvas = useRef(null)
  const renderer = useRef(null)
  const drag = useRef(null)
  const [view,setView] = useState(initial)
  const [status,setStatus] = useState('Loading 3D model…')
  const [generation,retry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const load = async name => {
      const res = await fetch('/muscle-explorer/atlas.'+name,{signal:controller.signal})
      if (!res.ok) throw new Error()
      return name==='bin' ? res.arrayBuffer() : res.json()
    }
    setStatus('Loading 3D model…')
    Promise.all([load('json'),load('bin')]).then(([meta,bytes])=>{
      if (controller.signal.aborted) return
      onMetadata(meta.descriptions)
      renderer.current=createAtlasRenderer(canvas.current,meta,new Int16Array(bytes))
      setStatus('')
    }).catch(()=>{if (!controller.signal.aborted) setStatus('3D view unavailable. Select a muscle from the list below.')})
    return ()=>{controller.abort();renderer.current?.dispose();renderer.current=null}
  },[generation,onMetadata])
  useEffect(()=>{
    if (!renderer.current || status) return
    const draw=()=>renderer.current?.draw(view,muscle)
    draw()
    const observer=new ResizeObserver(draw)
    observer.observe(canvas.current)
    return ()=>observer.disconnect()
  },[view,muscle,status])
  function turn(delta) { setView(v=>({...v,yaw:v.yaw+delta})) }
  function zoom(factor) { setView(v=>({...v,zoom:clamp(v.zoom*factor,.7,2.7)})) }
  return <div className="atlas-stage">
    <canvas ref={canvas} aria-label="Rotatable anatomical model. Use the buttons to rotate or zoom, or choose a muscle from the list."
      onWebGLContextLost={e=>{e.preventDefault();setStatus('3D view unavailable. Select a muscle from the list below.')}}
      onWebGLContextRestored={()=>retry(n=>n+1)}
      onPointerDown={e=>{if(!drag.current){e.currentTarget.setPointerCapture(e.pointerId);drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,start:view,moved:false}}}}
      onPointerMove={e=>{
        const d=drag.current
        if(!d || d.id!==e.pointerId) return
        const x=e.clientX-d.x,y=e.clientY-d.y
        if(Math.hypot(x,y)>4) d.moved=true
        if(d.moved) setView({...d.start,yaw:d.start.yaw+x*.012,pitch:clamp(d.start.pitch-y*.008,-1.2,1.2)})
      }}
      onPointerUp={e=>{
        const d=drag.current
        if(!d || d.id!==e.pointerId) return
        drag.current=null
        if(!d.moved && !status){
          const group=renderer.current?.pick(e.clientX,e.clientY,view,muscle)
          if(muscles.includes(group)) select(group)
        }
      }}
      onLostPointerCapture={e=>{if(drag.current?.id===e.pointerId) drag.current=null}} />
    {status && <div className="atlas-status" role="status">{status}{status.includes('unavailable') &&
      <button type="button" className="btn-ghost" onClick={()=>retry(n=>n+1)}>Retry 3D view</button>}</div>}
    <div className="atlas-controls" aria-label="Model controls">
      <button className="chip" onClick={()=>turn(-Math.PI/6)} aria-label="Rotate left">↶</button>
      <button className="chip" onClick={()=>turn(Math.PI/6)} aria-label="Rotate right">↷</button>
      <button className="chip" onClick={()=>zoom(.8)} aria-label="Zoom out">−</button>
      <button className="chip" onClick={()=>zoom(1.25)} aria-label="Zoom in">+</button>
      <button className="chip" onClick={()=>setView(initial)}>Reset view</button>
    </div>
  </div>
}

export default function MuscleExplorer() {
  const [params,setParams]=useSearchParams()
  const muscle=muscles.includes(params.get('muscle')) ? params.get('muscle') : 'chest'
  const [descriptions,setDescriptions]=useState({})
  const [result,setResult]=useState(null)
  const [attempt,retry]=useState(0)
  useEffect(()=>{
    let active=true
    setResult(null)
    fetchExercises({muscle,limit:5}).then(data=>{if(active)setResult({muscle,items:data.items})})
      .catch(()=>{if(active)setResult({muscle,error:true})})
    return ()=>{active=false}
  },[muscle,attempt])
  const select=value=>setParams({muscle:value},{replace:true})
  return <Layout back="/" backLabel="Today" pageClass="exercise-library-page">
    <header className="page-header"><h1>Muscle explorer</h1><p>Drag to rotate. Tap a muscle to find exercises that train it.</p></header>
    <div className="atlas-layout">
      <Atlas muscle={muscle} select={select} onMetadata={setDescriptions}/>
      <section className="card stack">
        <label>Muscle group<select className="select" value={muscle} onChange={e=>select(e.target.value)}>
          {muscles.map(key=><option key={key} value={key}>{label(key)}</option>)}
        </select></label>
        <h2>{label(muscle)}</h2><p>{descriptions[muscle]}</p>
        <h3>Exercises</h3>
        {result?.muscle!==muscle ? <p role="status">Loading exercises…</p> : result.error ?
          <button className="btn-ghost" onClick={()=>retry(n=>n+1)}>Retry exercise search</button> :
          result.items.length ? result.items.map(ex=><Link className="atlas-exercise" key={ex.slug} to={'/exercises/'+encodeURIComponent(ex.slug)}
            state={{explorerMuscle:muscle}}>{ex.name}<span aria-hidden="true"> →</span></Link>) : <p>No matching exercises.</p>}
        <Link className="amber-link" to={'/exercises?muscle='+muscle}>Browse all {muscle} exercises →</Link>
      </section>
    </div>
    <p className="muted small">Selected structures adapted from BodyParts3D, © The Database Center for Life Science. <a href="/muscle-explorer/LICENSE.txt">Model credits and license</a></p>
  </Layout>
}
