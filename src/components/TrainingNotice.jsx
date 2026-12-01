import { useEffect,useState } from 'react'
import { Link } from 'react-router-dom'
import { useAccountData } from '../lib/accountData.jsx'
import { dateKey } from '../lib/storage.js'
import { reminderClock } from '../lib/trainingCheckin.js'

export default function TrainingNotice(){
  const {data,profile,ready,favourites}=useAccountData()
  const [review,setReview]=useState(null)
  const [now,setNow]=useState(()=>new Date())
  useEffect(()=>{
    if(!ready || !profile)return
    let active=true,lastDate='',savedZone='',lastZoneDate='',generation=0
    const zone=Intl.DateTimeFormat().resolvedOptions().timeZone
    const refresh=async()=>{
      const current=++generation,instant=new Date()
      lastDate=dateKey(instant);lastZoneDate=reminderClock(savedZone || zone,instant).date
      try{
        const plan=await data.getPlan(profile,favourites)
        const next=await data.coaching(lastDate,zone,plan)
        if(active && generation===current){
          savedZone=next.settings.zone;lastZoneDate=reminderClock(savedZone).date
          setReview(next);setNow(new Date())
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
  },[data,profile,ready,favourites])
  if(!review)return null
  const clock=reminderClock(review.settings.zone,now)
  const due=review.notification && !review.notification.dismissed && review.notification.date===clock.date && clock.minute>=review.minute
  if(!review.offer && !due)return null
  return <aside className="training-notice"><Link to="/plan">{due?'Training reminder · Open Plan':'Missed a workout? Review this week’s options'}</Link></aside>
}
