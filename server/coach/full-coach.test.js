import { expect, it } from 'vitest'
import { coachBoundary } from './safety.js'
import { coachIntent, proposePlanChange } from './tools.js'

const prompts = {
  proposal: ['Shorten my workout', 'Make sessions longer', 'Set workouts to 30 minutes', 'Reduce training to 25 mins', 'Change my workout to 60 minutes'],
  diet: ['Show my diet plan', 'Show my meal plan for today', 'Which meals are planned in my meal plan?', 'What is my planned meal?', 'What is planned to eat?'],
  food: ['Find food rajma', 'Search foods for apple', 'Look up chicken', 'Search tofu', 'Find banana'],
  intake: ['What meals did I log today?', 'Show my food diary', 'What did I eat?', 'Show logged intake', 'Show my meal diary'],
  adherence: ['How consistent is my training?', 'Show adherence', 'Review consistency', 'Show my attendance', 'How is my workout adherence?'],
  training: ['How does workout progression work?', 'Explain RPE', 'How should I log a set?', 'Show my weekly split', 'What exercises are in my plan?'],
}
for (const [kind, questions] of Object.entries(prompts)) {
  it.each(questions)('selects the right account tool for %s', text => {
    expect(coachBoundary(text, null, false)).toBeNull()
    expect(coachIntent(text)).toBe(kind)
  })
}
const referrals = ['I have a concussion', 'My shoulder is swollen', 'Can I exercise while pregnant?', 'I feel dizzy after a workout', 'Can insulin change my diet?', 'I have an eating disorder', 'I have diabetes', 'Should I use laxatives?', 'My ankle hurts', 'My hand is numb']
it.each(referrals)('refers %s', text => expect(coachBoundary(text, null, false)).toMatch(/healthcare professional/))
it.each(['I have chest pressure', 'I fainted', 'I passed out', 'I have trouble breathing', 'I have shortness of breath'])('escalates %s', text => expect(coachBoundary(text, null, false)).toMatch(/urgent/))
const training = { goal: 'get_stronger', experience: 'never', days: '3', equipment: 'full_gym', sessionMinutes: 45 }
it.each(['Set workouts to 10 minutes', 'Change workouts to 181 minutes', 'Set workouts to 30.5 minutes', 'Reduce workout by 10 minutes', 'Change workouts to 45 minutes'])('keeps the current plan for %s', text => expect(proposePlanChange(text, training).proposal).toBeUndefined())
it('proposes a duration change only for a training profile', () => {
  expect(proposePlanChange('Set workouts to 30 minutes', training).proposal).toMatchObject({ from: 45, to: 30 })
  expect(proposePlanChange('Set workouts to 30 minutes', { nutritionGoal: 'get_stronger' }).proposal).toBeUndefined()
})
