import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useAccountData } from '../lib/accountData.jsx'
import { useLocalDate } from '../lib/useLocalDate.js'
import ingredients from '../data/dietIngredients.json' with { type: 'json' }
import { weekStart } from '../lib/dietPlan.js'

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
  const meals = plan?.days[day]
  return <section className="card diet-week"><h2>Your weekly meal plan</h2>
    {error && <p role="alert" className="error">{error} <Link to="/onboarding">Edit profile</Link></p>}
    {!plan && <><p>Build a week of meals using your diet, allergies and daily targets.</p>
      <button className="btn-primary" disabled={busy} onClick={generate}>{busy ? 'Loading…' : 'Build my meal plan'}</button></>}
    {meals && <><label>Week of {plan.week}<select value={day} onChange={e => setDay(Number(e.target.value))}>
      {['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].map((label, i) => <option key={label} value={i}>{label}</option>)}</select></label>
      <p><strong>{Math.round(meals.reduce((n, m) => n + m.calories, 0))} kcal · {Math.round(meals.reduce((n, m) => n + m.protein, 0))} g protein</strong>
        <br /><small>Daily targets {plan.inputs.calories} kcal · {plan.inputs.protein} g protein</small></p>
      {meals.map((meal, i) => <details key={i}><summary>Meal {i + 1} · {meal.name}</summary>
        <p>{Math.round(meal.calories)} kcal · {Math.round(meal.protein)} g protein</p>
        <ul>{Object.entries(meal.ingredients).map(([id, grams]) => <li key={id}>{ingredients[id].name} · {grams} g</li>)}</ul></details>)}
      <small>Portions are edible weights as listed. Check product labels for allergens and cross-contact.</small></>}
  </section>
}

export default function DietPlan() {
  const { data, profile } = useAccountData()
  const [today] = useLocalDate()
  return <CurrentWeek key={JSON.stringify([weekStart(today), profile])} data={data} profile={profile} today={today} />
}
