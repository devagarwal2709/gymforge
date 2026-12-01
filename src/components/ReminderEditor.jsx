import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { DAYS } from '../data.js'

const clock = minute => String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0')

export default function ReminderEditor({review,act,busy}){
  const [params]=useSearchParams()
  const [time,setTime]=useState(clock(review.settings.minute))
  const [zone,setZone]=useState(review.settings.zone)
  const [days,setDays]=useState(review.settings.weekdays)
  const zones=[...new Set([review.settings.zone,Intl.DateTimeFormat().resolvedOptions().timeZone,'UTC',...(Intl.supportedValuesOf?.('timeZone') ?? [])])]
  return <details className="reminder-editor" open={params.has('reminders') || undefined}>
    <summary><span>Training reminders <span className="reminder-status" data-enabled={review.enabled}>{review.enabled ? 'On' : 'Off'}</span></span></summary>
    <p>Shown inside LiftStreak while it’s open. Pick the days and local time you want.</p>
    <form onSubmit={e=>{
      e.preventDefault()
      const [h,m]=time.split(':').map(Number)
      if(days.length && time)act('enable',undefined,{settings:{minute:h*60+m,zone,weekdays:[...days].sort()}})
    }}><div className="checkin-fields"><label>Reminder time<input type="time" required value={time} onChange={e=>setTime(e.target.value)}/></label>
    <label>Time zone<select value={zone} onChange={e=>setZone(e.target.value)}>{zones.map(z=><option key={z}>{z}</option>)}</select></label></div>
    <fieldset><legend>Reminder days</legend><div className="weekday-buttons">{DAYS.map((d,i)=><button type="button" className="btn-ghost" key={d} aria-pressed={days.includes(i)} onClick={()=>setDays(current=>current.includes(i)?current.filter(n=>n!==i):[...current,i])}>{d}</button>)}</div></fieldset>
    <div className="btn-row"><button className="btn-primary" disabled={busy || !days.length || !time}>{review.enabled?'Save reminder':'Turn reminders on'}</button>
    {review.enabled && <button className="btn-ghost" type="button" disabled={busy} onClick={()=>act('disable')}>Turn off</button>}</div></form>
  </details>
}
