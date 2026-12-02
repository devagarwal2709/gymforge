import { useState } from 'react'
import { Link } from 'react-router-dom'
import Modal from './Modal.jsx'
import ShareRecap from './ShareRecap.jsx'

const platesKg = [25, 20, 15, 10, 5, 2.5, 1.25, 0.5, 0.25]

export function PlateCalculator({ open, close }) {
  const [total, setTotal] = useState('60')
  const [bar, setBar] = useState('20')
  const valid = total !== '' && bar !== '' && Number(bar) >= 0 && Number(total) >= Number(bar) && Number(total) <= 1000
  let units = valid ? Math.floor((Number(total) - Number(bar)) * 2 + 1e-8) : 0
  const plates = platesKg.flatMap(kg => {
    const size = kg * 4
    const count = Math.floor(units / size)
    units -= count * size
    return count ? [{ kg, count }] : []
  })
  const loaded = Number(bar) + plates.reduce((sum, plate) => sum + plate.kg * plate.count * 2, 0)
  return <Modal open={open} titleId="plates-title" onClose={close}>
    <h2 id="plates-title">Plate calculator</h2>
    <p className="muted small">Enter the total weight, including the bar. Load the same plates on both sides.</p>
    <div className="checkin-fields workout-plate-fields">
      <label>Total weight (kg)<input type="number" min="0" max="1000" step="any" value={total} onChange={e => setTotal(e.target.value)} /></label>
      <label>Bar weight (kg)<input type="number" min="0" max="1000" step="any" value={bar} onChange={e => setBar(e.target.value)} /></label>
    </div>
    <div className="card" aria-live="polite">
      {!valid ? <p>Enter a total at least as heavy as the bar and up to 1,000 kg.</p> : <>
        <strong>{Number(loaded.toFixed(3))} kg total</strong>
        <p>{plates.length ? 'Per side: ' + plates.map(({ count, kg }) => count + ' × ' + kg + ' kg').join(', ') : 'Bar only'}</p>
        {Math.abs(loaded - Number(total)) > .0001 && <p className="muted small">Closest load below your target using these plate sizes.</p>}
      </>}
    </div>
    <button className="btn-ghost spaced" type="button" onClick={close}>Close calculator</button>
  </Modal>
}

export function RestBar({ rest }) {
  const { timer, left } = rest
  if (!timer) return null
  return <section aria-label="Rest timer" className="timer-bar visible">
    <div className="timer-track" aria-hidden="true"><div style={{ width: Math.min(100, left / timer.duration * 100) + '%' }} /></div>
    <div className="nav-inner">
      <div>
        <div className="mono-label tight">Rest timer</div>
        <div role="timer" className={'timer-value' + (left <= 10 && left > 0 ? ' urgent' : '')}>
          {Math.floor(left / 60)}:<span className="timer-digit" key={left}>{String(left % 60).padStart(2, '0')}</span>
        </div>
      </div>
      <div className="timer-next muted small">Up next<strong>{timer.next}</strong></div>
      <div className="rest-actions">
        <button className="btn-ghost sm" type="button" aria-label="Remove 15 seconds" disabled={!left} onClick={() => rest.extend(-15)}>−15s</button>
        <button className="btn-ghost sm" type="button" aria-label="Add 15 seconds" disabled={!left} onClick={() => rest.extend(15)}>+15s</button>
        <button className="btn-ghost sm" type="button" onClick={rest.stop}>Skip rest</button>
      </div>
    </div>
  </section>
}

export function WorkoutRecap({ id, name, completed, total, exercises, partial, records = [], next, standalone = false, children }) {
  const Heading = standalone ? 'h1' : 'h2'
  return <section id={id} tabIndex={id ? -1 : undefined} className="card workout-recap" aria-label="Workout recap">
    <p className="eyebrow">Workout recap</p>
    <Heading>{name}</Heading>
    <p><strong>{completed}{total != null && ' / ' + total}</strong> working {completed === 1 && total == null ? 'set' : 'sets'} logged · {exercises} {exercises === 1 ? 'exercise' : 'exercises'}</p>
    {partial && <p className="muted">Finished early. Your logged sets are saved.</p>}
    {!!records.length && <p><strong>Personal best:</strong> {records[0]}{records.length > 1 && ' and ' + (records.length - 1) + ' more'}</p>}
    {next && <p className="muted"><strong>Next session:</strong> {next}</p>}
    {children}
    {completed > 0 && <ShareRecap name={name} completed={completed} exercises={exercises} records={records} />}
  </section>
}

export function RecapHistoryLink({ date, id }) {
  const params = new URLSearchParams({ date, ...(id ? { session: id } : {}) })
  return <Link className="btn-primary" to={'/history?' + params}>View in History</Link>
}
