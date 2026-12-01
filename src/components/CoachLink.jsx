import { Link } from 'react-router-dom'

export default function CoachLink({ kind, slug, date, children }) {
  const params = new URLSearchParams({ context: kind, date, ...(slug ? { exercise: slug } : {}) })
  return <Link className="amber-link small coach-context-link" to={'/coach?' + params}>{children}</Link>
}
