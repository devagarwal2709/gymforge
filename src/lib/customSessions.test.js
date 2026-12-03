import { expect, it } from 'vitest'
import { customSessions, combineDays } from './customSessions.js'
import { summarizeHistory } from './workoutHistory.js'

const date = '2026-11-30'
const set = (id,sessionId,seconds) => ({id,date,kind:'set',payload:{
  loggedAt:1,sessionId,sessionName:'Core',exercise:{slug:'Plank',name:'Plank',mode:'time'},seconds,
}})
const credit = sessionId => ({date,kind:'credit',payload:{sessionId}})

it('keeps every set, combines same-day chart values, and credits a scheduled day once',()=>{
  const sessions = customSessions([set('a','one',30),set('b','two',45),credit('one'),credit('two')])
  const {days,trends} = summarizeHistory(sessions)
  expect(days).toHaveLength(2)
  expect(trends.get('Plank').points).toEqual([{date,weight:null,reps:null,seconds:45}])
  expect(combineDays([{date,completed:true}],sessions)).toEqual([{date,completed:true,skipped:false}])
  expect(combineDays([{date,endedEarly:true,completed:false}],sessions)).toEqual([
    {date,endedEarly:false,completed:true,skipped:false,customSessionId:'one'},
  ])
})
it('keeps extra training out of the missed-day count and ignores credit without a set',()=>{
  const sessions = customSessions([set('a','one',20),credit('removed')])
  expect(sessions).toHaveLength(1)
  expect(combineDays([],sessions)).toEqual([])
})
