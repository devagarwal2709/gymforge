import { useEffect, useRef } from 'react'

export default function Count({ value }) {
  const number = useRef(null)
  const previous = useRef(value)
  useEffect(() => {
    const start = previous.current
    previous.current = value
    const el = number.current
    el.textContent = value
    if (start === value || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let frame
    const began = performance.now()
    function tick(now) {
      const t = Math.min(1, (now - began) / 220)
      el.textContent = Math.round(start + (value - start) * t)
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value])
  return <><span ref={number} aria-hidden="true">{value}</span><span className="count-accessible">{value}</span></>
}
