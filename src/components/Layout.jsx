import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { useAuth } from '../lib/AuthProvider.jsx'
import { useAccountData } from '../lib/accountData.jsx'
import Modal from './Modal.jsx'

const LINKS = [['/plan', 'Plan'], ['/workout', 'Workout'], ['/history', 'History'], ['/exercises', 'Exercises'], ['/nutrition', 'Nutrition'], ['/coach', 'Coach']]

export default function Layout({ back, backLabel, right, pageClass = '', children }) {
  const { user, logout } = useAuth()
  const { data, error, reload, notice, pendingImport, decideImport, importBusy, importError } = useAccountData()
  const [confirming, setConfirming] = useState(false)

  const doLogout = async () => {
    setConfirming(false)
    await logout()
  }

  return (
    <>
      <a className="skip-content" href="#main-content" onClick={e => { e.preventDefault(); document.getElementById('main-content')?.focus() }}>Skip to content</a>
      <nav className="site-nav" aria-label="Main navigation">
        <div className="site-bar">
          <Link to="/" className="logo site-brand"><i className="brand-mark" aria-hidden="true" />Gym<span>Forge</span></Link>
          <div className="site-links">
            {LINKS.map(([to, label]) => <NavLink key={to} to={to}>{label}</NavLink>)}
          </div>
          <div className="site-account">
            {user
              ? <button className="account-link" onClick={() => setConfirming(true)} title={user.email}>Log out</button>
              : <Link to="/login" className="account-link">Log in <span aria-hidden="true">↗</span></Link>}
          </div>
        </div>
      </nav>
      <main id="main-content" tabIndex={-1} className={`page ${pageClass}`}>
        {(back || right) && <div className="page-tools">
          {back && <Link to={back} className="nav-back">← {backLabel}</Link>}
          {right}
        </div>}
        {error && <p className="error" role="alert">{error} <button className="amber-link" onClick={reload}>Try again</button></p>}
        {notice && <p className="notice" role="status">{notice}</p>}
        {data.discardPending && /Sync needs attention|Sync pending/i.test(notice) && <button className="btn-ghost" onClick={async () => {
          if (window.confirm('Discard all unsynced sets for this account on this device and reload your saved workout?')) {
            await data.discardPending()
            window.location.reload()
          }
        }}>Discard unsynced sets</button>}
        {children}
      </main>
      <footer className="site-footer">
        <div className="site-bar">
          <Link to="/" className="logo site-brand"><i className="brand-mark" aria-hidden="true" />Gym<span>Forge</span></Link>
          <Link to="/privacy" className="nav-link">Privacy and account</Link>
          <Link to="/exercises" className="nav-link">Exercise library <span aria-hidden="true">↗</span></Link>
        </div>
      </footer>

      <Modal open={confirming} titleId="logout-title" onClose={() => setConfirming(false)}>
        <h3 className="lg" id="logout-title">Log out?</h3>
        <p className="muted small">You'll need to log in again to get back to your account.</p>
        <div className="btn-row">
          <button className="btn-primary grow" onClick={doLogout}>Yes, log out</button>
          <button className="btn-ghost" onClick={() => setConfirming(false)}>Cancel</button>
        </div>
      </Modal>

      <Modal open={pendingImport} titleId="local-import-title">
        <h3 className="lg" id="local-import-title">Bring your saved data into this account?</h3>
        <p className="muted small">Copy your profile, workouts, meals, body measurements and favourites from this browser. Your browser copy stays here.</p>
        {importError && <p className="error" role="alert">{importError}</p>}
        <div className="btn-row">
          <button className="btn-primary grow" disabled={importBusy} onClick={() => decideImport('import')}>Import my data</button>
          <button className="btn-ghost" disabled={importBusy} onClick={() => decideImport('skip')}>Skip</button>
        </div>
      </Modal>
    </>
  )
}
