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
  const status = !left ? 'Rest complete' : timer.pausedSeconds ? 'Rest paused' : 'Rest timer'
  return <section aria-label="Rest timer" className="timer-bar visible" data-complete={left === 0 || undefined}>

    <div className="nav-inner">
      <div className="rest-clock">
        <svg aria-hidden="true" viewBox="0 0 48 48"><circle cx="24" cy="24" r="20" />
          <circle className="remaining" cx="24" cy="24" r="20" pathLength="100"
            strokeDasharray={`${Math.min(100, 100 * left / timer.duration)} 100`} /></svg>
        <div><div className="mono-label tight" role="status">{status}</div>
        <div role="timer" className={'timer-value' + (left <= 10 && left > 0 ? ' urgent' : '')}>
          {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
        </div>
      </div>
      </div>
      <div className="timer-next muted small">Up next<strong>{timer.next}</strong></div>
      <div className="rest-actions">
        <button className="btn-ghost sm" type="button" disabled={!left} onClick={rest.togglePause}>{timer.pausedSeconds ? 'Resume' : 'Pause'}</button>
        <button className="btn-ghost sm" type="button" aria-label="−15s (remove 15 seconds)" disabled={left <= 15} onClick={() => rest.extend(-15)}>−15s</button>
        <button className="btn-ghost sm" type="button" aria-label="+15s (add 15 seconds)" disabled={!left} onClick={() => rest.extend(15)}>+15s</button>
        <button className="btn-ghost sm" type="button" aria-label="+30s (add 30 seconds)" disabled={!left} onClick={() => rest.extend(30)}>+30s</button>
        <button className="btn-ghost sm" type="button" onClick={rest.stop}>{left ? 'Skip rest' : 'Dismiss'}</button>
      </div>
    </div>
  </section>
}

const formatNumber = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 })

export function workoutVolume(sets) {
  return sets.reduce((sum, { reps, weightKg }) => reps > 0 && weightKg > 0 ? sum + reps * weightKg : sum, 0)
}

export function WorkoutRecap({ id, name, completed, total, exercises, partial, records = [], next, duration, volume, notes, standalone = false, children }) {
  const Heading = standalone ? 'h1' : 'h2'
  return <section id={id} tabIndex={id ? -1 : undefined} className="card workout-recap" aria-label="Workout recap">
    <p className="eyebrow">Workout recap</p>
    <Heading>{name}</Heading>
    <dl className="recap-metrics">
      <div><dt>Sets logged</dt><dd>{completed}{total != null && ' / ' + total}</dd></div>
      <div><dt>Exercises</dt><dd>{exercises}</dd></div>
      {duration > 0 && <div><dt>Elapsed time</dt><dd>{duration < 60 ? '<1' : Math.floor(duration / 60)} min</dd></div>}
      {volume > 0 && <div><dt>Logged volume</dt><dd>{formatNumber.format(volume)} kg</dd></div>}
    </dl>
    {partial && <p className="muted">Finished early. Your logged sets are saved.</p>}
    {!!records.length && <p><strong>Personal best:</strong> {records[0]}{records.length > 1 && ' and ' + (records.length - 1) + ' more'}</p>}
    {next && <p className="muted"><strong>Next session:</strong> {next}</p>}
    {notes && <p className="muted"><strong>Notes:</strong> {notes}</p>}
    {children}
    {completed > 0 && <ShareRecap name={name} completed={completed} exercises={exercises} records={records} />}
  </section>
}

export function RecapHistoryLink({ date, id }) {
  const params = new URLSearchParams({ date, ...(id ? { session: id } : {}) })
  return <Link className="btn-primary" to={'/history?' + params}>View in History</Link>
}

export function ExerciseNavigation({ index, exercises, jump }) {
  return <div className="logger-nav" role="group" aria-label="Move between exercises">
    <button type="button" className="btn-ghost sm" disabled={index === 0} onClick={() => jump(exercises[index - 1])}>← Previous exercise</button>
    <button type="button" className="btn-ghost sm" disabled={index + 1 === exercises.length} onClick={() => jump(exercises[index + 1])}>Next exercise →</button>
  </div>
}
