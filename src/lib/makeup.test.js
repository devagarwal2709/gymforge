import {expect,it} from 'vitest'
import {generatePlan,planInputs} from './workoutPlan.js'
import {makeupOffer,applyWeekChoices,decisionKey,upcomingDecision} from './makeup.js'
import {checkin,selectedChoice,reminderClock,reminderDue,scheduledReminderMinute} from './trainingCheckin.js'
const start='2026-11-30'
it('uses a weekday override and delays a snoozed reminder', () => {
  const settings = { zone: 'Asia/Kolkata', minute: 1200, minutesByDay: { 2: 480 } }
  const now = new Date('2026-12-02T02:30:00Z')
  const notification = { date: '2026-12-02', minute: scheduledReminderMinute(settings, 2), snoozedUntil: '2026-12-02T03:00:00Z' }
  const review = { settings, notification, enabled: true }
  expect(scheduledReminderMinute(settings, 1)).toBe(1200)
  expect(reminderDue(review, now)).toBe(false)
  expect(reminderDue(review, new Date(notification.snoozedUntil))).toBe(true)
  expect(reminderDue(review, new Date('2026-12-03T03:00:00Z'))).toBe(false)
  const overnight = { ...review, notification: { ...notification, snoozedUntil: '2026-12-02T19:00:00Z' } }
  expect(reminderDue(overnight, new Date('2026-12-02T18:45:00Z'))).toBe(false)
  expect(reminderDue(overnight, new Date('2026-12-02T19:00:00Z'))).toBe(true)
})
const inputs=(days,today,extra={})=>{
  const profile={days,age:25,nutritionSafety:'standard',experience:days==='4'?'under_6mo':'over_6mo',goal:'build_muscle',equipment:'full_gym',sessionMinutes:45,planStartDate:start}
  const plan={...generatePlan(planInputs(profile)),version:'one'}
  return {today,start,profile,plan,sessions:[],custom:[],freezes:[],decisions:[],schedules:[],...extra}
}
it('moves one upcoming session to a safe unused rest day and keeps the set prescription', () => {
  const state = inputs('3', '2026-12-05')
  state.plan = { ...generatePlan(planInputs({ ...state.profile, trainingWeekdays: [1, 3, 5] })), version: 'one' }
  const choice = upcomingDecision(checkin(state), state.today, '2026-12-05', '2026-12-06', 'one')
  const adjusted = applyWeekChoices(state.plan, state.profile, [choice])
  expect(adjusted.makeupSources[choice.source]).toBe('Moved')
  expect(adjusted.overrides['2026-12-06'].exercises).toEqual(state.plan.days[5].exercises)
  const busy = checkin({ ...state, sessions: [{ date: '2026-12-06', sets: [] }] })
  expect(() => upcomingDecision(busy, state.today, '2026-12-05', '2026-12-06', 'one')).toThrow()
})
it.each([
  ['3','2026-12-01','2026-11-30',['spread','skip']],
  ['4','2026-12-02','2026-12-01',['move','spread','skip']],
  ['5','2026-12-03','2026-12-02',['spread','skip']],
  ['6','2026-12-01','2026-11-30',['spread','skip']],
])('limits offers for a %s-day week', (days,today,source,kinds)=>{
  const state=inputs(days,today),offer=makeupOffer(state)
  expect(offer.source).toBe(source)
  expect(offer.options.map(o=>o.kind)).toEqual(kinds)
  for(const c of offer.options.find(o=>o.kind==='spread').changes){
    const i=(new Date(c.date).getUTCDay()+6)%7
    const sets = xs=>xs.reduce((n,x)=>n+x.sets,0)
    expect(sets(c.workout.exercises)).toBeLessThanOrEqual(sets(state.plan.days[i].exercises)*1.25)
    expect(c.date>=today && c.date<='2026-12-06').toBe(true)
  }
})
it('offers an easy return after two missed sessions, and honours a protected absence',()=>{
  const state=inputs('4','2026-12-02')
  expect(checkin(state).offer.options.map(o=>o.kind)).toEqual(['easy','skip'])
  state.sessions=[{date:'2026-12-01',reason:'sick',skipped:true,sets:[]}]
  const review=checkin(state)
  expect(review.offer.options.map(o=>o.kind)).toEqual(['skip'])
  expect(review.planned).toBe(1)
})
it('keeps deloads, restrictions, minors and pregnancy free of extra work',()=>{
  const state=inputs('3','2026-12-01')
  for(const p of [{age:17},{nutritionSafety:'pregnant_or_breastfeeding'},{injuries:'Knee'}]){
    expect(makeupOffer({...state,profile:{...state.profile,...p}}).options.map(o=>o.kind)).toEqual(['skip'])
  }
  expect(makeupOffer({...state,start:'2026-10-26'}).options.map(o=>o.kind)).toEqual(['skip'])
})
it('applies only the chosen dates and discards stale previews',()=>{
  const state=inputs('3','2026-12-01'),review=checkin(state)
  const selected=selectedChoice(review,start,decisionKey(review.offer.options[0]),'other','one')
  expect(()=>selectedChoice(review,start,'stale','other','one')).toThrow()
  const plan=applyWeekChoices(state.plan,state.profile,[selected])
  expect(Object.keys(plan.overrides)).toEqual(selected.changes.map(c=>c.date))
  expect(plan.days).toEqual(state.plan.days)
  expect(applyWeekChoices({...plan,version:'two'},state.profile,[selected]).overrides).toEqual({})
  expect(makeupOffer({...state,today:'2026-12-07'})).toBeNull()
})
it('uses the configured reminder weekday and time across midnight',()=>{
  expect(reminderClock('Asia/Kolkata',new Date('2026-11-30T19:15:00Z'))).toEqual({date:'2026-12-01',weekday:1,minute:45})
})

it('removes extra work when logged volume already exceeds the weekly muscle budget',()=>{
  const state=inputs('3','2026-12-01')
  const exercise=state.plan.days[0].exercises[0]
  const customSets=Array.from({length:100},()=>({exerciseSlug:exercise.id}))
  const offer=makeupOffer({...state,sessions:[{date:start,customSets}]})
  expect(offer.options.map(option=>option.kind)).toEqual(['skip'])
})
it('removes only the protected date from attendance and restores the rest day on undo',()=>{
  const state=inputs('4','2026-12-02')
  state.sessions=[{date:start,completed:true,sets:[]}]
  const review=checkin(state),move=review.offer.options.find(opt=>opt.kind==='move')
  expect(move).toBeDefined()
  const accepted=selectedChoice(review,review.offer.source,decisionKey(move),'other','one')
  const effective=applyWeekChoices(state.plan,state.profile,[accepted])
  expect(effective.makeupSources[accepted.source]).toBe('Moved')
  expect(applyWeekChoices(effective,state.profile,[]).makeupSources).toEqual({})
  expect(checkin({...state,decisions:[accepted]}).streak).toBe(1)
})

it('leaves a session the user finished early in History without offering it as missed', () => {
  const state = inputs('3', '2026-12-01')
  expect(makeupOffer({ ...state, sessions: [{ date: start, endedEarly: true, sets: [] }] })).toBeNull()
})

it('keeps dated adjustments away from a day reserved by another change', () => {
  const state = inputs('4', '2026-12-02')
  state.sessions = [{ date: start, completed: true, sets: [] }]
  const move = makeupOffer(state).options.find(option => option.kind === 'move')
  const date = move.changes[0].date
  const plan = { ...state.plan, makeupSources: { [date]: 'Moved' } }
  expect(makeupOffer({ ...state, plan }).options.flatMap(option => option.changes.map(change => change.date))).not.toContain(date)
})
