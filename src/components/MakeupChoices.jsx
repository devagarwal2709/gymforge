import { useState } from 'react'
import { makeupPolicy } from '../lib/makeupPolicy.js'
import { decisionKey } from '../lib/makeup.js'
const labels={move:'Move to a rest day',spread:'Spread the sets',easy:'Take an easy return session',skip:'Skip this workout'}

export default function MakeupChoices({review,busy,act}){
  const [reason,setReason]=useState('other')
  const offer=review.offer
  return <>
    {offer && <section className={offer.options.length === 1 ? 'makeup-offer single-option' : 'makeup-offer'}><h3>Missed {offer.name} · {offer.source}</h3>
      <p>{offer.options.length===1?'There’s no suitable make-up session this week. You can skip this workout.':'Choose what fits the rest of your week.'}</p>
      {offer.note && <p>{offer.note}</p>}
      {offer.options.map(option=><div className="makeup-option" key={option.kind}><strong>{labels[option.kind]}</strong>
        {option.kind==='move' && <small>Use a time that leaves {makeupPolicy.recoveryHours} hours between workouts using the same muscles.</small>}
        {option.changes.map(c=><p key={c.date}>{c.date} · {c.details.join(' · ')}</p>)}
        {option.kind==='skip' && <label>Reason<select value={reason} onChange={e=>setReason(e.target.value)}>
          <option value="other">Prefer to skip</option><option value="sick">Sick</option><option value="injured">Injured</option><option value="travelling">Travelling</option></select></label>}
        <button className="btn-ghost" disabled={busy} onClick={()=>act('apply',offer.source,{choice:decisionKey(option),reason})}>{option.kind === 'skip' ? 'Confirm skip' : `Apply · ${labels[option.kind]}`}</button>
      </div>)}
    </section>}
    {review.active.map(d=><div className="makeup-option" key={d.source}><strong>{d.source} · {labels[d.kind]}</strong>
      {d.changes.map(c=><p key={c.date}>{c.date} · {c.details.join(' · ')}</p>)}
      <button className="btn-ghost" disabled={busy || d.started} onClick={()=>act('undo',d.source)}>{d.started?'Workout already started':'Undo change'}</button></div>)}
  </>
}
