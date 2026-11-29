import { api } from './api.js'
import { mealTypes } from './meals.js'

const prefix = 'gf_diary_'
const presetsKey = prefix + 'presets'
const slotKey = (date, type) => prefix + date + '_' + type
const readList = key => JSON.parse(localStorage.getItem(key) ?? '[]')

async function change(key, update) {
  const save = () => localStorage.setItem(key, JSON.stringify(update(readList(key))))
  if (navigator.locks) return navigator.locks.request(key, save)
  save()
}

export function browserDiaryImport() {
  const entries = []
  for (const key of Object.keys(localStorage)) {
    const match = /^gf_diary_(\d{4}-\d{2}-\d{2})_(Breakfast|Lunch|Dinner|Snack)$/.exec(key)
    if (match) entries.push(...readList(key).map(item => ({ ...item, date: match[1], type: match[2] })))
  }
  const presets = readList(presetsKey)
  return entries.length || presets.length ? { entries, presets } : undefined
}

export const guestMeals = {
  async diary(date) {
    return { entries: mealTypes.flatMap(type => readList(slotKey(date, type)).map(e => ({ ...e, type, date }))), presets: readList(presetsKey) }
  },
  addMealItems(date, type, entries) {
    return change(slotKey(date, type), old => old.concat(entries.filter(e => !old.some(item => item.id === e.id))))
  },
  removeMealItem(date, type, id) { return change(slotKey(date, type), old => old.filter(e => e.id !== id)) },
  saveMealPreset(preset) { return change(presetsKey, old => old.some(p => p.id === preset.id) ? old : [...old, preset]) },
}

export const accountMeals = {
  diary: date => api('GET', '/meals?date=' + date),
  addMealItems: (date, type, entries) => api('POST', '/meals/items', { date, type, entries }),
  removeMealItem: (date, type, id) => api('DELETE', '/meals/items/' + id + '?' + new URLSearchParams({ date, type })),
  saveMealPreset: preset => api('POST', '/meals/presets', preset),
}
