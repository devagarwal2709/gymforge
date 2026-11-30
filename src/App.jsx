import { Component, lazy, Suspense, useLayoutEffect } from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from './lib/AuthProvider.jsx'
import Privacy from './pages/Privacy.jsx'
import Home from './pages/Home.jsx'
import Onboarding from './pages/Onboarding.jsx'
import Plan from './pages/Plan.jsx'
import Workout from './pages/Workout.jsx'
import Exercise from './pages/Exercise.jsx'
import Nutrition from './pages/Nutrition.jsx'
import Auth from './pages/Auth.jsx'
import Exercises from './pages/Exercises.jsx'
import Coach from './pages/Coach.jsx'

const BodyProgress = lazy(() => import('./pages/BodyProgress.jsx'))
const History = lazy(() => import('./pages/History.jsx'))

// Scroll to top on every page change
function ScrollTop() {
  const { pathname } = useLocation()
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

// If a page crashes, show the error instead of a blank screen
class Boundary extends Component {
  state = { error: null }
  static getDerivedStateFromError(error) { return { error } }
  componentDidCatch(error, info) { console.error(error, info) }
  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 24, color: '#F0EFED', fontFamily: 'monospace' }}>
          <h2>Something broke on this page</h2>
          <pre style={{ whiteSpace: 'pre-wrap', color: '#E05A5A', margin: '16px 0' }}>
            {String(this.state.error?.stack || this.state.error)}
          </pre>
          <a href="#/" onClick={() => window.location.reload()} style={{ color: '#F5A623' }}>Reload</a>
        </div>
      )
    }
    return this.props.children
  }
}

export default function App() {
  const { pathname } = useLocation()
  const { user } = useAuth()
  if (user?.privacyConsentAt === null && pathname !== '/privacy') return <Navigate to="/privacy" replace />
  return (
    <>
      <ScrollTop />
      <Boundary key={pathname}>
        <Routes>
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/" element={<Home />} />
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="/plan" element={<Plan />} />
          <Route path="/body-progress" element={<Suspense fallback={<p role="status">Loading progress…</p>}><BodyProgress /></Suspense>} />
          <Route path="/history" element={<Suspense fallback={<p role="status">Loading history…</p>}><History /></Suspense>} />
          <Route path="/workout" element={<Workout />} />
          <Route path="/exercises" element={<Exercises />} />
          <Route path="/exercises/:slug" element={<Exercise />} />
          <Route path="/nutrition" element={<Nutrition />} />
          <Route path="/coach" element={<Coach />} />
          <Route path="/login" element={<Auth key="login" mode="login" />} />
          <Route path="/register" element={<Auth key="register" mode="register" />} />
          <Route path="/forgot-password" element={<Auth key="forgot" mode="forgot" />} />
          <Route path="/reset-password" element={<Auth key="reset" mode="reset" />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Boundary>
    </>
  )
}