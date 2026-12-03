const full = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
const short = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' })
const weekday = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'short' })

export function validDateKey(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value ?? '') && Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
}

export function displayDate(key, style = 'full') {
  const date = new Date(key + 'T12:00:00')
  if (Number.isNaN(date.getTime())) return key
  return (style === 'short' ? short : style === 'weekday' ? weekday : full).format(date)
}
