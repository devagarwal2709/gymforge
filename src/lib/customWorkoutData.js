const prefix = 'gf_custom_workout_'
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
  async saveCustom(row) {
    localStorage.setItem(prefix + row.id, JSON.stringify(row))
    return row
  },
}
