import { useState } from 'react'
import { IMG_BASE } from '../lib/library.js'

export default function ExerciseFrames({ images, name }) {
  const [compare, setCompare] = useState(false)
  const [split, setSplit] = useState(50)
  const [failed, setFailed] = useState([])
  const pair = images.slice(0, 2).map((path, index) => ({ path, position: index + 1 }))
    .filter(frame => !failed.includes(frame.path))
  const comparing = compare && pair.length === 2
  if (!pair.length) return <p className="muted" role="status">The demonstration images couldn’t load.</p>
  return <div className="exercise-frames">
    <div className={comparing ? 'frame-overlay' : 'ex-imgs'} style={{ '--split': split + '%' }}>
      {pair.map(({ path, position }) => <img key={path} src={IMG_BASE + path}
        alt={name + ', position ' + position} decoding="async" onError={() => setFailed(current => [...current, path])} />)}
    </div>
    {pair.length === 2 && <>
      <button type="button" className="btn-ghost sm" aria-pressed={comparing} onClick={() => setCompare(!compare)}>Compare positions</button>
      {comparing && <label className="frame-slider">Position 1
        <input aria-label="Amount of position 1 shown" type="range" value={split}
          aria-valuetext={split + '% position 1'} onChange={e => setSplit(Number(e.target.value))}/>Position 2
      </label>}
    </>}
  </div>
}
