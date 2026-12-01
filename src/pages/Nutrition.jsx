import { Link } from 'react-router-dom'
import DietPlan from '../components/DietPlan.jsx'
import MealDiary from '../components/MealDiary.jsx'
import Layout from '../components/Layout.jsx'
import { FOODS } from '../data.js'
import { nutritionStatus } from '../lib/nutrition.js'
import { useAccountData } from '../lib/accountData.jsx'

const IGNORE = [
  ['Tracking carbs and fat precisely', "Save that for later. Right now it adds effort without meaningful return. Hit protein, eat mostly whole foods, and you'll be close enough."],
  ['Obsessive calorie counting', 'The target is a guide, not a hard ceiling. Within 100–150 kcal on most days is fine. Consistency over weeks matters more than daily precision.'],
  ['Supplements (except maybe protein powder)', "Creatine is legitimate. Most else is marketing. A shake is useful if you can't hit your protein from food."],
  ['Eating perfectly every day', "One bad day doesn't undo a good week. Get back on it the next meal."],
]

export default function Nutrition() {
  const { ready, error, profile: p } = useAccountData()
  if (!ready) return <Layout back="/plan" backLabel="My plan">{!error && <p className="muted">Loading your profile…</p>}</Layout>
  const n = p?.nutrition
  if (!n) {
    const restricted = nutritionStatus(p) === 'restricted'
    return (
      <Layout back="/plan" backLabel="My plan">
        <div className="page-header">
          <h1>{p?.nutritionMode==='log'?'Food diary':'Nutrition'}</h1>
          <p className="muted">{p?.nutritionMode==='log' ? 'Log meals and portions here.' : p?.nutritionMode==='later' ? 'You can set up nutrition targets whenever you’re ready.' : restricted
            ? 'Talk with a qualified healthcare professional about nutrition targets for your situation.'
            : p?.nutritionMode==='estimate' && p.age && !p.sex ? 'Food logging is available. To get calorie estimates, choose a sex in your profile.' : 'Complete your nutrition profile to see your energy and macro estimates.'}</p>
        </div>
        <Link className="btn-primary" to="/onboarding?setup=nutrition">Set up a meal plan</Link>
        <Link className="btn-ghost" to="/body-progress">Body progress</Link>
        <MealDiary />
      </Layout>
    )
  }

  return (
    <Layout back="/plan" backLabel="My plan">
      <div className="page-header">
        <div className="eyebrow">Your Nutrition Targets</div>
        <h1>Fuel<br />the Work.</h1>
        <p className="muted">Estimates from your profile for general fitness. For personal medical guidance, talk with a qualified healthcare professional.</p>
      </div>

      <div className="btn-row">
        <Link className="btn-ghost" to="/body-progress">Body progress</Link>
        <Link className="btn-ghost" to="/onboarding?setup=nutrition">Edit nutrition settings</Link>
      </div>
      <DietPlan />
      <MealDiary />
      <div className="plan-card">
        <div className="between top">
          <div><div className="mono-label amber-text tight">Daily calorie target</div><div className="big-num">{n.calories.toLocaleString()}</div><div className="muted small">kcal / day</div></div>
          <div className="card calc">
            <div className="mono-label tight">{n.formula}</div>
            <p className="muted small">{p.adaptiveMaintenance ? 'Your weight trend and logged intake adjusted this estimate.' : `Resting energy ${n.bmr.toLocaleString()} kcal × ${n.activityFactor} activity factor.`} Estimated maintenance is {n.tdee.toLocaleString()} kcal/day.</p>
          </div>
        </div>
        <p className="muted para">{n.floorApplied ? 'LiftStreak applied its adult calorie minimum.' : 'LiftStreak adjusts estimated maintenance based on your goal.'}</p>
      </div>

      <div className="mono-label">Macro breakdown</div>
      <div className="hairline-grid three">
        {[['protein', n.protein, 'Protein'], ['carbs', n.carbs, 'Carbs'], ['fat', n.fat, 'Fat']].map(([c, v, l]) => (
          <div key={l}><div className={'macro-num ' + c}>{v}</div><div className="cell-label">g / day</div><div className="muted small">{l}</div></div>
        ))}
      </div>

      {!p.allergies?.trim() && p.dietType!=='mixed' && <><h3 className="section-heading">High-protein food examples</h3>
      <p className="muted small">Check ingredients against your allergies before using these examples.</p>
      <div className="grid-2 tight-top">
        {FOODS.filter(([, name]) => {
          if (p?.dietType === 'vegan') return name === 'Lentils / Dal'
          if (p?.dietType === 'veg') return ['Greek Yogurt', 'Cottage Cheese', 'Lentils / Dal'].includes(name)
          if (p?.dietType === 'eggetarian') return ['Eggs', 'Greek Yogurt', 'Cottage Cheese', 'Lentils / Dal'].includes(name)
          return true
        }).map(([emoji, name, amt, desc]) => (
          <div className="card food" key={name}>
            <div className="emoji">{emoji}</div>
            <div><div className="row-name">{name}</div><div className="food-amt">{amt}</div><p className="muted small">{desc}</p></div>
          </div>
        ))}
      </div>

      </>}
      <div className="cues">
        <div className="mono-label tight amber-text">When to eat — keep it simple</div>
        <div>→ Eat a protein meal 1–2 hours before training if you can.</div>
        <div>→ Eat a protein-rich meal within 1–2 hours after training.</div>
        <div>→ Spread protein across 3–4 meals instead of one large one.</div>
      </div>

      <h3 className="section-heading">What to ignore for now</h3>
      <div className="stack">
        {IGNORE.map(([t, d]) => <details name="nutrition-tips" className="card nutrition-tip" key={t}><summary className="row-name">{t}</summary><p className="muted small">{d}</p></details>)}
      </div>

      <div className="btn-row spaced">
        <Link to="/workout" className="btn-primary">Start today's workout →</Link>
        <Link to="/plan" className="btn-ghost">My plan</Link>
      </div>
    </Layout>
  )
}
