import { DAYS } from '../data.js'
import { shiftDate } from '../lib/bodyProgress.js'
import { monday } from '../lib/workoutHistory.js'

const shortDate = date => new Date(date + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

export default function ProgressCalendar({ from, to, days, upcoming, selected, onSelect }) {
  const byDate = new Map()
  for (const day of days) {
    const entries = byDate.get(day.date) ?? []
    entries.push(day)
    byDate.set(day.date, entries)
  }
  const weeks = []
  for (let start = monday(from); start <= to; start = shiftDate(start, 7)) {
    const dates = DAYS.map((_, index) => shiftDate(start, index))
    const active = dates.filter(date => byDate.get(date)?.some(entry => entry.lifts.length)).length
    const counts = dates.flatMap(date => byDate.get(date) ?? []).filter(entry => entry.lifts.length)
    weeks.push({ start, dates, active, counts })
  }
  return <section className="card progress-calendar" aria-labelledby="progress-calendar-title">
    <div className="between">
      <div><h2 id="progress-calendar-title">Training calendar</h2><p className="muted small">Select a date to open its workouts.</p></div>
      {selected && <button type="button" className="btn-ghost sm" onClick={() => onSelect('')}>Show all dates</button>}
    </div>
    <div className="progress-calendar-grid" aria-hidden="true">{DAYS.map(day => <span key={day}>{day}</span>)}</div>
    {weeks.map(({ start, dates, active, counts }) => <div className="progress-week" key={start}>
      <div className="progress-calendar-grid">{dates.map(date => {
        const entries = byDate.get(date) ?? []
        const plan = upcoming.get(date)
        const logged = entries.some(entry => entry.lifts.length)
        const day = Number(date.slice(8))
        if (date < from || date > to) return <span key={date} aria-hidden="true" />
        const labels = entries.map(entry => entry.custom ? 'Custom workout' : entry.status)
        if (plan) labels.push('Scheduled: ' + plan.name)
        const caption = shortDate(date) + ' · ' + (labels.join(', ') || 'No workouts')
        return entries.length || plan ? <button key={date} type="button" className={logged ? 'calendar-logged' : plan ? 'calendar-upcoming' : 'calendar-saved'}
          aria-pressed={selected === date} aria-label={caption}
          onClick={() => onSelect(selected === date ? '' : date)}>{day}<i aria-hidden="true" /></button> :
          <span className="calendar-empty" aria-label={caption} key={date}>{day}</span>
      })}</div>
      <p className="muted small">Week of {shortDate(start)} · {active} {active === 1 ? 'training day' : 'training days'} · {counts.length} {counts.length === 1 ? 'workout' : 'workouts'}</p>
    </div>)}
  </section>
}
