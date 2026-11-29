import { createContext, Fragment, useCallback, useContext, useEffect, useState } from 'react'
import { SPLITS } from '../data.js'
import { librarySlug } from '../data/workoutExercises.js'
import { useAuth } from './AuthProvider.jsx'
import { api } from './api.js'
import { NUTRITION_FIELDS, nutritionTargets } from './nutrition.js'
import { fetchExercises } from './library.js'
import { generatePlan, legacyWorkout, planInputs, scheduledWorkout } from './workoutPlan.js'
import {
  browserEntry, getBrowserHistory, getBrowserImport, getFavourites, getProfile, read, sessionKey, write,
} from './storage.js'

const AccountDataContext = createContext(null)
export const useAccountData = () => useContext(AccountDataContext)

const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('')
const emptySet = () => ({ done: false, weight: null, reps: null })

function workoutEntries(prescription, readSet) {
  return Object.fromEntries((prescription?.exercises ?? []).map(ex => [
    ex.id, { sets: Array.from({ length: ex.sets }, (_, i) => readSet(ex.id, i)) },
  ]))
}

function serverWorkout(session, prescription, plan) {
  if (session) prescription = session.prescription ?? legacyWorkout
  const stored = new Map((session?.sets ?? []).map(set => [`${set.exerciseSlug}:${set.setNumber}`, set]))
  return {
    id: session?.id ?? newId(),
    saved: Boolean(session),
    prescription, plan,
    entries: workoutEntries(prescription, (id, i) => {
      const set = stored.get(`${id}:${i + 1}`)
      return set
        ? { id: set.id, done: set.done, weight: set.weightKg, reps: set.reps }
        : { ...emptySet(), id: newId() }
    }),
  }
}

function profileView(profile) {
  if (!profile) return null
  const { goal, experience, days, equipment, unit, bodyweightKg, injuries } = profile
  return {
    ...nutritionFields(profile),
    goal, experience, days, equipment, unit, bodyweightKg, injuries,
    bodyweight: unit === 'lbs' ? Number((bodyweightKg * 2.205).toFixed(2)) : bodyweightKg,
    split: SPLITS[days].name,
    planStartDate: profile.planStartDate ?? profile.createdAt?.slice(0, 10),
    nutrition: profile.nutritionTarget ?? null,
  }
}

function nutritionFields(profile) {
  return Object.fromEntries(NUTRITION_FIELDS.map(key => [key, profile[key]]))
}

function profileInput(profile) {
  const { goal, experience, days, equipment, unit, bodyweight, bodyweightKg, injuries } = profile
  const kg = unit === 'lbs' && Number.isFinite(bodyweight) ? bodyweight / 2.205 : bodyweightKg
  return { ...nutritionFields(profile), goal, experience, days, equipment, unit, bodyweightKg: kg, injuries }
}

function listFavourites(favourites, query) {
  return favourites.length
    ? fetchExercises({ ...query, slugs: favourites.join(',') })
    : Promise.resolve({ items: [], total: 0 })
}

const guestData = {
  async getPlan(profile, favourites) {
    return profile ? generatePlan(planInputs(profile, favourites)) : null
  },
  async loadWorkout(date, profile, favourites) {
    const saved = read(sessionKey(date))
    const plan = saved ? null : await guestData.getPlan(profile, favourites)
    const prescription = saved ? saved.prescription ?? legacyWorkout : scheduledWorkout(plan, date)
    return { prescription, plan, legacy: Boolean(saved && !saved.prescription),
      entries: workoutEntries(prescription, (id, i) => ({ ...emptySet(), ...browserEntry(saved, id)?.sets?.[i] })),
    }
  },
  async saveSet(date, session, id, index, values) {
    const entries = {
      ...session.entries,
      [id]: { sets: session.entries[id].sets.map((set, i) => i === index ? { ...set, ...values } : set) },
    }
    const saved = session.legacy
      ? Object.fromEntries(legacyWorkout.exercises.map(ex => [ex.guide, entries[ex.id]]))
      : { prescription: session.prescription, entries }
    write(sessionKey(date), saved)
    return { ...session, entries }
  },
  async history() { return getBrowserHistory() },
  async saveProfile(profile) {
    const saved = { ...profile, nutrition: nutritionTargets(profile) }
    write('gf_profile', saved)
    return saved
  },
  async saveFavourite(slug, saved) {
    const favourites = getFavourites()
    write('gf_favorites', saved ? [...new Set([...favourites, slug])] : favourites.filter(item => item !== slug))
  },
  searchFavourites: listFavourites,
}

const serverData = {
  async getPlan() {
    const result = await api('GET', '/plans/current')
    return result.needsGeneration ? (await api('POST', '/plans/generate')).plan : result.plan
  },
  async loadWorkout(date) {
    const { sessions } = await api('GET', `/sessions?from=${date}&to=${date}`)
    if (sessions[0]) return serverWorkout(sessions[0])
    const plan = await serverData.getPlan()
    return serverWorkout(null, scheduledWorkout(plan, date), plan)
  },
  async saveSet(date, session, id, index, { done, weight, reps }) {
    let sessionId = session.id
    if (!session.saved) {
      const response = await api('POST', '/sessions', { id: session.id, date, planVersion: session.plan.version })
      sessionId = response.session.id
      const saved = response.session.prescription ?? legacyWorkout
      if (!saved.exercises.some(ex => ex.id === id && index < ex.sets)) {
        throw new Error('Another tab started a different workout. Reload to see the saved session.')
      }
    }
    const result = await api('POST', `/sessions/${encodeURIComponent(sessionId)}/sets`, {
      id: session.entries[id].sets[index].id,
      exerciseSlug: id, setNumber: index + 1, done, weightKg: weight, reps,
    })
    return serverWorkout(result.session)
  },
  async history() {
    const { sessions } = await api('GET', '/sessions?summary=1')
    return sessions
  },
  async saveProfile(profile) {
    const result = await api('PATCH', '/me', profileInput(profile))
    return profileView(result.profile)
  },
  async saveFavourite(slug, saved) {
    await api(saved ? 'POST' : 'DELETE', `/exercises/${encodeURIComponent(slug)}/favourite`)
  },
  searchFavourites(_favourites, query) {
    const params = new URLSearchParams(Object.entries(query).filter(([, value]) => value !== '' && value != null))
    return api('GET', `/exercises/favourites?${params}`)
  },
}

export function AccountDataProvider({ children }) {
  const { loading, user } = useAuth()
  // Reset the data and page state when the account changes, including when switching to guest.
  const scope = loading ? 'loading' : user?.id ?? 'guest'
  return <AccountData key={scope} loading={loading} user={user}>{children}</AccountData>
}

function guestProfile() {
  const profile = getProfile()
  return profile && { ...profile, nutrition: nutritionTargets(profile) }
}

function AccountData({ children, loading, user }) {
  const data = user ? serverData : guestData
  const [snapshot, setSnapshot] = useState(() => loading || user ? null : {
    profile: guestProfile(), favourites: getFavourites(), pendingImport: null,
  })
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [importBusy, setImportBusy] = useState(false)
  const [importError, setImportError] = useState('')
  const [revision, setRevision] = useState(0)

  const reload = useCallback(async () => {
    setError('')
    try {
      const [me, favourites] = await Promise.all([api('GET', '/me'), api('GET', '/exercises/favourites')])
      setSnapshot({
        profile: profileView(me.profile),
        favourites: favourites.slugs,
        pendingImport: me.canImport ? getBrowserImport() : null,
      })
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    if (user) reload()
  }, [user, reload])

  async function saveProfile(profile) {
    const saved = await data.saveProfile(profile)
    setSnapshot(current => ({ ...current, profile: saved, pendingImport: null }))
  }

  async function saveFavourite(id, saved) {
    const slug = librarySlug(id)
    await data.saveFavourite(slug, saved)
    setSnapshot(current => ({
      ...current,
      favourites: saved ? [...new Set([...current.favourites, slug])] : current.favourites.filter(item => item !== slug),
      pendingImport: null,
    }))
  }

  async function decideImport(action) {
    setImportBusy(true)
    setImportError('')
    const local = snapshot.pendingImport
    try {
      const result = await api('POST', '/me/local-import', action === 'skip' ? { action } : {
        action, ...local, profile: local.profile && profileInput(local.profile),
      })
      if (action === 'import') setSnapshot(null)
      else setSnapshot(current => ({ ...current, pendingImport: null }))
      if (action === 'import' && !result.imported) {
        setNotice('This account already has saved data or an import decision. Your browser copy is still here.')
      } else if (result.skippedFavourites) {
        setNotice(`${result.skippedFavourites} saved exercises are missing from the library. Your browser copy is still here.`)
      }
      await reload()
      if (action === 'import') setRevision(value => value + 1)
    } catch (err) {
      setImportError(err.message)
    } finally {
      setImportBusy(false)
    }
  }

  return (
    <AccountDataContext.Provider value={{
      data, ready: snapshot !== null, profile: snapshot?.profile, favourites: snapshot?.favourites,
      error, reload, saveProfile, saveFavourite, notice, pendingImport: Boolean(snapshot?.pendingImport),
      decideImport, importBusy, importError,
    }}>
      <Fragment key={revision}>{children}</Fragment>
    </AccountDataContext.Provider>
  )
}
