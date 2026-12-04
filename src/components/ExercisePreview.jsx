import { useEffect, useState } from 'react'

import { exerciseAnatomy, regions } from '../data/exerciseAnatomy.js'
import { librarySlug } from '../data/workoutExercises.js'

// Equipment symbols identify the category when no exact movement artwork is available.
const symbols = {
  barbell: 'M2 12h20M4 7v10M7 5v14M17 5v14M20 7v10',
  dumbbell: 'm7 17 10-10M3 14l7 7M1 17l6 6M14 3l7 7M17 1l6 6',
  kettlebells: 'M8 10C3 0 21 0 16 10M12 9a6 6 0 1 0 0.01 0',
  cable: 'M4 21V3h14v3M14 6h7l-3.5 5zM4 19h7',
  machine: 'M3 21h18M6 20V4h12v8M11 17h6v4M10 13l1 4',
  'body only': 'M2 18h20v3H2zM4 14h9M6 10h5',
}
const book = 'M3 5c3-1 6-1 9 1 3-2 6-2 9-1v14c-3-1-6-1-9 1-3-2-6-2-9-1zM12 6v14'

let guideRequest
function loadGuides() {
  if (!guideRequest) {
    guideRequest = fetch('/exercise-demos/guides.json').then(response => {
      if (!response.ok) throw new Error('Guide list unavailable')
      return response.json()
    }).catch(() => {
      guideRequest = null
      return {}
    })
  }
  return guideRequest
}

// Only use a catalogue label when the atlas has a matching region. A broad
// "shoulders" or "abdominals" tag cannot identify an individual muscle.
const catalogueRegions = {
  chest: 'chest', biceps: 'biceps', triceps: 'triceps', quadriceps: 'quads',
  glutes: 'glutes', hamstrings: 'hamstrings', traps: 'traps', lats: 'lats',
}

export default function ExercisePreview({ slug, compact = false, equipment, primary = [] }) {
  const [guides, setGuides] = useState(null)
  useEffect(() => {
    let active = true
    loadGuides().then(result => { if (active) setGuides(result) })
    return () => { active = false }
  }, [slug])
  const diagram = guides?.[librarySlug(slug)]?.diagram
  const [failedDiagram, setFailedDiagram] = useState(null)
  const targets = exerciseAnatomy[librarySlug(slug)]?.[0] ??
    primary.filter(label => Object.hasOwn(catalogueRegions, label)).map(label => catalogueRegions[label])
  const side = targets.length && regions[targets[0]][1]
  const visibleTargets = targets.filter(id => regions[id][1] === side)
  const hasPreview = diagram && failedDiagram !== diagram

  return <div className="exercise-preview">
    {hasPreview ? <img src={`/exercise-demos/${diagram}.svg#stage-2`} alt=""
      loading="lazy" decoding="async" width="320" height="210" onError={() => setFailedDiagram(diagram)} />
      : visibleTargets.length > 0 ? <div className="target-preview">
        <svg aria-hidden="true" viewBox={side === 'front' ? '0 0 724 1448' : '724 0 724 1448'}>
          <use href={'/muscle-map.svg#body-' + side} />
          {visibleTargets.map(id => <use key={id} href={'/muscle-map.svg#' + id} fill="#ff8675" />)}
        </svg><span>{visibleTargets.map(id => regions[id][0]).join(' · ')}</span></div>
      : <div className="basic-preview"><svg aria-hidden="true" width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3"><path d={symbols[equipment] || book}/></svg><span>{compact ? 'Exercise guide' : 'Basic guide'}</span>{equipment && <small>{equipment}</small>}</div>}
  </div>
}
