import { useEffect, useState } from 'react'
import { dateKey } from './storage.js'

export function useLocalDate() {
  const [date, setDate] = useState(dateKey)
  useEffect(() => {
    let timeout
    function refresh() {
      const now = new Date()
      setDate(dateKey(now))
      clearTimeout(timeout)
      timeout = setTimeout(refresh, new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) - now)
    }
    refresh()
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearTimeout(timeout)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  return [date, setDate]
}
