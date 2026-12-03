import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import Layout from '../components/Layout.jsx'
import { useAuth } from '../lib/AuthProvider.jsx'
import { api } from '../lib/api.js'
import { clearOffline } from '../lib/offlineWorkout.js'
import { returnDestination } from '../lib/routes.js'

export default function Privacy() {
  const { user, logout, acceptPrivacy } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [password,setPassword] = useState('')
  const [message,setMessage] = useState('')
  const [busy,setBusy] = useState(false)
  const [accepting,setAccepting] = useState(false)
  async function consent() {
    setAccepting(true)
    setMessage('')
    try {
      await acceptPrivacy()
      navigate(returnDestination(params.get('returnTo')), { replace: true })
    } catch (err) { setMessage(err.message) }
    finally { setAccepting(false) }
  }
  async function remove(event) {
    event.preventDefault()
    if (!window.confirm('Permanently delete your LiftStreak account and saved data?')) return
    setBusy(true)
    try {
      await api('DELETE','/privacy',{password})
      await clearOffline(user.id)
      await logout()
      setMessage('Account deleted.')
    } catch (err) { setMessage(err.message) }
    finally { setPassword(''); setBusy(false) }
  }
  async function download() {
    try {
      const account = await api('GET','/privacy/export')
      const url = URL.createObjectURL(new Blob([JSON.stringify(account,null,2)],{type:'application/json'}))
      const link = document.createElement('a')
      link.href = url
      link.download = 'liftstreak-account.json'
      link.click()
      setMessage('Your account download has started.')
      setTimeout(() => URL.revokeObjectURL(url),1000)
    } catch (err) { setMessage(err.message) }
  }
  return <Layout><h1>Privacy and account</h1>
    <p>LiftStreak stores your email for login and password recovery. Your profile, body measurements, meals, workouts and Coach chats support your plans and progress. Guest records stay in this browser.</p>
    <p>Vercel hosts the app, Neon stores account records and Brevo delivers reset emails. When AI is enabled, Coach sends your question and relevant training or nutrition records to the configured AI provider.</p>
    <p>Workout sets saved offline stay on this device until they sync. Use your own browser for private training. Account deletion removes live records. Encrypted backup copies expire under the backup retention schedule.</p>
    {user?.privacyConsentAt === null && <button className="btn-primary" disabled={accepting} onClick={consent}>
      {accepting ? 'Saving your preference…' : 'I agree to this use of my data'}
    </button>}
    {user && <section><h2>Your account data</h2><button className="btn-ghost" onClick={download}>Download my data</button>
      <form onSubmit={remove}><label htmlFor="delete-password">Current password</label>
        <input className="search-input" id="delete-password" type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/>
        <button className="btn-ghost is-destructive" disabled={busy}>Delete my account</button></form></section>}
    <p role="status">{message}</p></Layout>
}
