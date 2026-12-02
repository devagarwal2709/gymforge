import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import Layout from '../components/Layout.jsx'
import { fetchExercises, fetchExerciseMeta, titleCase } from '../lib/library.js'
import { useAccountData } from '../lib/accountData.jsx'
import { trackingLabels } from '../lib/exerciseTracking.js'

const PAGE = 30
const recentKey = 'gf-exercise-searches'

function recentQueries() {
  try {
    const items = JSON.parse(localStorage.getItem(recentKey))
    return Array.isArray(items) ? items.filter(item => typeof item === 'string').slice(0, 5) : []
  } catch { return [] }
}

// Wait until the user stops typing before searching
function useDebounced(value, ms) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

export default function Exercises() {
  const { data, ready, favourites } = useAccountData()
  const [params] = useSearchParams()
  const [f, setF] = useState({ q: params.get('q') || '', muscle: '', equipment: '', level: '', favOnly: false })
  const q = useDebounced(f.q, 250)
  const [recent, setRecent] = useState(recentQueries)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const toolbar = useRef(null)
  const filterButton = useRef(null)
  useEffect(() => {
    if (!filtersOpen) return
    function dismiss(event) {
      if (!toolbar.current?.contains(event.target)) setFiltersOpen(false)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [filtersOpen])
  const [meta, setMeta] = useState(null)
  const [retry, setRetry] = useState(0)
  const [metaError, setMetaError] = useState(false)
  const [items, setItems] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const set = (k, v) => setF(s => ({ ...s, [k]: v }))
  const { muscle, equipment, level, favOnly } = f
  const activeFilters = [muscle, equipment, level, favOnly].filter(Boolean).length
  const loadPage = useCallback(offset => {
    const query = { q, muscle, equipment, level, limit: PAGE, offset }
    return favOnly ? data.searchFavourites(favourites, query) : fetchExercises(query)
  }, [q, muscle, equipment, level, favOnly, data, favourites])

  useEffect(() => {
    let active = true
    setMetaError(false)
    fetchExerciseMeta().then(result => { if (active) setMeta(result) }).catch(() => { if (active) setMetaError(true) })
    return () => { active = false }
  }, [retry])

  // Every time the search or a filter changes, fetch page 1 again from the API
  useEffect(() => {
    if (favOnly && !ready) return
    let cancelled = false
    setLoading(true)
    setError('')
    loadPage(0)
      .then(d => { if (!cancelled) { setItems(d.items); setTotal(d.total) } })
      .catch(e => { if (!cancelled) setError(e.message) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [favOnly, ready, loadPage, retry])

  async function more() {
    setLoading(true)
    try {
      const d = await loadPage(items.length)
      setItems(prev => [...prev, ...d.items])
      setTotal(d.total)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  const clear = () => setF({ q: '', muscle: '', equipment: '', level: '', favOnly: false })
  function remember(search) {
    const term = search.trim().slice(0, 100)
    if (!term) return
    const updated = [term, ...recent.filter(item => item.toLowerCase() !== term.toLowerCase())].slice(0, 5)
    setRecent(updated)
    try { localStorage.setItem(recentKey, JSON.stringify(updated)) } catch {}
  }

  return (
    <Layout back="/plan" backLabel="My plan">
      <div className="page-header">
        <div className="eyebrow">Exercise library</div>
        <h1>Find the<br /><em>Movement.</em></h1>
        <p className="muted">{meta ? `${meta.total} exercises` : metaError ? 'Exercise library' : 'Loading…'} — search by name, or filter by muscle, equipment and level.</p>
      </div>

      <form className="library-search" role="search" onSubmit={e => { e.preventDefault(); remember(f.q) }}>
        <input className="search-input" type="search" maxLength={100} aria-label="Search exercises" placeholder="Try plank or OHP" value={f.q} onChange={e => set('q', e.target.value)} />
        <button type="submit" className="btn-ghost">Search</button>
      </form>
      {!f.q.trim() && !!recent.length && <div className="library-recent" aria-label="Recent exercise searches">
        <span className="muted small">Recent searches</span>
        {recent.map(term => <button key={term} type="button" className="chip" onClick={() => { set('q', term); remember(term) }}>{term}</button>)}
        <button type="button" className="amber-link small" onClick={() => {
          setRecent([])
          try { localStorage.removeItem(recentKey) } catch {}
        }}>Clear recent</button>
      </div>}
      {meta && (
        <div className="library-toolbar" ref={toolbar} onKeyDown={event => {
          if (event.key === 'Escape' && filtersOpen) {
            setFiltersOpen(false)
            filterButton.current?.focus()
          }
        }} onBlur={event => {
          if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setFiltersOpen(false)
        }}>
          <button type="button" className={'chip' + (f.favOnly ? ' on' : '')} aria-pressed={f.favOnly} disabled={!ready} onClick={() => set('favOnly', !f.favOnly)}>★ Favourites</button>
          <button className="btn-ghost sm" ref={filterButton} aria-expanded={filtersOpen} aria-controls="library-filters" onClick={() => setFiltersOpen(!filtersOpen)}>
            Filters{activeFilters - Number(favOnly) > 0 && ' (' + (activeFilters - Number(favOnly)) + ')'}
          </button>
          {activeFilters > 0 && <button type="button" className="amber-link clear-filters"
            onClick={() => setF(s => ({ ...s, muscle: '', equipment: '', level: '', favOnly: false }))}>Clear filters</button>}
          <div id="library-filters" hidden={!filtersOpen}><div className="filters">
          <select className="select" aria-label="Muscle group" value={f.muscle} onChange={e => set('muscle', e.target.value)}>
            <option value="">All muscles</option>{meta.muscles.map(m => <option key={m} value={m}>{titleCase(m)}</option>)}
          </select>
          <select className="select" aria-label="Equipment" value={f.equipment} onChange={e => set('equipment', e.target.value)}>
            <option value="">All equipment</option>{meta.equipment.map(m => <option key={m} value={m}>{titleCase(m)}</option>)}
          </select>
          <select className="select" aria-label="Experience level" value={f.level} onChange={e => set('level', e.target.value)}>
            <option value="">All levels</option>{meta.levels.map(m => <option key={m} value={m}>{titleCase(m)}</option>)}
          </select>
          </div></div>
        </div>
      )}

      {metaError && !error && <p role="alert">Filters could not load. <button className="amber-link" onClick={() => setRetry(n => n + 1)}>Retry filters</button></p>}
      {error && (
        <div className="card spaced">
          <p role="alert">Couldn’t load exercises. {error}</p>
          <button className="btn-ghost" onClick={() => setRetry(n => n + 1)}>Try again</button>
        </div>
      )}

      {!error && <div className="mono-label" role="status" aria-busy={loading}>{loading && items.length === 0 ? 'Loading exercises…' : `${total} result${total === 1 ? '' : 's'}`}</div>}
      <div className="stack">
        {items.map(e => (
          <Link key={e.slug} to={`/exercises/${encodeURIComponent(e.slug)}`} className="card row-link" onClick={() => remember(f.q)}>
            <div className="grow">
              <div className="row-name">{e.name}</div>
              <div className="muted small">{e.primary.map(titleCase).join(', ') || '—'} · {titleCase(e.equipment)}{e.mode && ' · ' + trackingLabels[e.mode]}</div>
            </div>
            <span className={'tag ' + (e.level === 'beginner' ? 'amber' : e.level === 'intermediate' ? 'blue' : 'muted')}>{e.level}</span>
          </Link>
        ))}
      </div>

      {!loading && !error && items.length === 0 && (
        <div className="card"><p className="muted">No exercises match. <button className="amber-link" onClick={clear}>Clear filters</button></p></div>
      )}
      {!error && items.length < total && (
        <div className="btn-row center spaced">
          <button className="btn-ghost" onClick={more} disabled={loading}>{loading ? 'Loading…' : 'Show more'}</button>
        </div>
      )}
    </Layout>
  )
}
