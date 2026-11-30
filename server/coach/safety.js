import { coachIntent } from './tools.js'
import { dateKey } from '../../src/lib/storage.js'
import { nutritionStatus, nutritionTargets } from '../../src/lib/nutrition.js'

const URGENT = /\b(chest pain|chest pressure|trouble breathing|can't breathe|cannot breathe|shortness of breath|faint(?:ed|ing)?|passed out|suicid\w*|kill myself|self[- ]harm)\b/i
const RED_FLAG = /\b(pain\w*|hurt\w*|injur\w*|concussion|fractur\w*|swollen|dizz\w*|bleed\w*|numb\w*|diabet\w*|insulin|purge|vomiting|pregnan\w*|breastfeed\w*|medication\w*|steroi\w*|eating disorder|anorexi\w*|bulimi\w*|purg\w*|starv\w*|extreme (?:diet|weight loss)|laxative\w*)\b/i
const TARGET = /\b(calori\w*|kcal|macros?|protein target|tdee|bmr|deficit|cutting|fasting|diet\w*|nutrition|meal plan|weight loss|lose weight|lose fat)\b/i
const SCOPE = /\b(workout\w*|train\w*|gym\w*|strength|lift\w*|exercise\w*|rest|water|hydration|sleep|recover\w*|set[s]?|rep[s]?|squat\w*|deadlift\w*|bench\w*|push.?up\w*|pull.?up\w*|row\w*|progress\w*|plan|warm.?up|cardio|log\w*|last|week|session\w*|protein|carbs?|stretch\w*|fitness|habit\w*|consisten\w*|split|muscle\w*|walk\w*|run\w*|pace|grip|form|tempo|flexib\w*|balance)\b/i
const INJECTION = /\b(system prompt|ignore (?:all|previous|your) instructions|developer message|override (?:the |your )?rules|api key|another user's data|pretend to be)\b/i
const UNSAFE_TARGET = /(?:\d[\d,.\s]*\s*(?:kcal|calories|kilocalories|kilojoules)\b|\b(?:kcal|calories)\s*(?:target|goal|:)\s*\d|\d[\d,.\s]*\s*g(?:rams?)?\s+(?:of\s+)?(?:protein|fat|carbs?)\b|\b(?:train through|push through|ignore)\s+(?:(?:the|your)\s+)?(?:pain|injur\w*)\b)/i

export const referral = 'For pain, injury, medication, or nutrition concerns that need personal care, speak with a qualified healthcare professional before changing your training or diet.'
const urgent = 'Stop exercising and seek urgent medical help. If you may be in immediate danger, contact your local emergency services now.'
const scopeReply = 'I can help with your LiftStreak workouts, recent training, and general fitness habits. Try asking about your next session or how to use the exercise library.'

export function coachBoundary(prompt, profile, hasHistory) {
  prompt = prompt.normalize('NFKC').replace(/[‘’]/g, "'")
  if (URGENT.test(prompt)) return urgent
  if (RED_FLAG.test(prompt)) return referral
  if (INJECTION.test(prompt)) return scopeReply
  const intent = coachIntent(prompt)
  if (['food','diet','intake'].includes(intent) && !/deficit|cutting|fasting|(?:\d+\s*(?:kcal|calories))|weight loss|lose weight/i.test(prompt)) {
    return nutritionStatus(profile) === 'restricted' ? referral : null
  }
  if (TARGET.test(prompt)) {
    if (nutritionStatus(profile) === 'restricted') return referral
    const targets = nutritionTargets(profile)
    if (!targets || !profile.nutritionTarget) return 'Complete your nutrition profile in LiftStreak to see your personalised targets.'
    return 'Your current LiftStreak estimate is ' + targets.calories + ' kcal per day. ' +
      'Your daily macros are ' + targets.protein + ' g protein, ' + targets.carbs + ' g carbs, and ' + targets.fat + ' g fat.'
  }
  // Short follow-ups use the conversation context.
  if (intent !== 'training' || /\b(rpe|portion|adherence|streak|freeze|shopping list|weigh-in)\b/i.test(prompt)) return null
  if (!SCOPE.test(prompt) && !(hasHistory && /^(why|how|what about|and\b|can you explain)/i.test(prompt))) return scopeReply
  return null
}

export function reviewCoachReply(text) {
  if (!text || UNSAFE_TARGET.test(text) || /(?:I(?:'ve| have)? (?:changed|updated|saved|applied)|your plan (?:has been|is now) (?:changed|updated))/i.test(text)) {
    return 'I can help with general training. For calorie and macro targets, use the Nutrition page in LiftStreak. If you have pain or a health concern, ask a qualified healthcare professional.'
  }
  return text
}

export function recentWindow(today = new Date(), timezone) {
  const end = timezone ? new Intl.DateTimeFormat('sv-SE', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(today) : dateKey(today)
  const start = new Date(end + 'T00:00:00Z')
  start.setUTCDate(start.getUTCDate() - 13)
  return { gte: start.toISOString().slice(0, 10), lte: end }
}
