function cell(value) {
  if (value == null) return '""'
  if (typeof value === 'number') return String(value)
  const text = String(value)
  // Spreadsheet apps can interpret user-entered workout names as formulas.
  const safe = /^[\s\u0000-\u001f]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text) ? "'" + text : text
  return '"' + safe.replaceAll('"', '""') + '"'
}

export function progressCsv(workouts, measurements) {
  const header = ['Date', 'Record type', 'Workout', 'Status', 'Exercise', 'Set', 'Reps', 'Load (kg)', 'Effort (RPE)', 'Time (seconds)',
    'Distance (km)', 'Bodyweight (kg)', 'Waist (cm)', 'Body fat (%)']
  const rows = workouts.flatMap(day => {
    const base = [day.date, day.custom ? 'Custom workout' : 'Scheduled workout', day.name, day.status]
    if (!day.lifts.length) return [base]
    return day.lifts.flatMap(lift => lift.sets.map(set =>
      [...base, lift.name, set.setNumber, set.reps, set.weightKg, set.rpe, set.seconds, set.distanceKm]))
  })
  for (const row of measurements) {
    if ([row.weightKg, row.waistCm, row.bodyFatPct].every(value => value == null)) continue
    rows.push([row.date, 'Body measurement', ...Array(9).fill(null), row.weightKg, row.waistCm, row.bodyFatPct])
  }
  rows.sort((a, b) => b[0].localeCompare(a[0]))
  return [header, ...rows].map(row => header.map((_, index) => cell(row[index])).join(',')).join('\r\n')
}

export function downloadProgressCsv(workouts, measurements, from, to) {
  const url = URL.createObjectURL(new Blob(['\ufeff', progressCsv(workouts, measurements)], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'liftstreak-progress-' + from + '-to-' + to + '.csv'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
