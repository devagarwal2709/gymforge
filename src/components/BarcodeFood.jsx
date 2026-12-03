import { useState } from 'react'
import { api } from '../lib/api.js'

export default function BarcodeFood({ pick, disabled }) {
  const [code, setCode] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  async function lookup(value) {
    const { food } = await api('GET', '/foods/barcode/' + encodeURIComponent(value))
    pick(food)
    setMessage('Product found. Check the name and portion against your packet.')
  }
  async function run(fn) {
    setBusy(true); setMessage('')
    try { await fn() } catch (err) { setMessage(err.message) }
    finally { setBusy(false) }
  }
  return <details><summary>Look up a packet barcode</summary><form className="meal-fields" onSubmit={e => {
    e.preventDefault(); run(() => lookup(code.trim()))
  }}><label>Barcode number<input value={code} inputMode="numeric" pattern="([0-9]{8}|[0-9]{12,14})" required disabled={disabled}
    onChange={e => setCode(e.target.value)} /></label>
    <button className="btn-ghost" disabled={busy || disabled}>Find packet</button>
    {'BarcodeDetector' in window ? <label>Scan a barcode photo<input type="file" accept="image/*" capture="environment" disabled={busy || disabled} onChange={e => {
      const file = e.target.files[0]
      if (!file) return
      run(async () => {
        if (!file.type.startsWith('image/') || file.size > 10 * 1024 * 1024) {
          throw new Error('Choose an image under 10 MB or type the barcode.')
        }
        const image = await createImageBitmap(file).catch(() => {
          throw new Error('This file could not be read as a photo. Type the barcode or choose another image.')
        })
        try {
          const results = await new window.BarcodeDetector().detect(image)
          const value = results.find(r => /^(?:\d{8}|\d{12,14})$/.test(r.rawValue))?.rawValue
          if (!value) throw new Error('Could not read this barcode. Type the number instead.')
          setCode(value); await lookup(value)
        } finally { image.close() }
      })
    }} /></label> : <small className="muted">Photo scanning is unavailable in this browser. Type the barcode number above.</small>}
    <small>Packet data from <a href="https://world.openfoodfacts.org/data" target="_blank" rel="noreferrer">Open Food Facts (ODbL)</a>.</small>
    <p role="status">{message}</p></form></details>
}
