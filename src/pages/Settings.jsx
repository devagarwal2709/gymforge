import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Layout from '../components/Layout.jsx'
import { useAccountData } from '../lib/accountData.jsx'
import { dateKey } from '../lib/storage.js'
import { weekStart } from '../lib/dietPlan.js'

export default function Settings() {
  const {ready,profile,data,resetNutrition}=useAccountData()
  const [message,setMessage]=useState('')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  async function reset(question, action, success){
    if(!window.confirm(question))return
    setBusy(true);setError('');setMessage('')
    try {await action();setMessage(success)}
    catch(err){setError(err.message)}finally{setBusy(false)}
  }
  const navigate=useNavigate()
  const today=dateKey()
  return <Layout><h1>Settings</h1><div className="settings-grid">
    <section className="card"><h2>Profile and preferences</h2>
      <div className="btn-row">
        <Link className="btn-primary" to="/onboarding">Training preferences</Link>
        <Link className="btn-ghost" to="/onboarding?setup=nutrition">Nutrition preferences</Link>
      </div>
      {profile && <button className="btn-ghost" onClick={()=>{
        if(window.confirm('Start your training questions again? Your current plan stays active until you save the replacement answers.'))
          navigate('/onboarding?restart=training')
      }}>Redo training answers</button>}</section>
    <section className="card stack"><h2>Nutrition</h2>
      <button className="btn-ghost" disabled={!ready || busy} onClick={()=>reset('Clear the meal suggestions and swaps for the week of '+weekStart(today)+'? Logged food stays in your diary.',
        ()=>data.resetMealPlan(today),'This week’s meal plan was cleared.')}>Reset this week’s meal plan</button>
      <button className="btn-ghost" disabled={!profile || busy} onClick={()=>reset('Clear nutrition targets, meal preferences and activity answers? Your food diary, measurements, allergies and health restrictions stay saved.',
        resetNutrition,
        'Nutrition setup reset. Choose Nutrition preferences to start again.')}>Reset nutrition setup</button></section>
    <section className="card"><h2>Reminders</h2><Link to="/plan?reminders=1">Edit training reminders</Link></section>
    <section className="card stack"><h2>Workouts and measurements</h2>
      <Link to="/history">Edit or reset a dated workout</Link><Link to="/body-progress">Edit or delete a dated body entry</Link></section>
    {message && <p role="status">{message}</p>}{error && <p role="alert">{error}</p>}
  </div></Layout>
}
