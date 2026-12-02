import { useCallback, useEffect, useState } from 'react'

function ring() {
  try {
    const audio = new (window.AudioContext || window.webkitAudioContext)()
    const tone = audio.createOscillator()
    const gain = audio.createGain()
    tone.connect(gain).connect(audio.destination)
    tone.frequency.value = 880
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.5)
    tone.onended = () => audio.close().catch(() => {})
    tone.start()
    tone.stop(audio.currentTime + 0.5)
  } catch {}
  navigator.vibrate?.([200, 100, 200])
}

export function useRestTimer(key, enabled = true) {
  const storageKey = 'gf-rest-timer-' + key
  const [now, setNow] = useState(Date.now)
  const [timer, setTimer] = useState(() => {
    if (!enabled) return null
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey))
      return saved?.endsAt > Date.now() ? saved : null
    } catch { return null }
  })
  const left = timer ? Math.max(0, Math.ceil((timer.endsAt - now) / 1000)) : 0
  const stop = useCallback(() => {
    setTimer(null)
    if (enabled) {
      try { sessionStorage.removeItem(storageKey) } catch {}
    }
  }, [enabled, storageKey])

  useEffect(() => {
    if (!enabled) return
    try {
      if (timer) sessionStorage.setItem(storageKey, JSON.stringify(timer))
      else sessionStorage.removeItem(storageKey)
    } catch {}
  }, [enabled, storageKey, timer])

  useEffect(() => {
    if (!timer) return
    const refresh = () => setNow(Date.now())
    refresh()
    const tick = setInterval(refresh, 250)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(tick)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [timer])

  useEffect(() => {
    if (!timer || left > 0) return
    ring()
    const hide = setTimeout(() => setTimer(null), 3000)
    return () => clearTimeout(hide)
  }, [timer, left])

  return {
    timer, left,
    start(seconds, next) {
      if (!enabled) return
      const start = Date.now()
      setNow(start)
      setTimer({ endsAt: start + seconds * 1000, duration: seconds, next })
    },
    stop,
    extend(seconds) {
      if (!left) return
      setTimer(current => ({
        ...current,
        duration: Math.min(600, Math.max(5, current.duration + seconds)),
        endsAt: Date.now() + Math.min(600, Math.max(5, left + seconds)) * 1000,
      }))
    },
  }
}
