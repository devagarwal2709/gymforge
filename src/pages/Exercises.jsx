import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import Layout from '../components/Layout.jsx'
import ViewStatus from '../components/ViewStatus.jsx'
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
  const { data, ready, favourites, saveFavourite } = useAccountData()
  const [params, setParams] = useSearchParams()
  const { search } = useLocation()
  const f = { q: (params.get('q') ?? '').slice(0, 100), muscle: params.get('muscle') || '',
    equipment: params.get('equipment') || '', level: params.get('level') || '', favOnly: params.get('favOnly') === '1' }
  const q = useDebounced(f.q, 250)
  const [recent, setRecent] = useState(recentQueries)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const toolbar = useRef(null)
  const filterButton = useRef(null)
  const favouritesButton = useRef(null)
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
  const [pageError, setPageError] = useState('')
  const [favError, setFavError] = useState('')
  const [favNotice, setFavNotice] = useState('')
  const [pendingFav, setPendingFav] = useState('')
  const pageRequest = useRef(0)
  const favLock = useRef(false)
  function updateFilters(values) {
    setParams(current => {
      const next = new URLSearchParams(current)
      for (const [key, value] of Object.entries(values)) {
        if (value) next.set(key, value === true ? '1' : value)
        else next.delete(key)
      }
      return next
    }, { replace: true })
  }
  const set = (key, value) => updateFilters({ [key]: value })
  const { muscle, equipment, level, favOnly } = f
  const activeFilters = Object.entries({ muscle, equipment, level }).filter(([, value]) => value)
  const filteredFavourites = favOnly ? favourites : undefined
  const loadPage = useCallback(offset => {
    const query = { q, muscle, equipment, level, limit: PAGE, offset }
    return favOnly ? data.searchFavourites(filteredFavourites, query) : fetchExercises(query)
  }, [q, muscle, equipment, level, favOnly, data, filteredFavourites])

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
    pageRequest.current++
    setLoading(true)
    setError('')
    setPageError('')
    loadPage(0)
      .then(d => { if (!cancelled) { setItems(d.items); setTotal(d.total) } })
      .catch(e => { if (!cancelled) setError(e.message) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true; pageRequest.current++ }
  }, [favOnly, ready, loadPage, retry])

  async function more() {
    if (loading) return
    const request = ++pageRequest.current
    setLoading(true)
    setPageError('')
    try {
      const d = await loadPage(items.length)
      if (request !== pageRequest.current) return
      setItems(prev => [...prev, ...d.items])
      setTotal(d.total)
    } catch (e) {
      if (request === pageRequest.current) setPageError(e.message)
    } finally {
      if (request === pageRequest.current) setLoading(false)
    }
  }

  const clear = () => updateFilters({ muscle: '', equipment: '', level: '', favOnly: false })
  async function toggleFavourite(item, saved) {
    if (!ready || favLock.current) return
    favLock.current = true
    setPendingFav(item.slug); setFavError(''); setFavNotice('')
    try {
      await saveFavourite(item.slug, !saved)
      if (favOnly && saved) favouritesButton.current?.focus()
      setFavNotice(item.name + (saved ? ' removed from favourites.' : ' saved to favourites.'))
    } catch (err) { setFavError(err.message) }
    finally { favLock.current = false; setPendingFav('') }
  }
  function remember(search) {
    const term = search.trim().slice(0, 100)
    if (!term) return
    const updated = [term, ...recent.filter(item => item.toLowerCase() !== term.toLowerCase())].slice(0, 5)
    setRecent(updated)
    try { localStorage.setItem(recentKey, JSON.stringify(updated)) } catch {}
  }

  return (
    <Layout back="/plan" backLabel="My plan" pageClass="exercise-library-page">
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
          <button type="button" ref={favouritesButton} className={'chip' + (f.favOnly ? ' on' : '')} aria-pressed={f.favOnly} disabled={!ready} onClick={() => set('favOnly', !f.favOnly)}>★ Favourites</button>
          <button className="btn-ghost sm" ref={filterButton} aria-expanded={filtersOpen} aria-controls="library-filters" onClick={() => setFiltersOpen(!filtersOpen)}>
            Filters{activeFilters.length > 0 && ' (' + activeFilters.length + ')'}
          </button>
          {(activeFilters.length > 0 || favOnly) && <button type="button" className="amber-link clear-filters" onClick={clear}>Clear filters</button>}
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

      {!!activeFilters.length && <div className="library-filter-chips" aria-label="Active filters">{activeFilters.map(([key, value]) =>
        <button type="button" className="chip on" key={key} aria-label={'Remove ' + titleCase(value) + ' filter'} onClick={() => {
          set(key, ''); filterButton.current?.focus()
        }}>{titleCase(value)} <span aria-hidden="true">×</span></button>)}</div>}
      <p role="status" className="count-accessible">{favNotice}</p>
      {favError && <p className="error" role="alert">{favError}</p>}
      {metaError && !error && <ViewStatus kind="error" title="Couldn’t load filters" retry={() => setRetry(n => n + 1)} />}
      {error && <ViewStatus kind="error" title="Couldn’t load exercises" retry={() => setRetry(n => n + 1)}>{error}</ViewStatus>}

      {loading && !items.length && <ViewStatus kind="loading" title="Loading exercises…" />}
      {!error && !!items.length && <div className="mono-label" role="status" aria-busy={loading}>{total} result{total === 1 ? '' : 's'}</div>}
      {!error && <div className="library-grid" aria-busy={loading}>
        {items.map(e => {
          const saved = favourites?.includes(e.slug) ?? false
          return <article className="card library-card" key={e.slug}>
            <Link to={`/exercises/${encodeURIComponent(e.slug)}`} state={{ librarySearch: search }} className="library-card-link" onClick={() => remember(f.q)}>
              <h2 className="row-name">{e.name}</h2>
              <p>{e.primary.map(titleCase).join(', ') || '—'} · {titleCase(e.equipment)}</p>
            </Link>
            <button type="button" className={'fav-btn' + (saved ? ' on' : '')} aria-label={'Favourite ' + e.name} aria-pressed={saved}
              aria-disabled={!ready || Boolean(pendingFav)} onClick={() => toggleFavourite(e, saved)}>{saved ? '★' : '☆'}</button>
            <div className="library-card-meta">
              <span className={'tag ' + (e.level === 'beginner' ? 'amber' : e.level === 'intermediate' ? 'blue' : 'muted')}>{e.level}</span>
              {e.mode && <span className="muted small">{trackingLabels[e.mode]}</span>}
            </div>
          </article>
        })}
      </div>}

      {!loading && !error && items.length === 0 && (
        <><ViewStatus title={favOnly ? 'No matching favourites' : 'No matching exercises'}>
          {favOnly ? 'Save exercises with the star, or browse the full library.' : 'Try a shorter exercise name or clear the filters.'}
        </ViewStatus><button className="btn-ghost sm" type="button"
          onClick={() => updateFilters({ q: '', muscle: '', equipment: '', level: '', favOnly: false })}>Show all exercises</button></>
      )}
      {pageError && <ViewStatus kind="error" title="Couldn’t load more exercises" retry={more}>{pageError}</ViewStatus>}
      {!error && !pageError && items.length < total && (
        <div className="btn-row center spaced">
          <button className="btn-ghost" onClick={more} disabled={loading}>{loading ? 'Loading…' : 'Show more'}</button>
        </div>
      )}
    </Layout>
  )
}
