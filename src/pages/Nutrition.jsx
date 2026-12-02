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

function DailyTargets({ profile, targets }) {
  return <section className="card nutrition-targets" aria-labelledby="nutrition-targets-title">
    <h2 id="nutrition-targets-title">Daily targets</h2>
    <div><strong className="big-num">{targets.calories.toLocaleString()}</strong> <span className="muted small">kcal / day</span></div>
    <dl className="nutrition-macros">
      {[['Protein', targets.protein], ['Carbs', targets.carbs], ['Fat', targets.fat]].map(([label, value]) =>
        <div key={label}><dt>{label}</dt><dd><strong>{value} g</strong></dd></div>)}
    </dl>
    <details>
      <summary>How these estimates are calculated</summary>
      <p className="muted small">{profile.adaptiveMaintenance ? 'Your weight trend and logged intake adjusted this estimate.' :
        `${targets.formula} · Resting energy ${targets.bmr.toLocaleString()} kcal × ${targets.activityFactor} activity factor.`}
        {' '}Estimated maintenance is {targets.tdee.toLocaleString()} kcal/day.</p>
      <p className="muted small">{targets.floorApplied ? 'LiftStreak applied its adult calorie minimum.' : 'LiftStreak adjusts estimated maintenance based on your goal.'}</p>
    </details>
    <Link className="btn-ghost sm" to="/onboarding?setup=nutrition">Edit nutrition settings</Link>
  </section>
}

function NutritionGuides({ profile }) {
  return <details className="card nutrition-guides">
    <summary>Nutrition guides</summary>
    {!profile.allergies?.trim() && profile.dietType !== 'mixed' && <>
      <h2>High-protein food examples</h2>
      <p className="muted small">Check ingredients against your allergies before using these examples.</p>
      <ul className="nutrition-food-examples">
        {FOODS.filter(([, name]) => {
          if (profile.dietType === 'vegan') return name === 'Lentils / Dal'
          if (profile.dietType === 'veg') return ['Greek Yogurt', 'Cottage Cheese', 'Lentils / Dal'].includes(name)
          if (profile.dietType === 'eggetarian') return ['Eggs', 'Greek Yogurt', 'Cottage Cheese', 'Lentils / Dal'].includes(name)
          return true
        }).map(([emoji, name, amt, desc]) => <li className="food" key={name}>
          <span aria-hidden="true">{emoji}</span><p><strong>{name}</strong> · {amt}<br />{desc}</p>
        </li>)}
      </ul>
    </>}
    <h2>When to eat</h2>
    <ul>
      <li>Eat a protein meal 1–2 hours before training if you can.</li>
      <li>Eat a protein-rich meal within 1–2 hours after training.</li>
      <li>Spread protein across 3–4 meals instead of one large one.</li>
    </ul>
    <h2>What to ignore for now</h2>
    {IGNORE.map(([title, description]) => <details name="nutrition-tips" className="nutrition-tip" key={title}>
      <summary>{title}</summary><p className="muted small">{description}</p>
    </details>)}
  </details>
}

export default function Nutrition() {
  const { ready, error, profile } = useAccountData()
  if (!ready) return <Layout back="/plan" backLabel="My plan">{!error && <p className="muted">Loading your profile…</p>}</Layout>
  const targets = profile?.nutrition
  const restricted = nutritionStatus(profile) === 'restricted'

  return (
    <Layout back="/plan" backLabel="My plan" pageClass="nutrition-page">
      <header className="page-header nutrition-heading">
        <h1>Nutrition</h1>
        <p className="muted">Log your meals and check your daily nutrition.</p>
      </header>
      <div className="nutrition-layout">
        <MealDiary />
        <aside className="nutrition-sidebar" aria-label="Targets and meal planning">
          {targets ? <>
            <DailyTargets profile={profile} targets={targets} />
            <details className="card nutrition-week-panel"><summary>Weekly meal plan</summary><DietPlan /></details>
            <NutritionGuides profile={profile} />
            <p className="muted small">Targets are estimates for general fitness. For personal medical guidance, talk with a qualified healthcare professional.</p>
          </> : <section className="card nutrition-targets">
            <h2>Meal plan and targets</h2>
            <p>{restricted ? 'Talk with a qualified healthcare professional about nutrition targets for your situation.' :
              profile?.nutritionMode === 'estimate' && profile.age && !profile.sex ? 'Food logging is available. To get calorie estimates, choose a sex in your profile.' :
                'Set up nutrition to get meal suggestions and daily targets if eligible.'}</p>
            <Link className="btn-ghost" to="/onboarding?setup=nutrition">Set up nutrition</Link>
          </section>}
          <Link className="btn-ghost" to="/body-progress">Body progress</Link>
        </aside>
      </div>
    </Layout>
  )
}
