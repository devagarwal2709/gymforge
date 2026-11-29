import { describe, expect, it } from 'vitest'
import { coachingReview, recoveryWorkout, stalledLift, usualMinute } from './behaviour.js'

const base = { today: '2026-11-27', start: '2026-11-16', weekdays: [0,2,4], sessions: [] }
describe('training check-in', () => {
  it('counts closed training dates, handles schedule changes and carries rest days', () => {
    const sessions = ['16','18','20','23'].map(d => ({ date: '2026-11-' + d, completed: true }))
    const r = coachingReview({ ...base, sessions })
    expect(r).toMatchObject({ completed: 4, planned: 5, streak: 0, freezeDate: '2026-11-25', recovery: false,
      weekly: { start: '2026-11-16', wins: 3, misses: 0 } })
    expect(coachingReview({ ...base, sessions, freezes: ['2026-11-25'] })).toMatchObject({ streak: 4, freezeDate: null, completed: 4 })
    expect(coachingReview({ ...base, schedules: [{ date: '2026-11-16', weekdays: [0] },{ date: '2026-11-23', weekdays: [0,2,4] }] }).planned).toBe(3)
  })
  it('offers easy return only after consecutive misses on an available workout day', () => {
    expect(coachingReview(base).recovery).toBe(true)
    expect(coachingReview({ ...base, today: '2026-11-28' }).recovery).toBe(false)
    expect(coachingReview({ ...base, sessions: [{ date: base.today, completed: false }] }).recovery).toBe(false)
    expect(recoveryWorkout({ exercises: [{ timed:true },{ id:'a', sets:3 },{ id:'b', sets:2 },{ id:'c', sets:3 }] }).exercises)
      .toEqual([{ timed:true },{ id:'a', sets:1 },{ id:'b', sets:1 }])
  })
  it('uses repeated best logged sets and learns a local time even around midnight', () => {
    const days = ['20','23','25'].map(d => ({ date: '2026-11-' + d, sets:[{ done:true, exerciseSlug:'squat', weightKg:20, reps:8 }] }))
    expect(stalledLift(days)).toMatchObject({slug:'squat',kg:20,reps:8})
    days[2].sets[0].reps++
    expect(stalledLift(days)).toBeNull()
    expect(usualMinute(['2026-01-01T18:20Z','2026-01-02T18:30Z','2026-01-03T18:40Z'],'Asia/Kolkata')).toBe(0)
    expect(usualMinute([],'UTC')).toBe(1080)
  })
})
