import { useId, useRef, useState } from 'react'
import Modal from './Modal.jsx'

export default function ShareRecap({ name, completed, exercises, records }) {
  const title = useId()
  const preview = useRef(null)
  const [open, setOpen] = useState(false)
  const [showName, setShowName] = useState(false)
  const [showRecord, setShowRecord] = useState(false)
  const [status, setStatus] = useState('')
  const text = [
    showName ? 'My LiftStreak workout · ' + name : 'My LiftStreak workout',
    completed + ' ' + (completed === 1 ? 'set' : 'sets') + ' across ' + exercises + ' ' + (exercises === 1 ? 'exercise' : 'exercises') + '.',
    showRecord && records[0] && 'Personal best: ' + records[0],
  ].filter(Boolean).join('\n')
  return <>
    <button type="button" className="btn-ghost sm" onClick={() => { setOpen(true); setStatus('') }}>Share recap</button>
    <Modal open={open} titleId={title} onClose={() => setOpen(false)}>
      <h2 id={title}>Share your workout</h2>
      <p className="muted small">Choose what to include. The preview is the text that gets shared.</p>
      <label className="meal-check"><input type="checkbox" checked={showName} onChange={event => setShowName(event.target.checked)} /> Include workout name</label>
      {!!records.length && <label className="meal-check"><input type="checkbox" checked={showRecord} onChange={event => setShowRecord(event.target.checked)} /> Include first personal best</label>}
      <label className="share-preview">Share preview<textarea ref={preview} readOnly rows={4} value={text} /></label>
      <div className="btn-row">
        {navigator.share && <button type="button" className="btn-primary" onClick={async () => {
          try { await navigator.share({ text }); setStatus('Shared.') }
          catch (err) { if (err.name !== 'AbortError') setStatus('Couldn’t open sharing. You can copy the preview.') }
        }}>Share</button>}
        <button type="button" className="btn-ghost" onClick={async () => {
          try { await navigator.clipboard.writeText(text); setStatus('Recap copied.') }
          catch { preview.current.focus(); preview.current.select(); setStatus('Preview selected. Copy it to share.') }
        }}>Copy text</button>
        <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Close</button>
      </div>
      {status && <p role="status">{status}</p>}
    </Modal>
  </>
}
