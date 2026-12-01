import { useEffect,useState } from 'react'
import { Link } from 'react-router-dom'
import { useAccountData } from '../lib/accountData.jsx'
import { dateKey } from '../lib/storage.js'
import { reminderClock, reminderDue } from '../lib/trainingCheckin.js'
import { hasTrainingProfile, scheduledWorkout } from '../lib/workoutPlan.js'
import { useBrowserReminders } from '../lib/useBrowserReminders.js'

export default function TrainingNotice(){
  const {data,profile,ready,favourites}=useAccountData()
  const [review,setReview]=useState(null)
  const [plan, setPlan] = useState(null)
  const [now,setNow]=useState(()=>new Date())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const due = reminderDue(review, now)
  const path = scheduledWorkout(plan, dateKey(now)) ? '/workout' : '/workout?mode=custom'
  useBrowserReminders(review?.notification, due, path)
  useEffect(()=>{
    if(!ready)return
    let active=true,lastDate='',savedZone='',lastZoneDate='',generation=0
    const refresh=async()=>{
      const current=++generation,instant=new Date()
      lastDate=dateKey(instant);lastZoneDate=reminderClock(savedZone || zone,instant).date
      try{
        const plan=hasTrainingProfile(profile) ? await data.getPlan(profile,favourites) : null
        const next=await data.coaching(lastDate,zone,plan)
        if(active && generation===current){
          savedZone=next.settings.zone;lastZoneDate=reminderClock(savedZone).date
          setPlan(plan);setReview(next);setNow(new Date())
        }
      }catch{if(active && generation===current)setReview(null)}
    }
    refresh()
    const interval=setInterval(()=>{
      const instant=new Date()
      if(dateKey(instant)!==lastDate || reminderClock(savedZone || zone,instant).date!==lastZoneDate)refresh()
      else setNow(instant)
    },30000)
    window.addEventListener('focus',refresh)
    return ()=>{active=false;clearInterval(interval);window.removeEventListener('focus',refresh)}
  },[data,profile,ready,favourites,zone])
  if(!review)return null
  if(!review.offer && !due)return null
  async function snooze() {
    setBusy(true)
    setError('')
    try { setReview(await data.coachAction(dateKey(), zone, plan, 'snooze')) }
    catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  return <aside className="training-notice">
    <Link to={due ? path : '/plan'}>
      {due ? 'Training reminder · Open workout' : 'Missed a workout? Review this week’s options'}
    </Link>
    {due && <button type="button" className="btn-ghost sm" disabled={busy} onClick={snooze}>Snooze 30 min</button>}
    {error && <span role="alert">{error}</span>}
  </aside>
}
