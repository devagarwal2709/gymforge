import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import Layout from '../components/Layout.jsx'
import { DAYS, SPLITS } from '../data.js'
import { useAccountData } from '../lib/accountData.jsx'
import { dateKey } from '../lib/storage.js'
import { ACTIVITY } from '../lib/nutrition.js'

import { ChoiceList, HeightField } from '../components/ProfileFields.jsx'
import { allergyOptions } from '../lib/dietPlan.js'

const QUESTIONS = [
  { key: 'goal', title: "What's your main goal right now?", hint: 'Pick the one that matters most. You can change this later.', opts: [['lose_fat', 'Lose fat', 'Burn fat while keeping muscle'], ['build_muscle', 'Build muscle', 'Get stronger and add size'], ['get_stronger', 'Get stronger', 'Improve lifts and performance']] },
  { key: 'experience', title: 'How long have you been training?', hint: 'Be honest — a beginner plan for an intermediate is worse than the other way around.', opts: [['never', 'Never', 'This is my first time in a gym'], ['under_6mo', 'Under 6 months', "I've been a few times but no real routine"], ['over_6mo', '6+ months', 'I have a base but need structure']] },
  { key: 'days', title: 'How many days can you train per week?', hint: 'Pick what you can actually commit to — not the ideal.', opts: [['3', '3 days', 'Full body — most effective for beginners'], ['4', '4 days', 'Upper / Lower split'], ['5', '5 days', 'Push / Pull / Legs'], ['6','6 days','Monday to Saturday · Push / Pull / Legs twice · Sunday rest']] },
  { key: 'equipment', title: 'What equipment do you have access to?', hint: 'Your plan will only include exercises you can actually do.', opts: [['full_gym', 'Full gym', 'Barbells, cables, machines — everything'], ['home_gym', 'Home gym', 'Dumbbells and a bench'], ['bodyweight', 'Bodyweight', 'No equipment — just my body']] },
]

const DETAILS = [
  ['age', 'Age', 1, 120],
  ['heightCm', 'Height (cm)', 80, 250, '0.1'],
  ['bodyFatPercent', 'Body fat % (optional)', 3, 70, '0.1'],
  ['sessionMinutes', 'Minutes per workout', 15, 180],
  ['mealsPerDay', 'Meals per day', 1, 8],
]
const OPTIONS = [
  ['sex', 'Sex for calorie estimate', [['female', 'Female'], ['male', 'Male'], ['skip', 'Skip']]],
  ['activity', 'Typical daily activity', Object.entries(ACTIVITY).map(([key, [label]]) => [key, label])],
  ['nutritionSafety', 'Does any of this apply to you?', [
    ['standard', 'None of these'],
    ['pregnant_or_breastfeeding', 'I’m pregnant or breastfeeding'],
    ['professional_support', 'I need professional nutrition support'],
    ['prefer_not', 'Prefer not to answer'],
  ]],
  ['dietType', 'Diet preference', [['veg', 'Vegetarian'], ['eggetarian', 'Eggetarian'], ['non_veg', 'Non-vegetarian'], ['vegan', 'Vegan'], ['mixed','Mixed · choose by day']]],
]

export default function Onboarding() {
  const { ready, error, profile, saveProfile } = useAccountData()
  if (!ready) return <Layout back="/" backLabel="Back">{!error && <p className="muted">Loading your profile…</p>}</Layout>
  return <OnboardingForm saved={profile} saveProfile={saveProfile} />
}

function OnboardingForm({ saved, saveProfile }) {
  const navigate = useNavigate()
  const [params]=useSearchParams()
  const restart=params.get('restart')==='training'
  const [form, setForm] = useState({
    goal: saved?.goal || '', experience: saved?.experience || '', days: saved?.days || '', equipment: saved?.equipment || '',
    ...Object.fromEntries([...DETAILS, ...OPTIONS].map(([key]) => [key, saved?.[key] ?? ''])),
    ...(restart ? {goal:'',experience:'',days:'',equipment:''} : {}),
    sessionMinutes:saved?.sessionMinutes ?? 45,
    mealsPerDay:saved?.mealsPerDay ?? 3,
    nutritionMode:saved?.nutritionMode ?? (saved?.age?'estimate':'later'),
    sex: saved?.sex ?? (saved?.age ? 'skip' : ''),
    allergies: saved?.allergies ?? '', cuisine: saved?.cuisine ?? '',
    bodyweight: saved?.bodyweight || '', unit: saved?.unit || 'kg', injuries: saved?.injuries || '',
  })
  const [canonicalWeight,setCanonicalWeight]=useState(saved?.bodyweightKg ?? null)
  const [errors, setErrors] = useState({})
  const [saveError, setSaveError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const bodyweight = Number(form.bodyweight)
  const bodyweightKg = canonicalWeight ?? (form.unit === 'lbs' ? bodyweight / 2.205 : bodyweight)
  const validWeight = Number.isFinite(bodyweightKg) && bodyweightKg >= 20 && bodyweightKg <= 400
  const answered = QUESTIONS.filter(question => form[question.key]).length + Number(validWeight)

  async function submit(event) {
    event.preventDefault()
    const errs = {}
    QUESTIONS.forEach(q => { if (!form[q.key]) errs[q.key] = true })
    if (!validWeight) errs.bodyweight = true
    if((form.nutritionMode==='estimate' || form.heightCm!=='') && (Number(form.heightCm)<80 || Number(form.heightCm)>250)) errs.height=true
    setErrors(errs)
    if (Object.keys(errs).length) return
    setSaveError('')
    setSaving(true)
    try {
      await saveProfile({
        ...form, bodyweight, bodyweightKg, split: SPLITS[form.days].name,
        ...Object.fromEntries(DETAILS.map(([key]) => [key, form[key] === '' ? null : Number(form[key])])),
        ...Object.fromEntries(OPTIONS.map(([key])=>[key,form[key] || null])),
        sex: form.sex === 'skip' ? null : form.sex || null,
        planStartDate: saved?.planStartDate ?? dateKey(),
      })
      navigate('/plan')
    } catch (err) {
      setSaveError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Layout back="/" backLabel="Back">
      <div className="page-header">
        <div className="eyebrow">Set up your training</div>
        <h1>{saved?'Edit your profile':'Build your first plan'}</h1>
        <p className="muted">Tell us what you want to work toward and how often you can train.</p>
        <div className="answer-progress">
          <p className="mono-label">{answered} of 5 training answers</p>
          <div className="track" role="progressbar" aria-label="Training answers" aria-valuenow={answered} aria-valuemin={0} aria-valuemax={5}>
            <div className="fill" style={{ width: `${answered * 20}%` }} />
          </div>
        </div>
      </div>

      <form onSubmit={submit}>
          {QUESTIONS.map(q => (
            <div className="question" key={q.key}>
              <h2>{q.title}</h2>
              <p className="hint">{q.hint}</p>
              <div className="radio-group">
                {q.opts.map(([v, t, d]) => (
                  <button type="button" key={v} aria-pressed={form[q.key] === v} className={'radio-card' + (form[q.key] === v ? ' selected' : '')} onClick={() => set(q.key, v)}>
                    <span className="radio-title">{t}</span><span className="radio-desc">{d}</span>
                  </button>
                ))}
              </div>
              {q.key==='days' && SPLITS[form.days] && <p className="hint" aria-live="polite">
                {SPLITS[form.days].schedule.map((name,i)=>DAYS[i]+' '+name).join(' · ')}
              </p>}
              {errors[q.key] && <div className="error">Pick one to continue.</div>}
            </div>
          ))}

          <div className="question">
            <h2>What's your current bodyweight?</h2>
            <p className="hint">Used to calculate your calorie and protein targets. Nobody else sees this.</p>
            <div className="input-row">
              <input className="input-field" type="number" step="any" aria-label="Bodyweight" inputMode="decimal" placeholder="75" value={form.bodyweight} onChange={e => {setCanonicalWeight(null);set('bodyweight',e.target.value)}} />
              <div className="unit-toggle">
                {['kg', 'lbs'].map(u => <button type="button" key={u} className={form.unit === u ? 'on' : ''} onClick={()=>{
                  if(form.unit!==u){
                    setCanonicalWeight(bodyweightKg)
                    setForm(f=>({...f,unit:u,bodyweight:f.bodyweight ? Number((u==='kg'?bodyweightKg:bodyweightKg*2.205).toFixed(2)) : ''}))
                  }
                }}>{u}</button>)}
              </div>
            </div>
            {errors.bodyweight && <div className="error">Enter a bodyweight from 20 to 400 kg (44.1 to 882 lbs).</div>}
          </div>

          <div className="question">
            <h2>Which areas should your plan avoid? <span className="badge">Optional</span></h2>
            <p className="hint">Select areas to limit in your generated plan. An unlisted restriction pauses generation for review.</p>
            <ChoiceList label="Areas to avoid" options={['Knee','Hip','Ankle','Lower back','Shoulder','Wrist','Elbow','Neck','Other (medical review needed)']} value={form.injuries} onChange={v=>set('injuries',v)}/>
          </div>

          <section className="question" aria-labelledby="nutrition-profile-heading">
            <h2 id="nutrition-profile-heading">Nutrition and preferences</h2>
            <p className="hint">LiftStreak uses these answers to estimate targets for eligible adults. For guidance specific to your health, speak with a qualified healthcare professional.</p>
            <div className="profile-fields">
              <label>Nutrition setup<select value={form.nutritionMode} onChange={e=>set('nutritionMode',e.target.value)}>
                <option value="estimate">Estimate my targets</option><option value="log">Just log food</option><option value="later">Decide later</option>
              </select></label>
              <HeightField required={form.nutritionMode==='estimate'} value={form.heightCm} onChange={v=>set('heightCm',v)}/>
                {errors.height && <p role="alert">Enter a height between 80 and 250 cm.</p>}
              {DETAILS.filter(([key])=>key!=='heightCm' && (key==='sessionMinutes' || form.nutritionMode==='estimate')).map(([key, label, min, max, step = '1']) => (
                <label key={key}>{label}
                  <input className="search-input" type="number" min={min} max={max} step={step}
                    required={key !== 'bodyFatPercent'} value={form[key]} onChange={e => set(key, e.target.value)} />
                </label>
              ))}
              {form.nutritionMode==='estimate' && OPTIONS.map(([key, label, choices]) => (
                <label key={key}>{label}
                  <select className="search-input" required value={form[key]} onChange={e => set(key, e.target.value)}>
                    <option value="">Choose one</option>
                    {choices.map(([value, caption]) => <option key={value} value={value}>{caption}</option>)}
                  </select>
                </label>
              ))}
              {form.nutritionMode==='estimate' && form.sex==='skip' && <p className="hint">You can still log food. Calorie targets need a sex selection for the estimate.</p>}
              <ChoiceList searchable label="Food allergies" options={allergyOptions} value={form.allergies} onChange={v=>set('allergies',v)}/>
              <label>Preferred cuisine (optional)
                <input className="search-input" maxLength={100} value={form.cuisine} onChange={e => set('cuisine', e.target.value)} />
              </label>
            </div>
          </section>
          {saveError && <p className="error" role="alert">{saveError}</p>}
          <button className="btn-primary" disabled={saving} type="submit">{saving ? 'Saving…' : (saved?'Save profile':'Build my plan')}</button>
      </form>
    </Layout>
  )
}
