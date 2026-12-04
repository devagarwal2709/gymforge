import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import Layout from '../components/Layout.jsx'
import ViewStatus from '../components/ViewStatus.jsx'
import ExerciseFrames from '../components/ExerciseFrames.jsx'
import ExerciseStages from '../components/ExerciseStages.jsx'
import Video from '../components/Video.jsx'
import Modal from '../components/Modal.jsx'
import MuscleMap from '../components/MuscleMap.jsx'
import { exerciseAnatomy } from '../data/exerciseAnatomy.js'
import { EXERCISES, WORKOUT } from '../data.js'
import { fetchExercise, titleCase } from '../lib/library.js'
import { librarySlug } from '../data/workoutExercises.js'
import { useAccountData } from '../lib/accountData.jsx'
import { useAuth } from '../lib/AuthProvider.jsx'
import { readCustomDraft } from '../lib/customWorkoutData.js'
import { trackingLabels, trackingMode } from '../lib/exerciseTracking.js'
import { plannedExercises } from '../lib/workoutPlan.js'
import { planGuides } from '../data/planGuides.js'
import { VIDEOS } from '../data/videos.js'
import { returnDestination } from '../lib/routes.js'

const LEVEL_TAG = { beginner: 'amber', intermediate: 'blue', expert: 'muted' }

export default function Exercise() {
  const { slug } = useParams()
  const { state } = useLocation()
  const actualSlug = librarySlug(slug)
  const anatomy = Object.hasOwn(exerciseAnatomy, actualSlug) && exerciseAnatomy[actualSlug]
  const { ready, favourites, saveFavourite } = useAccountData()
  const { user, loading } = useAuth()
  const curated = EXERCISES[slug] ?? (slug === librarySlug('squat') ? EXERCISES.squat : null)
  const meta = WORKOUT.find(e => e.id === slug)
  const isCurated = !!(curated && meta)
  const [ex, setEx] = useState(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [choosing, setChoosing] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [saveNotice, setSaveNotice] = useState('')
  const saveLock = useRef(false)
  const [retry, setRetry] = useState(0)
  const [forms, setForms] = useState(null)

  useEffect(() => {
    if (!anatomy || forms) return
    const controller = new AbortController()
    fetch('/exercise-demos/guides.json', { signal: controller.signal })
      .then(response => response.ok ? response.json() : Promise.reject())
      .then(data => { if (!controller.signal.aborted) setForms(data) })
      .catch(() => { if (!controller.signal.aborted) setForms({}) })
    return () => controller.abort()
  }, [anatomy, forms])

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
    if (!ready || saveLock.current) return
    saveLock.current = true
    setSaveError(''); setSaveNotice('')
    setSaving(true)
    try {
      await saveFavourite(slug, !isFav)
      setSaveNotice(view.name + (isFav ? ' removed from favourites.' : ' saved to favourites.'))
    } catch (err) {
      setSaveError(err.message)
    } finally {
      saveLock.current = false
      setSaving(false)
    }
  }

  // Build one "view" object, from either the hand-written guide or the API
  let view = null
  if (isCurated) {
    const catalogued = plannedExercises.get(actualSlug)
    view = { curated: true, name: meta.name, eyebrow: curated.eyebrow, tags: curated.tags, primary: curated.primary, secondary: curated.secondary,
      equipment: catalogued?.equipment, mode: catalogued ? trackingMode({ ...catalogued, slug: actualSlug }) : slug === 'warmup' ? 'time' : 'weight' }
  } else if (ex?.slug === slug) {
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
  const workoutReturn = returnDestination(state?.workoutReturn, '')
  const workout = /^\/workout(?:\?|$)/.test(workoutReturn) ? workoutReturn : ''
  const customWorkout = new URLSearchParams(workout.split('?')[1]).get('mode') === 'custom'
  const fromWorkout = workout || isCurated || state?.fromWorkout
  const library = '/exercises' + (typeof state?.librarySearch === 'string' && state.librarySearch.startsWith('?') ? state.librarySearch : '')
  const back = fromWorkout ? [workout || '/workout', customWorkout ? 'Custom workout' : 'Workout'] : state?.explorerMuscle ? ['/muscles?muscle=' + encodeURIComponent(state.explorerMuscle), 'Muscle explorer'] : [library, 'Exercise library']
  const backState = fromWorkout ? { focusExercise: state?.focusExercise }
    : state?.libraryKey ? { restoreLibrary: state.libraryKey } : undefined

  if (!view) {
    return (
      <Layout back={back[0]} backLabel={back[1]} backState={backState} pageClass="exercise-guide-page">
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

  const videoSlug = VIDEOS[slug] ? slug : actualSlug
  const form = anatomy && forms?.[actualSlug]
  const hasMedia = anatomy || VIDEOS[videoSlug] || view.images?.length > 0
  const alternatives = view.alternatives ?? []
  const options = form?.alternative ? [form.alternative, ...alternatives.filter(item => item.slug !== form.alternative.slug)] : alternatives
  const similar = view.similar?.filter(item => !options.some(alt => alt.slug === item.slug)) ?? []
  const steps = form?.stages ?? view.plain?.map(text => ['', text])
  const selected = { slug: actualSlug, name: view.name, mode: view.mode,
    primary: ex?.primary ?? plannedExercises.get(actualSlug)?.primary }
  const activeCustom = !loading && readCustomDraft(user?.id ?? 'guest')?.sessionId

  return (
    <Layout back={back[0]} backLabel={back[1]} backState={backState} pageClass="exercise-guide-page">
      <header className="page-header guide-heading">
        {view.eyebrow && <p className="eyebrow">{view.eyebrow}</p>}
        <div className="guide-heading-row">
          <h1>{view.name}</h1>
          <button type="button" className={'fav-btn' + (isFav ? ' on' : '')} disabled={!ready || saving} aria-pressed={isFav}
            aria-label={'Favourite ' + view.name} onClick={toggleFav}>
            <span aria-hidden="true">{isFav ? '★' : '☆'}</span> Favourite
          </button>
        </div>
        <div className="tag-row">{view.tags.map(([c, t]) => <span key={t} className={'tag ' + c}>{t}</span>)}</div>
        <p className="count-accessible" role="status">{saveNotice}</p>
        {saveError && <p className="error" role="alert">{saveError}</p>}
      </header>
      <div className="guide-layout">
        {hasMedia && <section className="guide-media" aria-labelledby="guide-media-title">
          <h2 id="guide-media-title">Demonstration</h2>
          <Video key={videoSlug} slug={videoSlug} />
          {form && !VIDEOS[videoSlug] && <a className="btn-primary" href={form.source[1]} target="_blank" rel="noreferrer">View the publisher’s movement guide ↗</a>}
          {form && <details className="card"><summary>Step-by-step form cues</summary><ExerciseStages key={actualSlug} form={form} /></details>}
          {!form && planGuides[actualSlug] && <a className="btn-primary" href={planGuides[actualSlug]} target="_blank" rel="noreferrer">View the publisher’s movement guide ↗</a>}
          {anatomy && !planGuides[actualSlug] && !form && <p className="muted" role="status">{forms ? 'The illustrated guide couldn’t load. See the written instructions below.' : 'Loading illustrated stages…'}</p>}
          {!form && view.images?.length > 0 && <ExerciseFrames key={slug} images={view.images} name={view.name} />}
        </section>}
        <aside className="card guide-facts" aria-labelledby="guide-facts-title">
          <h2 id="guide-facts-title">At a glance</h2>
          <dl>
            <div><dt>Equipment</dt><dd>{view.equipment ? titleCase(view.equipment) : 'Not listed'}</dd></div>
            <div><dt>How it’s logged</dt><dd>{trackingLabels[view.mode]}</dd></div>
            {!anatomy && <>
              <div><dt>Primary muscles</dt><dd>{view.primary.join(', ') || 'None listed'}</dd></div>
              {view.secondary.length > 0 && <div><dt>Secondary muscles</dt><dd>{view.secondary.join(', ')}</dd></div>}
            </>}
          </dl>
          {view.primary.length > 0 && <Link className="amber-link" to={'/exercises?muscle=' + encodeURIComponent(view.primary[0].toLowerCase())}>Browse exercises for {view.primary[0].toLowerCase()} →</Link>}
          <button type="button" className="btn-primary" onClick={() => setChoosing(true)}>Add to workout</button>
        </aside>
        {anatomy && <MuscleMap key={actualSlug} mapping={anatomy} />}
        <section className="guide-instructions" aria-labelledby="guide-technique-title">
          <h2 id="guide-technique-title">How to do it</h2>
          {steps?.length ? <ol className="guide-steps">
            {steps.map(([label, text], index) => <li key={index} className="card step-item">
              <span className="step-n" aria-hidden="true">{index + 1}</span><p>{label && <strong>{label}. </strong>}{text}</p>
            </li>)}
          </ol> : <div className="card">
            <p className="muted">Step-by-step instructions aren’t listed here.</p>
            {view.curated && <Link to={`/exercises/${encodeURIComponent(actualSlug)}`} state={{ ...state, fromWorkout }} className="amber-link">Open the library guide →</Link>}
          </div>}
          {form && <details className="card">
            <summary>Common mistake</summary>
            <p>{form.mistake}</p>
          </details>}
        </section>
        {(options.length > 0 || similar.length > 0) && <div className="guide-related">
          <Related title="Exercise alternatives" items={options} state={state} />
          <Related title="Similar exercises" items={similar} state={state} />
        </div>}
      </div>
      <Modal open={choosing} titleId="add-exercise-title" descriptionId="add-exercise-copy" onClose={() => setChoosing(false)}>
        <h2 id="add-exercise-title">Add {view.name}</h2>
        <p className="muted" id="add-exercise-copy">Choose where to use this exercise.</p>
        <div className="stack">
          {[['routine', 'Add to a routine'], ['one-off', activeCustom ? 'Add to current custom workout' : 'Start a one-off workout']].map(([kind, label]) =>
            <Link key={kind} className={kind === 'routine' ? 'btn-primary' : 'btn-ghost'} to={customWorkout ? workout : '/workout?mode=custom'}
              state={{ guideAdd: { kind, exercise: selected } }}>{label}</Link>)}
          <button type="button" className="btn-ghost" onClick={() => setChoosing(false)}>Cancel</button>
        </div>
      </Modal>
    </Layout>
  )
}

function Related({ title, items, state }) {
  if (!items.length) return null
  return <section>
    <h2>{title}</h2>
    <ul>{items.map(item => <li key={item.slug}>
      <Link to={`/exercises/${encodeURIComponent(item.slug)}`} state={state} className="card row-link">
        <div className="grow">
          <p className="row-name">{item.name}</p>
          {item.equipment && <p className="muted small">{titleCase(item.equipment)}</p>}
          {item.reason && <p className="muted small">{item.reason}</p>}
        </div><span className="muted" aria-hidden="true">→</span>
      </Link>
    </li>)}</ul>
  </section>
}
