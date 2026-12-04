import { useEffect, useState } from 'react'

import { librarySlug } from '../data/workoutExercises.js'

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

export default function ExercisePreview({ slug, compact = false, equipment }) {
  const [guides, setGuides] = useState(null)
  useEffect(() => {
    let active = true
    loadGuides().then(result => { if (active) setGuides(result) })
    return () => { active = false }
  }, [slug])
  const diagram = guides?.[librarySlug(slug)]?.diagram
  const [failedDiagram, setFailedDiagram] = useState(null)
  const hasPreview = diagram && failedDiagram !== diagram

  return <div className="exercise-preview">
    {hasPreview ? <img src={`/exercise-demos/${diagram}.svg#stage-2`} alt=""
      loading="lazy" decoding="async" width="320" height="210" onError={() => setFailedDiagram(diagram)} />
      : <div className="basic-preview"><svg aria-hidden="true" width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3"><path d="M3 5c3-1 6-1 9 1 3-2 6-2 9-1v14c-3-1-6-1-9 1-3-2-6-2-9-1zM12 6v14"/></svg><span>{compact ? 'Exercise guide' : 'Basic guide'}</span>{equipment && <small>{equipment}</small>}</div>}
  </div>
}
