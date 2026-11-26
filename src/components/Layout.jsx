import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../lib/AuthProvider.jsx'
import { useAccountData } from '../lib/accountData.jsx'

// back + backLabel => "← back" link on the right. right => any custom node.
export default function Layout({ back, backLabel, right, children }) {
  const { user, logout } = useAuth()
  const { error, reload, notice, pendingImport, decideImport, importBusy, importError } = useAccountData()
  const [confirming, setConfirming] = useState(false)

  const doLogout = async () => {
    setConfirming(false)
    await logout()
  }

  return (
    <>
      <nav>
        <div className="nav-inner">
          <Link to="/" className="logo">Gym<span>Forge</span></Link>
          <div className="nav-right">
            {back ? <Link to={back} className="nav-back">← {backLabel}</Link> : right}
            {user
              ? <button className="nav-link" onClick={() => setConfirming(true)} title={user.email}>Log out</button>
              : <Link to="/login" className="nav-link">Log in</Link>}
          </div>
        </div>
      </nav>
      <main className="page">
        {error && <p className="error" role="alert">{error} <button className="amber-link" onClick={reload}>Try again</button></p>}
        {notice && <p className="notice" role="status">{notice}</p>}
        {children}
      </main>
      <footer>
        <div className="nav-inner">
          <span className="logo small">Gym<span>Forge</span></span>
          <span className="muted">Phase 3 · React</span>
        </div>
      </footer>

      <div className={'modal-overlay' + (confirming ? ' open' : '')} onClick={e => e.target === e.currentTarget && setConfirming(false)}>
        <div className="modal">
          <h3 className="lg">Log out?</h3>
          <p className="muted small">You'll need to log in again to get back to your account.</p>
          <div className="btn-row" style={{ marginTop: 20 }}>
            <button className="btn-primary grow" onClick={doLogout}>Yes, log out</button>
            <button className="btn-ghost" onClick={() => setConfirming(false)}>Cancel</button>
          </div>
        </div>
      </div>

      {pendingImport && (
        <div className="modal-overlay open">
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="local-import-title">
            <h3 className="lg" id="local-import-title">Bring your saved data into this account?</h3>
            <p className="muted small">Copy your profile, workouts and favourites from this browser. Your browser copy stays here.</p>
            {importError && <p className="error" role="alert">{importError}</p>}
            <div className="btn-row spaced">
              <button className="btn-primary grow" disabled={importBusy} onClick={() => decideImport('import')}>Import my data</button>
              <button className="btn-ghost" disabled={importBusy} onClick={() => decideImport('skip')}>Skip</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
