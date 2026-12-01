import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAccountData } from '../lib/accountData.jsx'
import MakeupChoices from './MakeupChoices.jsx'
import ReminderEditor from './ReminderEditor.jsx'
import { reminderClock } from '../lib/trainingCheckin.js'
import { UpcomingWorkoutMove, UsualTrainingDays } from './TrainingScheduleEditor.jsx'

export default function TrainingReview({ today, plan, onPlanChange }) {
  const { data, profile } = useAccountData()
  const navigate = useNavigate()
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const [review, setReview] = useState(null)
  const [error, setError] = useState('')
  const [notice,setNotice]=useState('')
  const [busy, setBusy] = useState(false)
  const [retry, setRetry] = useState(0)
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    let active = true
    data.coaching(today, zone, plan).then(r => { if (active) setReview(r) }).catch(err => { if (active) setError(err.message) })
    return () => { active = false }
  }, [data, today, plan, zone, retry])
  useEffect(() => {
    if (!review?.enabled) return
    const tick = () => setNow(new Date())
    tick()
    const timer = setInterval(tick, 30000)
    return () => clearInterval(timer)
  }, [review?.enabled])
  useEffect(()=>{
    const refresh=()=>setRetry(n=>n+1)
    window.addEventListener('focus',refresh)
    return ()=>window.removeEventListener('focus',refresh)
  },[])
  const reminderDate=review?.settings && reminderClock(review.settings.zone,now).date
  useEffect(()=>{ if(reminderDate)setRetry(n=>n+1) },[reminderDate])
  async function act(action, date, details) {
    setBusy(true); setError('')
    try {
      setReview(await data.coachAction(today, zone, plan, action, date, details))
      setNotice(action==='disable'?'Reminders turned off.':'Changes saved.')
      if(['apply','undo','moveUpcoming'].includes(action))onPlanChange()
      if (action === 'recovery') navigate('/workout')
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  const loaded=Boolean(review)
  useEffect(()=>{
    if(loaded && window.location.hash.includes('reminders=1'))
      document.querySelector('.reminder-editor')?.scrollIntoView({block:'center'})
  },[loaded])
  const notification = review?.notification
  return <section className="card training-review"><h2>Training check-in</h2>
    {error && <p role="alert" className="error">{error} <button onClick={() => { setError(''); setRetry(n => n + 1) }}>Retry</button></p>}
    {!review ? !error && <p role="status">Loading training history…</p> : <>
      <div className="hairline-grid two"><div><strong>{review.planned ? Math.round(100 * review.completed / review.planned) + '%' : '—'}</strong>
        <p>Last 14 days · {review.completed}/{review.planned} planned sessions complete</p></div>
        <div><strong>{review.streak} sessions</strong><p>Current training streak · rest days are free</p></div></div>
      {review.freezeDate && <button className="btn-ghost" disabled={busy} onClick={() => act('freeze', review.freezeDate)}>Use this week’s streak freeze for {review.freezeDate}</button>}
      <MakeupChoices review={review} busy={busy} act={act}/>
      <UsualTrainingDays key={profile.days} profile={profile}/>
      <UpcomingWorkoutMove options={review.upcoming ?? []} busy={busy} act={act}/>
      {notice && <p role="status">{notice}</p>}
      {review.recovery && !review.offer && <div><h3>Ease back in</h3><p>Your last two scheduled sessions were missed. Today you can do one easy set of each of up to two lifts.</p>
        <button className="btn-primary" disabled={busy} onClick={() => act('recovery')}>Start easy return</button></div>}
      <details><summary>Weekly review · week of {review.weekly.start}</summary>
        <p>{review.weekly.wins} completed · {review.weekly.misses} missed.</p>
        <p>{review.weekly.misses ? 'Choose a time for your next scheduled session.' : review.weekly.wins ? 'Keep the training times that worked last week.' : 'Start with the next session on your plan.'}</p></details>
      {review.plateau && <p><strong>Lift check-in</strong> · {review.plateau.slug.replaceAll('_',' ')} had the same best set in three logged sessions ({review.plateau.kg} kg × {review.plateau.reps}). Review the logs before changing the load.</p>}
      <ReminderEditor review={review} busy={busy} act={act}/>
      {notification && notification.date===reminderDate && !notification.dismissed && reminderClock(review.settings.zone,now).minute >= notification.minute &&
        <p role="status">Your planned workout is ready. <button className="amber-link" disabled={busy} onClick={() => act('dismiss')}>Dismiss reminder</button></p>}
    </>}
  </section>
}
