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

export default function ExercisePreview({ slug, compact = false }) {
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
      : <span>{compact ? 'Exercise guide' : 'Illustration unavailable'}</span>}
  </div>
}
