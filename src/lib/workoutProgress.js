import { legacyWorkout } from './workoutPlan.js'

const DAY_MS = 86_400_000
const dateDays = date => Date.parse(date + 'T00:00:00Z') / DAY_MS
const roundLoad = weight => Math.round(weight * 4) / 4
export const progressWindow = date => new Date((dateDays(date) - 84) * DAY_MS).toISOString().slice(0, 10)

export function bestRepsByLoad(records) {
  const byExercise = Object.create(null)
  for (const { exerciseSlug, weightKg, reps } of records) {
    const count = Number.isInteger(reps) && reps > 0 ? reps : 0
    if (weightKg === null && count === 0) continue
    const loads = byExercise[exerciseSlug] ??= {}
    const load = String(weightKg)
    loads[load] = Math.max(loads[load] ?? 0, count)
  }
  return byExercise
}

export function personalRecords(sets, previous = {}) {
  const byLoad = { ...previous }
  let heaviest = Object.keys(byLoad).reduce((best, load) => load === 'null' ? best : Math.max(best, Number(load)), -1)
  return sets.map(({ done, weight, reps }) => {
    if (!done || !Number.isInteger(reps) || reps < 1) return ''
    const load = String(weight)
    const best = byLoad[load]
    const heavier = weight !== null && weight > heaviest
    const result = heavier && heaviest >= 0 ? 'Weight PR' : best && reps > best ? 'Rep PR' : ''
    if (heavier) heaviest = weight
    byLoad[load] = Math.max(best ?? 0, reps)
    return result
  })
}

function attempt(session, slug) {
  const planned = (session.prescription ?? legacyWorkout).exercises.find(exercise => exercise.id === slug)
  const sets = session.sets.filter(set => set.exerciseSlug === slug && set.done && set.weightKg > 0)
  if (session.prescription?.makeupFrom || !planned || planned.timed || planned.swapAdjusted || !sets.length) return null
  const weight = Math.min(...sets.map(set => set.weightKg))
  const complete = !session.prescription?.shortened && sets.length === planned.sets &&
    sets.every(set => set.weightKg === weight && Number.isInteger(set.reps) && set.setNumber <= planned.sets)
  const top = Number(planned.repRange?.match(/\d+$/)?.[0] ?? planned.reps)
  const reachedTop = complete && sets.every(set => set.reps >= top)
  const highEffort = sets.some(set => set.rpe > 8)
  return {
    date: session.date, weight,
    missed: complete && sets.some(set => set.reps < planned.reps),
    advance: reachedTop && !highEffort,
    highEffort: reachedTop && highEffort,
  }
}

function suggestion(last, previous, before, planStartDate) {
  if (!last) return null
  const planDays = dateDays(before) - dateDays(planStartDate)
  const scheduled = planDays >= 35 && planDays % 42 >= 35
  const sameDeloadWeek = scheduled && dateDays(before) - dateDays(last.date) <= planDays % 42 - 35
  if (sameDeloadWeek) {
    return { kind: 'deload', weightKg: last.weight, reason: 'This is a scheduled lighter week. Stay at the last load if it felt manageable.' }
  }
  const stalled = last.missed && previous?.missed && previous.weight === last.weight
  if (scheduled || stalled) {
    const reduced = roundLoad(last.weight * 0.9)
    return {
      kind: 'deload', weightKg: reduced > 0 && reduced < last.weight ? reduced : last.weight * 0.9,
      reason: scheduled ? 'Your plan schedules a lighter session every sixth week.' :
        'You fell short of the rep target twice at this weight. Try a lighter session.',
    }
  }
  if (last.advance) {
    const increment = Math.min(2.5, Math.max(0.25, roundLoad(last.weight * 0.025)))
    return {
      kind: 'increase', weightKg: Number((last.weight + increment).toFixed(3)),
      reason: 'You reached the top of the rep range on every set last time. If you have a small enough weight increase, try it at the bottom of the range.',
    }
  }
  return {
    kind: 'repeat', weightKg: last.weight,
    reason: last.highEffort ? 'You hit the rep target at high effort. Repeat this weight before adding load.' :
      'Start with your last working weight. Build toward the top of the rep range before adding load.',
  }
}

export function workoutProgress(slugs, sessions, records, before, planStartDate, custom = []) {
  const ordered = sessions.filter(session => !session.skipped && session.date < before)
    .sort((a, b) => b.date.localeCompare(a.date))
  const previous = bestRepsByLoad(records)
  const bests = new Map()
  for (const set of records) {
    const best = bests.get(set.exerciseSlug) ?? {}
    for (const [key, field] of [['weight', 'weightKg'], ['reps', 'reps'], ['seconds', 'seconds'], ['distance', 'distanceKm']]) {
      if (Number.isFinite(set[field]) && (best[key] === undefined || set[field] > best[key])) best[key] = set[field]
    }
    bests.set(set.exerciseSlug, best)
  }
  const recent = [...ordered, ...custom].sort((a, b) => b.date.localeCompare(a.date))
  return Object.fromEntries(slugs.map(slug => {
    const efforts = ordered.map(session => attempt(session, slug)).filter(Boolean)
    const lastSession = recent.find(session => session.sets.some(set => set.exerciseSlug === slug && set.done && set.reps > 0))
    const last = lastSession?.sets.filter(set => set.exerciseSlug === slug && set.done && set.reps > 0)
      .sort((a, b) => b.setNumber - a.setNumber)[0]
    return [slug, { suggestion: suggestion(efforts[0], efforts[1], before, planStartDate), previous: previous[slug] ?? {},
      suggestionBasis: efforts[0] ? { date: efforts[0].date, weight: efforts[0].weight } : null,
      lastSet: last ? { reps: last.reps, weight: last.weightKg, rpe: last.rpe ?? null, date: lastSession.date, setNumber: last.setNumber } : null,
      bests: bests.get(slug) ?? {} }]
  }))
}
