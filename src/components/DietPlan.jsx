import { useState, useEffect } from 'react'
import { displayDate } from '../lib/displayDate.js'
import { Link } from 'react-router-dom'
import { useAccountData } from '../lib/accountData.jsx'
import { useLocalDate } from '../lib/useLocalDate.js'
import ingredients from '../data/dietIngredients.json' with { type: 'json' }
import { filterMealAlternatives, mealAlternatives, mealPrep, weeklyShoppingList, weekStart } from '../lib/dietPlan.js'
import { useAuth } from '../lib/AuthProvider.jsx'

function SwapPicker({ plan, day, slot, busy, onSwap }) {
  const [open, setOpen] = useState(false)
  const [choice, setChoice] = useState('')
  const [maxMinutes, setMaxMinutes] = useState('')
  const [lowerCost, setLowerCost] = useState(false)
  const [onlyPantry, setOnlyPantry] = useState(false)
  const [pantry, setPantry] = useState([])
  if (!open) return <button className="btn-ghost" onClick={() => setOpen(true)}>Swap meal</button>
  const available = mealAlternatives(plan, day, slot)
  const options = filterMealAlternatives(available, { maxMinutes: Number(maxMinutes), lowerCost, pantry: onlyPantry ? pantry : null })
  const availableIngredients = [...new Set(available.flatMap(meal => Object.keys(meal.ingredients)))]
    .sort((a, b) => ingredients[a].name.localeCompare(ingredients[b].name))
  return <div className="diet-swap">
    <div className="meal-pair">
      <label>Active prep time<select value={maxMinutes} onChange={e => setMaxMinutes(e.target.value)}>
        <option value="">Any time</option><option value="15">Up to 15 min</option><option value="25">Up to 25 min</option><option value="35">Up to 35 min</option>
      </select></label>
      <label>Budget<select value={lowerCost ? 'lower' : ''} onChange={e => setLowerCost(e.target.value === 'lower')}>
        <option value="">Any recipe</option><option value="lower">Lower-cost staples</option>
      </select></label>
    </div>
    <details>
      <summary>Use ingredients I have</summary>
      <label className="meal-check"><input type="checkbox" checked={onlyPantry} onChange={e => setOnlyPantry(e.target.checked)} /> Match only checked ingredients</label>
      <div className="meal-pantry">{availableIngredients.map(id => <label key={id} className="meal-check">
        <input type="checkbox" checked={pantry.includes(id)} onChange={e => setPantry(current => e.target.checked ? [...current, id] : current.filter(item => item !== id))} />
        {ingredients[id].name}
      </label>)}</div>
    </details>
    <small className="muted">Prep estimates assume cooked staples. Budget groups reflect the main ingredient.</small>
    {options.length ? <><label>Replacement meal<select value={options.some(meal => meal.name === choice) ? choice : ''} onChange={e => setChoice(e.target.value)}>
      <option value="">Choose a meal</option>
      {options.map(m => <option key={m.name} value={m.name}>{m.name} · {mealPrep(m.name)?.minutes ?? '—'} min · {Math.round(m.protein)} g protein</option>)}
    </select></label>
    <button className="btn-primary" disabled={busy || !options.some(m => m.name === choice)} onClick={() => onSwap(slot, choice)}>Save swap</button></>
      : <p>{available.length ? 'No swaps match these filters. Try widening your prep time or ingredient choices.' : 'No other recipe fits this day’s targets and your preferences.'}</p>}
    <button className="btn-ghost" disabled={busy} onClick={() => setOpen(false)}>Cancel</button>
  </div>
}

function CurrentWeek({ data, profile, today, owner }) {
  const [plan, setPlan] = useState(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [day, setDay] = useState((new Date(today + 'T12:00:00').getDay() + 6) % 7)
  const shoppingKey = 'gf-shopping-' + owner + '-' + weekStart(today)
  const [shopping, setShopping] = useState(() => {
    try { return JSON.parse(localStorage.getItem(shoppingKey)) ?? { servings: 1, checked: [] } }
    catch { return { servings: 1, checked: [] } }
  })
  useEffect(() => {
    try { localStorage.setItem(shoppingKey, JSON.stringify(shopping)) } catch {}
  }, [shopping, shoppingKey])
  useEffect(() => {
    let active = true
    data.dietPlan(profile, today, false).then(value => { if (active) setPlan(value) })
      .catch(err => { if (active) setError(err.message) }).finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [data, profile, today])
  async function generate() {
    setBusy(true); setError('')
    try { setPlan(await data.dietPlan(profile, today, true)) }
    catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  async function swap(slot, to) {
    setBusy(true); setError('')
    try { setPlan(await data.swapMeal(profile, today, { day, slot, from: plan.days[day][slot].name, to })) }
    catch (err) {
      setError(err.message)
      try { setPlan(await data.dietPlan(profile, today, false)) } catch { setPlan(null) }
    } finally { setBusy(false) }
  }
  const meals = plan?.days[day]
  return <section className="card diet-week"><h2>Your weekly meal plan</h2>
    {error && <p role="alert" className="error">{error} <Link to="/onboarding?setup=nutrition">Edit nutrition preferences</Link></p>}
    {!plan && <><p>Build a week of meals using your diet, allergies and daily targets.</p>
      <button className="btn-primary" disabled={busy} onClick={generate}>{busy ? 'Loading…' : 'Build my meal plan'}</button></>}
    {meals && <><label>Week of {displayDate(plan.week)}<select disabled={busy} value={day} onChange={e => setDay(Number(e.target.value))}>
      {['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].map((label, i) => <option key={label} value={i}>{label}</option>)}</select></label>
      {profile.dietType==='mixed' && <div className="meal-mode" role="group" aria-label="Meals for this day">
        {[['veg', 'Vegetarian'], ['non_veg', 'Non-vegetarian']].map(([diet, label]) => <button key={diet} type="button" className="btn-ghost sm"
          disabled={busy} aria-pressed={(plan.dayDiets?.[day] ?? 'veg') === diet} onClick={async () => {
        if ((plan.dayDiets?.[day] ?? 'veg') === diet) return
        setBusy(true);setError('')
        try {setPlan(await data.swapMeal(profile,today,{day,diet}))}
        catch(err){setError(err.message)}finally{setBusy(false)}
      }}>{label}</button>)}</div>}
      <label className="meal-servings">Servings to cook<select value={shopping.servings} onChange={event => setShopping(current => ({
        servings: Number(event.target.value), checked: [],
      }))}>{[1, 2, 3, 4, 5, 6].map(n => <option key={n} value={n}>{n}</option>)}</select></label>
      <p><strong>{Math.round(meals.reduce((n, m) => n + m.calories, 0))} kcal · {Math.round(meals.reduce((n, m) => n + m.protein, 0))} g protein per person</strong>
        <br /><small>Daily targets {plan.inputs.calories} kcal · {plan.inputs.protein} g protein</small></p>
      {meals.map((meal, i) => <details className="meal-transition" key={[day,plan.dayDiets?.[day],i].join('-')}><summary>Meal {i + 1} · {meal.name}</summary>
        <p>Per serving · {Math.round(meal.calories)} kcal · {Math.round(meal.protein)} g protein</p>
        <ul>{Object.entries(meal.ingredients).map(([id, grams]) => <li key={id}>{ingredients[id].name} · {grams * shopping.servings} g</li>)}</ul>
        <SwapPicker key={day + meal.name} plan={plan} day={day} slot={i} busy={busy} onSwap={swap} />
      </details>)}
      <details className="diet-shopping"><summary>Weekly shopping list</summary>
        <p className="muted small">This list covers seven days for {shopping.servings} {shopping.servings === 1 ? 'serving' : 'servings'} per meal. Weights match the cooked plan.</p>
        <ul className="shopping-checklist">{weeklyShoppingList(plan).map(({ id, name, grams }) => {
          const key = id + ':' + grams
          return <li key={id}><label className="meal-check">
            <input type="checkbox" checked={shopping.checked.includes(key)} onChange={event => {
              const checked = event.target.checked
              setShopping(current => ({ ...current, checked: checked ? [...current.checked, key] : current.checked.filter(item => item !== key) }))
            }} />{name} · {(grams * shopping.servings).toLocaleString()} g
          </label></li>
        })}</ul>
      </details>
      <small>Portions are edible weights as listed. Check product labels for allergens and cross-contact.</small></>}
  </section>
}

export default function DietPlan() {
  const { data, profile } = useAccountData()
  const { user } = useAuth()
  const [today] = useLocalDate()
  const owner = user?.id ?? 'guest'
  return <CurrentWeek key={JSON.stringify([owner, weekStart(today), profile])} data={data} profile={profile} today={today} owner={owner} />
}
