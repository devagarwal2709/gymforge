import { describe, expect, it } from 'vitest'
import { adjustWorkout } from './workoutAdjustments.js'
import { personalRecords, workoutProgress } from './workoutProgress.js'

const slug = 'Barbell_Squat'
const prescription = { name: 'Full Body A', exercises: [
  { id: slug, sets: 2, reps: 8, repRange: '8–12', restSeconds: 90 },
  { id: 'Barbell_Bench_Press_-_Medium_Grip', sets: 2, reps: 8, repRange: '8–12', restSeconds: 90 },
] }
const profile = { days: '3', goal: 'build_muscle', experience: 'never', equipment: 'full_gym' }
const before = '2026-11-30'
const attempt = (date, reps, { weightKg = 40, rpe = null, skipped = false } = {}) => ({
  date, prescription, skipped,
  sets: reps.map((value, index) => ({
    exerciseSlug: slug, setNumber: index + 1, done: true, reps: value, weightKg, rpe,
  })),
})
const progress = (attempts, start = '2026-11-20') =>
  workoutProgress([slug], attempts, [], before, start)[slug].suggestion

describe('progression from recorded sets', () => {
  it('suggests a small increase only when all sets reach the top of the range', () => {
    expect(progress([attempt('2026-11-27', [12, 12])])).toMatchObject({ kind: 'increase', weightKg: 41 })
    expect(progress([attempt('2026-11-27', [12])])).toMatchObject({ kind: 'repeat', weightKg: 40 })
    expect(progress([attempt('2026-11-27', [12, 11])])).toMatchObject({ kind: 'repeat', weightKg: 40 })
    expect(progress([attempt('2026-11-27', [12, 12], { rpe: 9 })]).reason).toContain('high effort')
    expect(progress([attempt('2026-11-27', [12, 12], { weightKg: null })])).toBeNull()
    const shortened = { ...attempt('2026-11-27', [12, 12]), prescription: { ...prescription, shortened: true } }
    expect(progress([shortened])).toMatchObject({ kind: 'repeat', weightKg: 40 })
  })

  it('deloads after consecutive comparable misses and holds during the scheduled lighter week', () => {
    const first = attempt('2026-11-25', [7, 8])
    const second = attempt('2026-11-27', [8, 7])
    expect(progress([first, second])).toMatchObject({ kind: 'deload', weightKg: 36 })
    expect(progress([first, attempt('2026-11-27', [7, 8], { weightKg: 45 })])).toMatchObject({ kind: 'repeat', weightKg: 45 })
    expect(progress([attempt('2026-11-22', [10, 10])], '2026-10-25')).toMatchObject({ kind: 'deload', weightKg: 36 })
    expect(progress([attempt('2026-11-29', [12, 12], { weightKg: 36 })], '2026-10-25'))
      .toMatchObject({ kind: 'deload', weightKg: 36 })
  })

  it('ignores skipped and current sessions when suggesting next loads', () => {
    const earlier = attempt('2026-11-23', [10, 10])
    const skipped = attempt('2026-11-27', [11, 11], { skipped: true, weightKg: 100 })
    expect(progress([earlier, skipped, attempt(before, [12, 12], { weightKg: 80 })]))
      .toMatchObject({ kind: 'repeat', weightKg: 40 })
  })

  it('uses prior work for weight and rep PRs and recalculates after edits', () => {
    const previous = { '40': 10, null: 8 }
    const sets = [
      { done: true, weight: 40, reps: 11 },
      { done: true, weight: 42, reps: 8 },
      { done: true, weight: 42, reps: 8 },
      { done: true, weight: null, reps: 9 },
    ]
    expect(personalRecords(sets, previous)).toEqual(['Rep PR', 'Weight PR', '', 'Rep PR'])
    expect(personalRecords([{ ...sets[0], reps: 10 }, { ...sets[1], done: false }], previous)).toEqual(['', ''])
    const uncounted = workoutProgress([slug], [], [{ exerciseSlug: slug, weightKg: 45, reps: null }], before)[slug]
    expect(personalRecords([{ done: true, weight: 46, reps: 8 }], uncounted.previous)).toEqual(['Weight PR'])
  })
})

describe('adjusting today’s workout', () => {
  const session = { prescription, skipped: false }
  const logged = attempt(before, [8]).sets
  it('swaps an unlogged lift and keeps the targets and prior sets', () => {
    const bench = prescription.exercises[1]
    const replacement = { type: 'swap', from: bench.id, to: 'Pushups' }
    const adjusted = adjustWorkout(session, logged, replacement, profile)
    expect(adjusted.prescription.exercises[0]).toBe(prescription.exercises[0])
    expect(adjusted.prescription.exercises[1]).toMatchObject({ id: 'Pushups', sets: 2, repRange: '8–12' })
    const partlyLogged = adjustWorkout(session, logged, { type: 'swap', from: slug, to: 'Bodyweight_Squat' }, profile)
    expect(partlyLogged.prescription.exercises.slice(0, 2)).toMatchObject([
      { id: slug, sets: 1, swapAdjusted: true }, { id: 'Bodyweight_Squat', sets: 1, swapAdjusted: true },
    ])
    expect(adjustWorkout(session, logged, { ...replacement, to: 'Machine_Bench_Press' },
      { ...profile, equipment: 'bodyweight' })).toHaveProperty('error')
  })

  it('shortens once and retains any logged later set', () => {
    const adjusted = adjustWorkout(session, [{ ...logged[0], setNumber: 2 }], { type: 'shorten' }, profile)
    expect(adjusted.prescription.exercises.map(exercise => exercise.sets)).toEqual([2, 1])
    expect(adjustWorkout(adjusted, [], { type: 'shorten' }, profile)).toEqual(adjusted)
  })

  it('skips and resumes without changing a prescription', () => {
    const skipped = adjustWorkout(session, logged, { type: 'skip' }, profile)
    expect(skipped).toEqual({ prescription, skipped: true })
    expect(adjustWorkout(skipped, logged, { type: 'resume' }, profile)).toEqual({ ...session, endedEarly: false })
    expect(adjustWorkout(skipped, logged, { type: 'shorten' }, profile)).toHaveProperty('error')
  })

  it('finishes with logged sets and can resume without deleting them', () => {
    expect(adjustWorkout(session, [], { type: 'finish' }, profile)).toHaveProperty('error')
    const ended = adjustWorkout(session, logged, { type: 'finish' }, profile)
    expect(ended).toEqual({ ...session, endedEarly: true })
    expect(adjustWorkout(ended, logged, { type: 'resume' }, profile)).toEqual({ ...session, endedEarly: false })
  })
})
