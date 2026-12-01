import { adaptiveEstimate, measures, shiftDate } from './bodyProgress.js'
import { guestMeals } from './mealData.js'

const prefix = 'gf_body_'
export function browserMetrics() {
  return Object.keys(localStorage).filter(k => /^gf_body_\d{4}-\d{2}-\d{2}$/.test(k)).sort()
    .map(key => ({ ...JSON.parse(localStorage.getItem(key)), date: key.slice(prefix.length) }))
}
export const guestBody = {
  async measurements(from, to) {
    return browserMetrics().filter(row => row.date >= from && row.date <= to)
  },
  async progress(today) {
    const rows = browserMetrics().filter(r => r.date <= today)
    const days = rows.filter(r => r.intakeComplete && r.date >= shiftDate(today, -21) && r.date < today)
    const diaries = await Promise.all(days.map(r => guestMeals.diary(r.date)))
    const profile = JSON.parse(localStorage.getItem('gf_profile'))
    return { rows, estimate: adaptiveEstimate(profile, rows, diaries.flatMap(d => d.entries), today) }
  },
  async saveMetric(row) {
    if (!row.intakeComplete && Object.keys(measures).every(key => row[key] == null)) localStorage.removeItem(prefix + row.date)
    else localStorage.setItem(prefix + row.date, JSON.stringify(row))
  },
  async changeTarget(today, reset) {
    const profile = JSON.parse(localStorage.getItem('gf_profile'))
    const maintenance = reset ? null : (await guestBody.progress(today)).estimate.maintenance
    if (!profile || maintenance === undefined) throw new Error('More complete records are needed.')
    localStorage.setItem('gf_profile', JSON.stringify({ ...profile, adaptiveMaintenance: maintenance }))
  },
}
