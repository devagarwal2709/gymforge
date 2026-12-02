import { DAYS } from '../data.js'
import { mondayOf } from '../lib/behaviour.js'
import { shiftDate } from '../lib/bodyProgress.js'

export default function TrainingWeek({ days, today, history }) {
  const monday = mondayOf(today)
  const logged = new Map(history?.map(row => [row.date, row]))
  const week = days.map(day => {
    const date = shiftDate(monday, day.index)
    const row = logged.get(date)
    const scheduled = day.exercises.length > 0
    const status = row?.completed ? 'Complete' : row?.skipped || day.change === 'Skipped' ? 'Skipped'
      : day.change || (scheduled ? 'Planned' : 'Rest')
    return { ...day, date, scheduled, status }
  })
  const planned = week.filter(day => day.scheduled || day.status === 'Skipped')
  const completed = planned.filter(day => day.status === 'Complete').length
  return <>
    {history && planned.length > 0 && <p className="training-week-summary">
      <strong>{completed} of {planned.length}</strong> planned workouts complete
    </p>}
    <ol className="training-week">
      {week.map(day => <li key={day.date} aria-current={day.date === today ? 'date' : undefined}
        className={day.status === 'Complete' ? 'week-day-complete' : undefined}>
        <span className="week-day-label">{DAYS[day.index]}{day.date === today && <span className="week-today">Today</span>}</span>
        <span className="week-day-name">{day.scheduled ? day.name : day.status === 'Complete' ? 'Workout' : day.status}</span>
        {(day.scheduled || day.status === 'Complete') && <small>{day.status}</small>}
      </li>)}
    </ol>
  </>
}
