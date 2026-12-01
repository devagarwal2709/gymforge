import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useAccountData } from '../lib/accountData.jsx'
import { useLocalDate } from '../lib/useLocalDate.js'
import ingredients from '../data/dietIngredients.json' with { type: 'json' }
import { mealAlternatives, weeklyShoppingList, weekStart } from '../lib/dietPlan.js'

function SwapPicker({ plan, day, slot, busy, onSwap }) {
  const [open, setOpen] = useState(false)
  const [choice, setChoice] = useState('')
  if (!open) return <button className="btn-ghost" onClick={() => setOpen(true)}>Swap meal</button>
  const options = mealAlternatives(plan, day, slot)
  return <div className="diet-swap">
    {options.length ? <><label>Replacement meal<select value={choice} onChange={e => setChoice(e.target.value)}>
      <option value="">Choose a meal</option>
      {options.map(m => <option key={m.name} value={m.name}>{m.name} · {Math.round(m.calories)} kcal · {Math.round(m.protein)} g protein</option>)}
    </select></label>
    <button className="btn-primary" disabled={busy || !options.some(m => m.name === choice)} onClick={() => onSwap(slot, choice)}>Save swap</button></>
      : <p>No other recipe fits this day’s targets and your preferences.</p>}
    <button className="btn-ghost" disabled={busy} onClick={() => setOpen(false)}>Cancel</button>
  </div>
}

function CurrentWeek({ data, profile, today }) {
  const [plan, setPlan] = useState(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [day, setDay] = useState((new Date(today + 'T12:00:00').getDay() + 6) % 7)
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
    {meals && <><label>Week of {plan.week}<select disabled={busy} value={day} onChange={e => setDay(Number(e.target.value))}>
      {['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].map((label, i) => <option key={label} value={i}>{label}</option>)}</select></label>
      {profile.dietType==='mixed' && <label>Meals for this day<select disabled={busy} value={plan.dayDiets?.[day] ?? 'veg'} onChange={async e=>{
        const diet=e.target.value
        setBusy(true);setError('')
        try {setPlan(await data.swapMeal(profile,today,{day,diet}))}
        catch(err){setError(err.message)}finally{setBusy(false)}
      }}><option value="veg">Vegetarian</option><option value="non_veg">Non-vegetarian</option></select></label>}
      <p><strong>{Math.round(meals.reduce((n, m) => n + m.calories, 0))} kcal · {Math.round(meals.reduce((n, m) => n + m.protein, 0))} g protein</strong>
        <br /><small>Daily targets {plan.inputs.calories} kcal · {plan.inputs.protein} g protein</small></p>
      {meals.map((meal, i) => <details className="meal-transition" key={[day,plan.dayDiets?.[day],i].join('-')}><summary>Meal {i + 1} · {meal.name}</summary>
        <p>{Math.round(meal.calories)} kcal · {Math.round(meal.protein)} g protein</p>
        <ul>{Object.entries(meal.ingredients).map(([id, grams]) => <li key={id}>{ingredients[id].name} · {grams} g</li>)}</ul>
        <SwapPicker key={day + meal.name} plan={plan} day={day} slot={i} busy={busy} onSwap={swap} />
      </details>)}
      <details className="diet-shopping"><summary>Weekly shopping list</summary>
        <p className="muted small">Totals cover all seven days. Weights match the plan’s preparation, including cooked grains and beans.</p>
        <ul>{weeklyShoppingList(plan).map(({ id, name, grams }) => <li key={id}>{name} · {grams.toLocaleString()} g</li>)}</ul>
      </details>
      <small>Portions are edible weights as listed. Check product labels for allergens and cross-contact.</small></>}
  </section>
}

export default function DietPlan() {
  const { data, profile } = useAccountData()
  const [today] = useLocalDate()
  return <CurrentWeek key={JSON.stringify([weekStart(today), profile])} data={data} profile={profile} today={today} />
}
