import { useState } from 'react'
import { displayDate } from '../lib/displayDate.js'
import { dayNumber, measures } from '../lib/bodyProgress.js'

export const asShown=(value,key,pounds)=>key==='weightKg' && pounds && value!=null ? Number((value*2.20462262185).toFixed(2)) : value
export const unitFor=(key,pounds)=>key==='weightKg' && pounds ? 'lb' : measures[key].unit

export default function MeasurementTrend({ rows, edit, pounds, weightOnly = false }) {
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
    {!weightOnly && <label>Measurement<select value={metric} onChange={e => setMetric(e.target.value)}>
      {Object.entries(measures).map(([key, m]) => <option key={key} value={key}>{m.label}</option>)}</select></label>}
    {start ? <><p>{displayDate(start.date)} · {start[metric]} {unit}{start !== end && <> → {displayDate(end.date)} · {end[metric]} {unit}</>}</p>
      <svg viewBox="0 0 320 85" role="img" aria-label={label + ' trend in ' + unit}>
        <polyline points={coords.map(p => p.x + ',' + p.y).join(' ')} fill="none" stroke="var(--amber)" strokeWidth="2" />
        {coords.map((p, i) => <circle key={points[i].date} cx={p.x} cy={p.y} r="2.5" fill="var(--amber)"><title>{displayDate(points[i].date)} · {values[i]} {unit}</title></circle>)}
      </svg><ul className="measurement-list">{points.slice().reverse().map(p => <li key={p.date}>
        <span>{displayDate(p.date)} · {p[metric]} {unit}</span>{edit && <button className="btn-ghost sm" onClick={() => edit(p.date)}>Edit entry</button>}</li>)}</ul></> :
      <p>No {label.toLowerCase()} entries yet.</p>}
  </section>
}

