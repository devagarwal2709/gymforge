import { createContext, useContext, useEffect, useState } from 'react'
import { api } from './api.js'

const AuthContext = createContext(null)
export const useAuth = () => useContext(AuthContext)

// Wrap the app in this once. Any component can then call useAuth() to get { user, login, register, logout }.
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  // On every page load, ask the server who we are (the cookie answers it)
  useEffect(() => {
    api('GET', '/me')
      .then(d => { sessionStorage.setItem('gf-offline-owner', d.user.id); setUser(d.user) })
      .catch(err => {
        const id = sessionStorage.getItem('gf-offline-owner')
        if (err instanceof TypeError && id) setUser({ id })
        else { sessionStorage.removeItem('gf-offline-owner'); setUser(null) }
      })
      .finally(() => setLoading(false))
  }, [])

  const login = async (email, password) => {
    const d = await api('POST', '/auth/login', { email, password })
    sessionStorage.setItem('gf-offline-owner', d.user.id)
    setUser(d.user)
  }
  const register = async (email, password, consent) => {
    const d = await api('POST', '/auth/register', { email, password, consent })
    sessionStorage.setItem('gf-offline-owner', d.user.id)
    setUser(d.user)
  }
  const logout = async () => {
    try { await api('POST', '/auth/logout') } finally { sessionStorage.removeItem('gf-offline-owner'); sessionStorage.removeItem('gf-offline-workout-profile'); setUser(null) }
  }

  return <AuthContext.Provider value={{ user, loading, login, register, logout }}>{children}</AuthContext.Provider>
}