import { useState } from 'react'
import { IMG_BASE } from '../lib/library.js'

export default function ExerciseFrames({ images, name }) {
  const [compare, setCompare] = useState(false)
  const [split, setSplit] = useState(50)
  const pair = images.slice(0, 2)
  return <div className="exercise-frames">
    <div className={compare ? 'frame-overlay' : 'ex-imgs'} style={{ '--split': split + '%' }}>
      {pair.map((path, i) => <img key={path} src={IMG_BASE + path} alt={name + ', position ' + (i + 1)} loading="lazy"/>)}
    </div>
    {pair.length === 2 && <>
      <button className="btn-ghost sm" aria-pressed={compare} onClick={() => setCompare(!compare)}>Compare positions</button>
      {compare && <label className="frame-slider">Position 1
        <input aria-label="Amount of position 1 shown" type="range" value={split}
          aria-valuetext={split + '% position 1'} onChange={e => setSplit(Number(e.target.value))}/>Position 2
      </label>}
    </>}
  </div>
}
