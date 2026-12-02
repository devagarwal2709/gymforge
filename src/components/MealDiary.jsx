import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import DailyNutrients from './DailyNutrients.jsx'
import BarcodeFood from './BarcodeFood.jsx'
import { api } from '../lib/api.js'
import { useAccountData } from '../lib/accountData.jsx'
import { useLocalDate } from '../lib/useLocalDate.js'
import { catalogueFood, macros, mealTotals, mealTypes } from '../lib/meals.js'
import { shiftDate } from '../lib/bodyProgress.js'
import { displayDate } from '../lib/displayDate.js'
import ViewStatus from './ViewStatus.jsx'

function FoodPicker({ custom, recent, add, busy, meal, searchInput }) {
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState(null)
  const [choice, setChoice] = useState(null)
  const [portion, setPortion] = useState('0')
  const [quantity, setQuantity] = useState('100')
  const [retry, setRetry] = useState(0)
  const portionHeading = useRef(null)
  const term = query.trim()
  useEffect(() => {
    if (term.length < 2) return
    let active = true
    const timer = setTimeout(async () => {
      try {
        const { foods, live } = await api('GET', '/foods?' + new URLSearchParams({ q: term }))
        if (active) setSearch({ term, foods, live })
      } catch (err) { if (active) setSearch({ term, error: err.message }) }
    }, 300)
    return () => { active = false; clearTimeout(timer) }
  }, [term, retry])

  function pick(food, portions = [], amount = 100) {
    setChoice({ food, portions })
    setPortion('0')
    setQuantity(String(amount))
  }
  useEffect(() => {
    if (choice) portionHeading.current?.focus()
  }, [choice])
  const result = search?.term === term ? search : null
  const grams = Number(quantity) * (choice?.portions[Number(portion) - 1]?.grams ?? 1)
  return <div className="meal-fields">
    <label>Find a food<input ref={searchInput} type="search" maxLength="80" placeholder="Try rajma, rice or apple" value={query} onChange={e => { setQuery(e.target.value); setChoice(null) }} /></label>
    {choice && <form className="meal-portion meal-fields" onSubmit={async event => {
      event.preventDefault()
      if (await add([{ food: choice.food, grams }])) { setChoice(null); setQuery(''); searchInput.current?.focus() }
    }}>
      <h3 tabIndex={-1} ref={portionHeading}>{choice.food.name}</h3>
      <div className="meal-pair">
        <label>Measure<select value={portion} onChange={e => { setPortion(e.target.value); setQuantity(e.target.value === '0' ? '100' : '1') }}>
          <option value="0">Grams</option>{choice.portions.map((p, i) => <option key={p.label + i} value={i + 1}>{p.label} ({p.grams} g)</option>)}</select></label>
        <label>Quantity<input type="number" inputMode="decimal" min="0.01" step="any" required value={quantity} onChange={e => setQuantity(e.target.value)} /></label>
      </div>
      <div className="btn-row">
        <button className="btn-primary" disabled={busy || !(grams > 0 && grams <= 10000)}>Add {Number.isFinite(grams) ? +grams.toFixed(2) : 0} g to {meal.toLowerCase()}</button>
        <button className="btn-ghost" type="button" disabled={busy} onClick={() => { setChoice(null); searchInput.current?.focus() }}>Choose another food</button>
      </div>
    </form>}
    {!choice && !term && recent.length > 0 && <div className="meal-quick"><p className="muted small">Recent foods and portions</p>
      <div className="meal-quick-list">{recent.map(({ food, grams }) =>
        <button className="btn-ghost sm" type="button" key={JSON.stringify([food.source, food.sourceId])}
          onClick={() => pick(food, [], grams)}>{food.name} · {+grams.toFixed(2)} g</button>)}</div>
    </div>}
    {!choice && custom.filter(p => p.name.toLowerCase().includes(term.toLowerCase())).map(p =>
      <button className="btn-ghost" key={p.id} onClick={() => pick(p.items[0].food)}>{p.name} · My food</button>)}
    {!choice && term.length >= 2 && (!result ? <p role="status">Searching…</p> : result.error
      ? <p role="alert">{result.error} <button onClick={() => { setSearch(null); setRetry(n => n + 1) }}>Retry search</button></p>
      : <div className="meal-results">{result.foods.map(f => <button key={f.id} onClick={() => pick(catalogueFood(f), f.portions)}>
        {f.name}<small>{f.brand || f.category || (f.source === 'GymForge India' ? 'LiftStreak India' : f.source)}</small></button>)}
        {!result.foods.length && <p>{result.live === 'unavailable' ? 'Extended search is unavailable.' : 'No catalogue matches.'} You can add a custom food below.</p>}</div>)}
    <BarcodeFood pick={pick} />
  </div>
}

function CustomFood({ save, busy }) {
  async function submit(e) {
    e.preventDefault()
    const form = e.currentTarget
    const data = new FormData(form)
    const name = data.get('name').trim()
    if (!name) return
    const values = {}
    for (const { codes } of macros) {
      const raw = data.get(codes[0])
      if (raw !== '') values[codes[0]] = Number(raw)
    }
    const food = { name, source: 'My food', sourceId: name, values }
    if (await save('food', name, [{ food, grams: 100 }])) form.reset()
  }
  return <details><summary>Create a custom food</summary><form className="meal-fields" onSubmit={submit}>
    <label>Food name<input name="name" maxLength="100" required /></label>
    <p className="muted small">Enter label values per 100 g. Leave unknown values blank.</p>
    <div className="meal-pair">{macros.map(m => <label key={m.label}>{m.label} ({m.unit})<input type="number" name={m.codes[0]} min="0" step="any" /></label>)}</div>
    <button className="btn-ghost" disabled={busy}>Save custom food</button></form></details>
}

function Day({ date, today }) {
  const { data } = useAccountData()
  const [diary, setDiary] = useState(null)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [type, setType] = useState('Breakfast')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [previous, setPrevious] = useState([])
  const [recent, setRecent] = useState([])
  const [copies, setCopies] = useState({})
  const pending = useRef(null)
  const lock = useRef(false)
  const searchInput = useRef(null)
  useEffect(() => {
    let active = true
    data.diary(date).then(result => { if (active) setDiary(result) }).catch(err => { if (active) setError(err.message) })
    return () => { active = false }
  }, [data, date, retry])
  useEffect(() => {
    let active = true
    data.diary(shiftDate(date, -1)).then(result => {
      if (active) setPrevious(result.entries.filter(entry => entry.type === 'Breakfast'))
    }).catch(() => {})
    return () => { active = false }
  }, [data, date])
  useEffect(() => {
    let active = true
    data.recentMealFoods(date).then(items => { if (active) setRecent(items) }).catch(() => {})
    return () => { active = false }
  }, [data, date, diary])
  async function mutate(key, action, message) {
    if (lock.current) return false
    lock.current = true
    setBusy(true); setError(''); setNotice('')
    if (pending.current?.key !== key) pending.current = { key, ids: new Map() }
    const id = index => {
      const ids = pending.current.ids
      if (!ids.has(index)) ids.set(index, crypto.randomUUID())
      return ids.get(index)
    }
    try {
      await action(id)
      setDiary(await data.diary(date))
      pending.current = null
      setNotice(message)
      return true
    } catch (err) { setError(err.message); return false }
    finally { lock.current = false; setBusy(false) }
  }
  const addTo = (items, destination, meal, message) => mutate(JSON.stringify(['add', destination, meal, items]), id =>
    data.addMealItems(destination, meal, items.map(({ food, grams }, i) => ({ food, grams, id: id(i) }))), message)
  const add = items => addTo(items, date, type, 'Added to ' + type.toLowerCase() + '.')
  const save = (kind, name, items) => mutate(JSON.stringify([kind, name, items]), id =>
    data.saveMealPreset({ id: id(0), kind, name, items }), kind === 'food' ? 'Custom food saved.' : 'Meal saved for reuse.')
  if (!diary) return error ? <ViewStatus kind="error" title="Couldn’t load your food diary" retry={() => { setError(''); setRetry(n => n + 1) }}>{error}</ViewStatus> :
    <ViewStatus kind="loading" title="Loading meals…" />
  const totals = mealTotals(diary.entries)
  return <>
    <div className="card meal-fields diary-quick-add">
      <div className="meal-destination"><h3>Log food</h3><label>Log to<select value={type} disabled={busy} onChange={e => setType(e.target.value)}>
        {mealTypes.map(m => <option key={m}>{m}</option>)}</select></label></div>
      <FoodPicker custom={diary.presets.filter(p => p.kind === 'food')} recent={recent} add={add} busy={busy} meal={type} searchInput={searchInput} />
      {previous.length > 0 && previous.length <= 100 && <button type="button" className="btn-ghost" disabled={busy} onClick={() => {
        if (diary.entries.some(item => item.type === 'Breakfast') && !window.confirm('Add the previous breakfast to the existing breakfast on this date?')) return
        addTo(previous, date, 'Breakfast', 'Breakfast copied from ' + displayDate(shiftDate(date, -1)) + '.')
      }}>{date === today ? 'Repeat yesterday’s breakfast' : 'Repeat previous day’s breakfast'}</button>}
      {diary.presets.some(p => p.kind === 'meal') && <details className="meal-quick" open>
        <summary>Saved meals</summary>
        <div className="meal-quick-list">{diary.presets.filter(p => p.kind === 'meal').map(p =>
          <button className="btn-ghost sm" type="button" key={p.id} disabled={busy} onClick={() => add(p.items)}>Log {p.name}</button>)}</div>
      </details>}
      <CustomFood save={save} busy={busy} />
      {error && <p role="alert" className="error">{error}</p>}
      <p role="status">{notice}</p>
    </div>
    <section aria-label="Logged nutrition" className="meal-totals">{totals.map(({ total, missing }, i) => <div key={i}><small>{macros[i].label} logged</small>
      <strong>{diary.entries.length && missing === diary.entries.length ? '—' : `${+total.toFixed(1)} ${macros[i].unit}`}</strong>
      {missing > 0 && <small>{missing} {missing === 1 ? 'item' : 'items'} missing data</small>}</div>)}</section>
    {mealTypes.map(m => {
      const items = diary.entries.filter(entry => entry.type === m)
      return <section className="card meal-fields" key={m}>
        <div className="meal-card-heading"><h3>{m}</h3>
          <button type="button" className="btn-ghost sm" disabled={busy} aria-label={'Add food to ' + m.toLowerCase()} onClick={() => {
            setType(m); searchInput.current?.focus()
          }}>+ Add food</button></div>
      {!items.length && <p className="muted small">No foods logged.</p>}
      {items.map(e => <div className="meal-line" key={e.id}><span>{e.food.name} · {+e.grams.toFixed(2)} g
          {e.food.source === 'Open Food Facts' && /^\d{8,14}$/.test(e.food.sourceId) && <> · <a href={'https://world.openfoodfacts.org/product/' + e.food.sourceId} target="_blank" rel="noreferrer">Open Food Facts</a></>}</span>
        <button className="amber-link" disabled={busy} aria-label={'Remove ' + e.food.name} onClick={() => mutate('remove' + e.id, () => data.removeMealItem(date, m, e.id), 'Food removed.')}>Remove</button></div>)}
      {!!items.length && <details className="meal-quick"><summary>Copy {m.toLowerCase()} to another day</summary>
        <form className="meal-fields" onSubmit={event => {
          event.preventDefault()
          const target = copies[m]
          if (target && target !== date && target <= today && items.length <= 100 &&
            window.confirm('Add ' + items.length + ' items to ' + m.toLowerCase() + ' on ' + displayDate(target) + '? Existing items will remain.')) {
            addTo(items, target, m, m + ' copied to ' + displayDate(target) + '.')
          }
        }}>
          <label>Destination date<input type="date" required max={today} value={copies[m] ?? ''}
            onChange={event => setCopies(state => ({ ...state, [m]: event.target.value }))} /></label>
          <button className="btn-ghost" disabled={busy || !copies[m] || copies[m] === date}>Copy meal</button>
        </form>
      </details>}
      {items.length > 0 && items.length <= 100 && <details className="meal-quick"><summary>Save {m.toLowerCase()} for reuse</summary>
      <form className="meal-fields" onSubmit={async e => {
        e.preventDefault()
        const form = e.currentTarget
        const name = new FormData(form).get('name').trim()
        if (name && await save('meal', name, items.map(({ food, grams }) => ({ food, grams })))) form.reset()
      }}><label>Meal name<input name="name" maxLength="100" required /></label>
        <button className="btn-ghost" disabled={busy}>Save meal</button></form></details>}
    </section>})}
    <DailyNutrients entries={diary.entries} />
  </>
}

export default function MealDiary() {
  const [params] = useSearchParams()
  const diary = useRef(null)
  const [today] = useLocalDate()
  const [chosen, setChosen] = useState('')
  const date = chosen || today
  const jumpToDiary = params.get('view') === 'diary'
  useEffect(() => {
    if (jumpToDiary) diary.current?.focus()
  }, [jumpToDiary])
  return <section className="meal-diary" ref={diary} tabIndex={-1} aria-labelledby="meal-diary-title">
    <div className="meal-card-heading"><h2 id="meal-diary-title">Meal diary</h2><label>Diary date<input type="date" value={date} max={today}
      onChange={e => { if (e.target.value <= today) setChosen(e.target.value === today ? '' : e.target.value) }} /></label></div>
    <Day key={date} date={date} today={today} /></section>
}
