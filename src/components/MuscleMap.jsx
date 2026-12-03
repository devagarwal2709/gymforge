import { useState } from 'react'
import { Link } from 'react-router-dom'
import { regions } from '../data/exerciseAnatomy.js'

export default function MuscleMap({ mapping }) {
  const [primary, assisting] = mapping
  const [side, setSide] = useState(regions[primary[0]][1])
  const [selected, setSelected] = useState('')
  const [showAssisting, setShowAssisting] = useState(true)
  const targets = showAssisting ? [...primary, ...assisting] : primary

  function select(id) {
    setSelected(id)
    setSide(regions[id][1])
  }

  const active = targets.includes(selected) ? regions[selected] : null
  return <section className="card stack muscle-map" aria-labelledby="muscle-map-title">
    <h2 id="muscle-map-title">Muscles worked</h2>
    <div className="btn-row" role="group" aria-label="Body view">
      {['front', 'back'].map(view => <button key={view} type="button" className="btn-ghost sm"
        aria-pressed={side === view} onClick={() => setSide(view)}>{view === 'front' ? 'Front' : 'Back'}</button>)}
    </div>
    <div className="muscle-map-content">
      <svg aria-hidden="true" viewBox="0 0 180 400">
        <use href="/muscle-map.svg#body" />
        {Object.entries(regions).filter(([, region]) => region[1] === side).map(([id]) => <use key={id}
          href={'/muscle-map.svg#' + id} data-role={primary.includes(id) ? 'primary' : targets.includes(id) ? 'assisting' : undefined}
          data-selected={active && id === selected ? true : undefined} onClick={targets.includes(id) ? () => select(id) : undefined} />)}
      </svg>
      <div className="stack">
        <label className="meal-check"><input type="checkbox" checked={showAssisting}
          onChange={event => setShowAssisting(event.target.checked)} /> Show assisting muscles</label>
        <div className="muscle-choices">
          {targets.map(id => <button type="button" className="btn-ghost sm" key={id} aria-pressed={selected === id}
            onClick={() => select(id)}>{regions[id][0]} <small>{primary.includes(id) ? 'Primary' : 'Assisting'}</small></button>)}
        </div>
        {active && <Link className="amber-link" to={'/exercises?' + new URLSearchParams({ muscle: active[2] })}>
          Browse {active[2]} exercises
        </Link>}
        <p className="muted small">The diagram highlights selected muscle groups. Their role can vary with technique.</p>
      </div>
    </div>
  </section>
}
