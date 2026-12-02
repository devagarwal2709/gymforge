export function setDraftKey(...parts) {
  return 'gf-set-draft-' + JSON.stringify(parts)
}

export function readSetFields(key) {
  try { return JSON.parse(sessionStorage.getItem(key)) ?? {} } catch { return {} }
}

export function writeSetFields(key, fields) {
  try { sessionStorage.setItem(key, JSON.stringify(fields)) } catch {}
}

export function clearSetFields(key) {
  try { sessionStorage.removeItem(key) } catch {}
}
