import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import Layout from '../components/Layout.jsx'
import ViewStatus from '../components/ViewStatus.jsx'
import ExerciseFrames from '../components/ExerciseFrames.jsx'
import Video from '../components/Video.jsx'
import { EXERCISES, WORKOUT } from '../data.js'
import { fetchExercise, titleCase } from '../lib/library.js'
import { librarySlug } from '../data/workoutExercises.js'
import { useAccountData } from '../lib/accountData.jsx'
import { trackingLabels, trackingMode } from '../lib/exerciseTracking.js'
import { plannedExercises } from '../lib/workoutPlan.js'

// For the workout exercises that don't have a hand-written guide yet
const FIND = { bench: 'bench press', row: 'bent over row', ohp: 'shoulder press', rdl: 'romanian deadlift' }
const LEVEL_TAG = { beginner: 'amber', intermediate: 'blue', expert: 'muted' }

export default function Exercise() {
  const { slug } = useParams()
  const { state } = useLocation()
  const { ready, favourites, saveFavourite } = useAccountData()
  const curated = EXERCISES[slug]
  const meta = WORKOUT.find(e => e.id === slug)
  const isCurated = !!(curated && meta)
  const [ex, setEx] = useState(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [retry, setRetry] = useState(0)

  // Library exercises come from the API. The hand-written guides need no request.
  useEffect(() => {
    if (isCurated) return
    let cancelled = false
    setEx(null)
    setError('')
    fetchExercise(slug)
      .then(d => { if (!cancelled) setEx(d) })
      .catch(e => { if (!cancelled) setError(e.status === 404 ? 'notfound' : e.message) })
    return () => { cancelled = true }
  }, [slug, isCurated, retry])

  const isFav = favourites?.includes(librarySlug(slug)) ?? false
  const toggleFav = async () => {
    setSaveError('')
    setSaving(true)
    try {
      await saveFavourite(slug, !isFav)
    } catch (err) {
      setSaveError(err.message)
    } finally {
      setSaving(false)
    }
  }

  // Build one "view" object, from either the hand-written guide or the API
  let view = null
  const actualSlug = librarySlug(slug)
  if (isCurated) {
    const catalogued = plannedExercises.get(actualSlug)
    view = { curated: true, name: meta.name, eyebrow: curated.eyebrow, tags: curated.tags, primary: curated.primary, secondary: curated.secondary,
      equipment: catalogued?.equipment, mode: catalogued ? trackingMode({ ...catalogued, slug: actualSlug }) : slug === 'warmup' ? 'time' : 'weight' }
  } else if (ex) {
    view = {
      name: ex.name,
      eyebrow: [titleCase(ex.category), titleCase(ex.mechanic)].filter(Boolean).join(' · '),
      tags: [[LEVEL_TAG[ex.level] || 'muted', ex.level], ['green', titleCase(ex.equipment)], ...(ex.force ? [['muted', ex.force]] : [])],
      primary: ex.primary.map(titleCase),
      secondary: ex.secondary.map(titleCase),
      plain: ex.instructions,
      images: ex.images,
      similar: ex.similar,
      alternatives: ex.alternatives,
      equipment: ex.equipment,
      mode: ex.mode ?? trackingMode({ ...ex, slug: actualSlug }),
    }
  }
  useEffect(() => {
    if (view?.name || error === 'notfound') {
      document.title = (view?.name || 'Exercise not found') + ' | LiftStreak'
      document.querySelector('meta[name="description"]').content = view?.name
        ? 'Learn how to perform ' + view.name + ' and see which muscles it works.' : 'Browse the exercise library to find another movement.'
    }
  }, [view?.name, error])
  const fromWorkout = isCurated || state?.fromWorkout
  const library = '/exercises' + (typeof state?.librarySearch === 'string' && state.librarySearch.startsWith('?') ? state.librarySearch : '')
  const back = fromWorkout ? ['/workout', 'Back to workout'] : [library, 'Library']

  if (!view) {
    return (
      <Layout back={back[0]} backLabel={back[1]}>
        <div className="page-header">
          <h1>{error === 'notfound' ? 'Exercise not found' : 'Exercise guide'}</h1>
        </div>
        {error === 'notfound' ? <ViewStatus title="This exercise isn’t in the library">
          <Link to={library} className="amber-link">Browse the library →</Link>
        </ViewStatus> : error ? <ViewStatus kind="error" title="Couldn’t load this guide" retry={() => { setError(''); setRetry(n => n + 1) }}>{error}</ViewStatus> :
          <ViewStatus kind="loading" title="Loading exercise guide…" />}
      </Layout>
    )
  }

  return (
    <Layout back={back[0]} backLabel={back[1]}>
      <div className="page-header">
        <div className="between top">
          <div><div className="eyebrow muted-eyebrow">{view.eyebrow}</div><h1>{view.name}</h1></div>
          <button className={'fav-btn' + (isFav ? ' on' : '')} disabled={!ready || saving} aria-pressed={isFav} onClick={toggleFav}>
            {isFav ? '★ Saved' : '☆ Save'}
          </button>
        </div>
        {saveError && <p className="error" role="alert">{saveError}</p>}
        <div className="tag-row">{view.tags.map(([c, t]) => <span key={t} className={'tag ' + c}>{t}</span>)}</div>
        <div className="exercise-log-choice">
          <p className="muted small">{view.equipment && titleCase(view.equipment) + ' · '}{trackingLabels[view.mode]}</p>
          <Link className="btn-primary" to="/workout?mode=custom" state={{
            addExercise: { slug: actualSlug, name: view.name, mode: view.mode, primary: ex?.primary ?? plannedExercises.get(actualSlug)?.primary },
          }}>Add to workout</Link>
        </div>
      </div>

      {view.images?.length > 0 && (
        <ExerciseFrames key={slug} images={view.images} name={view.name} />
      )}

      <Video slug={slug} />

      <div className="mono-label">Muscles worked</div>
      <div className="grid-2 tight-top">
        {[['Primary', view.primary, 'amber'], ['Secondary', view.secondary, 'grey']].map(([t, list, c]) => (
          <div className="card" key={t}>
            <div className="mono-label tight">{t}</div>
            {list.length ? list.map(m => <div className="muscle" key={m}><span className={'dot ' + c} />{m}</div>) : <p className="muted small">None listed</p>}
          </div>
        ))}
      </div>

      <hr className="divider" />

      {view.plain && (
        <>
          <h3 className="section-heading">How to do it</h3>
          <div className="stack">
            {view.plain.map((t, i) => (
              <div className="card step-item" key={i}><span className="step-n">{i + 1}</span><p className="muted">{t}</p></div>
            ))}
          </div>
          {(view.alternatives?.length > 0 || view.similar?.length > 0) && (
            <>
              <h3 className="section-heading">{view.alternatives?.length ? 'Exercise alternatives' : 'Similar exercises'}</h3>
              <div className="stack">
                {(view.alternatives?.length ? view.alternatives : view.similar).map(s => (
                  <Link key={s.slug} to={`/exercises/${encodeURIComponent(s.slug)}`} state={state} className="card row-link">
                    <div className="grow"><div className="row-name">{s.name}</div>{s.reason && <p className="muted small">{s.reason}</p>}</div><span className="muted">→</span>
                  </Link>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {view.curated && curated.steps && (
        <>
          <h3 className="section-heading">How to do it</h3>
          <div className="stack">
            {curated.steps.map(([b, t], i) => (
              <div className="card step-item" key={b}><span className="step-n">{i + 1}</span><p className="muted"><strong>{b}</strong>{t}</p></div>
            ))}
          </div>
          <div className="cues">
            <div className="mono-label tight amber-text">Coaching cues — say these in your head</div>
            {curated.cues.map(c => <div key={c}>→ {c}</div>)}
          </div>
          <h3 className="section-heading">Common mistakes</h3>
          <div className="stack">
            {curated.mistakes.map(m => (
              <div className="card mistake" key={m.title}>
                <div className="mistake-icon">!</div>
                <div><div className="row-name">{m.title}</div><p className="muted small">{m.desc}</p><p className="fix">✓ Fix: {m.fix}</p></div>
              </div>
            ))}
          </div>
          <h3 className="section-heading">Can't do this? Try instead</h3>
          <div className="card"><div className="row-name">{curated.alt.name}</div><p className="muted small">{curated.alt.reason}</p></div>
        </>
      )}

      {view.curated && !curated.steps && (
        <div className="card">
          <p className="muted">Step-by-step instructions for this lift are in the exercise library.</p>
          <Link to={`/exercises?q=${encodeURIComponent(FIND[slug] || meta.name)}`} className="amber-link">Find it in the library →</Link>
        </div>
      )}

      <div className="btn-row spaced">
        <Link to={back[0]} className="btn-primary">{fromWorkout ? 'Back to workout' : 'Back to library'} →</Link>
        <Link to="/plan" className="btn-ghost">My plan</Link>
      </div>
    </Layout>
  )
}
