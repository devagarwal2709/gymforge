import { useState } from 'react'
import { displayDate } from '../lib/displayDate.js'
import { dayNumber, measures } from '../lib/bodyProgress.js'
import ViewStatus from './ViewStatus.jsx'

export const asShown=(value,key,pounds)=>key==='weightKg' && pounds && value!=null ? Number((value*2.20462262185).toFixed(2)) : value
export const unitFor=(key,pounds)=>key==='weightKg' && pounds ? 'lb' : measures[key].unit

export default function MeasurementTrend({ rows, edit, pounds, weightOnly = false }) {
  const [metric, setMetric] = useState('weightKg')
  const { label } = measures[metric]
  const unit=unitFor(metric,pounds)
  const points = rows.filter(r => r[metric] != null).sort((a, b) => a.date.localeCompare(b.date))
    .map(r=>({...r,[metric]:asShown(r[metric],metric,pounds)}))
  const start = points[0], end = points.at(-1)
  const values = points.map(p => p[metric])
  const low = Math.min(...values), high = Math.max(...values)
  const firstDay = start ? dayNumber(start.date) : 0
  const timespan = end ? dayNumber(end.date) - firstDay : 0
  const coords = points.map(p => ({
    x: timespan ? 70 + 332 * (dayNumber(p.date) - firstDay) / timespan : 236,
    y: high === low ? 68 : 122 - 108 * (p[metric] - low) / (high - low),
  }))
  return <section className="card meal-fields measurement-trend"><h2>{metric==='weightKg'?'Weight by date':'Measurement trends'}</h2>
    {!weightOnly && <label>Measurement<select value={metric} onChange={e => setMetric(e.target.value)}>
      {Object.entries(measures).map(([key, m]) => <option key={key} value={key}>{m.label}</option>)}</select></label>}
    {start ? <>
      <p>{displayDate(start.date)} · {start[metric]} {unit}{start !== end && <> → {displayDate(end.date)} · {end[metric]} {unit}</>}</p>
      <svg className="measurement-chart" viewBox="0 0 420 151" role="img" aria-label={label + ' trend in ' + unit + '. Exact values are in the table below.'}>
        {(low === high ? [[68, low]] : [[14, high], [68, null], [122, low]]).map(([y, value]) =>
          <g key={y}><line x1="70" y1={y} x2="402" y2={y} />
            {value !== null && <text x="62" y={y + 4} textAnchor="end">{value} {unit}</text>}</g>)}
        <text x={timespan ? 70 : 236} y="143" textAnchor={timespan ? 'start' : 'middle'}>{displayDate(start.date, 'short')}</text>
        {timespan > 0 && <text x="402" y="143" textAnchor="end">{displayDate(end.date, 'short')}</text>}
        <polyline points={coords.map(p => p.x + ',' + p.y).join(' ')} fill="none" stroke="var(--amber)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        {coords.map((p, i) => <circle key={points[i].date} cx={p.x} cy={p.y} r="4" fill="var(--amber)"><title>{displayDate(points[i].date)} · {values[i]} {unit}</title></circle>)}
      </svg>
      <details className="progress-data" open={edit ? true : undefined}>
        <summary>{edit ? 'Measurement entries' : 'Weight entries by date'}</summary>
        <table className="progress-table">
          <caption className="count-accessible">{label} measurements by date</caption>
          <thead><tr><th scope="col">Date</th><th scope="col">{label} ({unit})</th>{edit && <th scope="col">Action</th>}</tr></thead>
          <tbody>{points.slice().reverse().map(p => <tr key={p.date}>
            <th scope="row">{displayDate(p.date)}</th><td>{p[metric]}</td>
            {edit && <td><button className="btn-ghost sm" onClick={() => edit(p.date)} aria-label={'Edit entry for ' + displayDate(p.date)}>Edit</button></td>}
          </tr>)}</tbody>
        </table>
      </details>
    </> : <ViewStatus title={'No ' + label.toLowerCase() + ' entries yet'}>{edit ? 'Save a daily entry to see it here.' : 'Log a body measurement to start tracking a trend.'}</ViewStatus>}
  </section>
}

