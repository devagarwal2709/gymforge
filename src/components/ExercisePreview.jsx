import { useState } from 'react'

export default function ExercisePreview({ diagram }) {
  const [failedDiagram, setFailedDiagram] = useState(null)
  const hasPreview = diagram && failedDiagram !== diagram

  return <div className="exercise-preview">
    {hasPreview ? <img src={`/exercise-demos/${diagram}.svg#stage-2`} alt=""
      loading="lazy" decoding="async" width="320" height="210" onError={() => setFailedDiagram(diagram)} />
      : <span>Illustration unavailable</span>}
  </div>
}
