const prefix = 'gf_custom_workout_'
export const customDraftKey = owner => 'gf-routine-draft-' + owner

export function readCustomDraft(owner) {
  try { return JSON.parse(sessionStorage.getItem(customDraftKey(owner))) }
  catch { return null }
}

export function guestCustomEntries() {
  const rows = []
  for (let i=0; i<localStorage.length; i++) {
    const key = localStorage.key(i)
    if (key?.startsWith(prefix)) rows.push(JSON.parse(localStorage.getItem(key)))
  }
  return rows
}

export const guestCustom = {
  async listCustom(kind, from, to) {
    return guestCustomEntries().filter(row => row.kind === kind && (!from || row.date >= from && row.date <= to))
  },
  async editCustom(row) {
    if(!localStorage.getItem(prefix+row.id)) throw new Error('This record was already removed.')
    return this.saveCustom(row)
  },
  async resetCustom(date,sessionId,count) {
    const rows=guestCustomEntries().filter(row=>row.date===date && row.payload.sessionId===sessionId)
    if(rows.filter(row=>row.kind==='set').length!==count) throw new Error('The workout changed. Refresh before resetting.')
    for(const row of rows) localStorage.removeItem(prefix+row.id)
    return {removed:rows}
  },
  async removeCustom(row) { localStorage.removeItem(prefix+row.id) },
  async saveCustom(row) {
    if(row.kind==='credit'){
      const entries=guestCustomEntries().filter(entry=>entry.date===row.date)
      const credited=entries.find(entry=>entry.kind==='credit' && entry.id!==row.id &&
        entries.some(set=>set.kind==='set' && set.payload.sessionId===entry.payload.sessionId))
      if(credited) throw new Error('Another custom workout already counts for this date.')
    }
    localStorage.setItem(prefix + row.id, JSON.stringify(row))
    return row
  },
}
