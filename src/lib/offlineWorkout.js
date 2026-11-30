// Each transaction is durable before the UI reports an offline save.
let database
function open() {
  return database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('gymforge-workout', 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('queue', { keyPath: 'key', autoIncrement: true })
      request.result.createObjectStore('workouts')
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => { database = null; reject(request.error) }
  })
}
async function transaction(stores, mode, action) {
  const db = await open()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode)
    const result = action(tx)
    tx.oncomplete = () => resolve(result?.result)
    tx.onabort = () => reject(tx.error || new Error('Offline storage unavailable'))
  })
}
const cacheKey = (owner, date) => [owner, date]
export function offlineData(server, owner, notice) {
  const read = date => transaction(['workouts'], 'readonly', tx => tx.objectStore('workouts').get(cacheKey(owner,date)))
  const pending = async () => (await transaction(['queue'], 'readonly', tx => tx.objectStore('queue').getAll())).filter(row => row.owner === owner)
  const save = (date, session) => transaction(['workouts'], 'readwrite', tx => tx.objectStore('workouts').put(session,cacheKey(owner,date)))
  const locked = action => navigator.locks.request('gymforge-workout-' + owner, action)
  async function drain() {
    for (const row of await pending()) {
      const { date, session, slug, index, patch } = row
      const updated = await server.saveSet(date, session, slug, index, patch, owner)
      await transaction(['queue','workouts'], 'readwrite', tx => {
        tx.objectStore('queue').delete(row.key)
        tx.objectStore('workouts').put(updated,cacheKey(owner,date))
      })
    }
  }
  return { ...server,
    async discardPending() {
      await locked(async () => {
        const rows = await pending()
        await transaction(['queue','workouts'], 'readwrite', tx => {
          for (const row of rows) {
            tx.objectStore('queue').delete(row.key)
            tx.objectStore('workouts').delete(cacheKey(owner,row.date))
          }
        })
      })
    },
    sync: () => locked(async () => {
      if (!(await pending()).length) return
      await drain()
      notice('Offline sets synced.')
    }),
    async loadWorkout(date) {
      return locked(async () => {
        const rows = (await pending()).filter(row => row.date === date)
        if (rows.length) return rows.at(-1).view
        try {
          const session = await server.loadWorkout(date)
          await save(date, session)
          return session
        } catch (err) {
          if (!(err instanceof TypeError)) throw err
          const cached = await read(date)
          if (!cached) throw new Error('Open today’s workout online once before training offline.')
          return cached
        }
      })
    },
    async saveSet(date, session, slug, index, patch) {
      return locked(async () => {
        const view = structuredClone(session)
        Object.assign(view.entries[slug].sets[index], patch)
        await transaction(['queue','workouts'], 'readwrite', tx => {
          tx.objectStore('queue').add({ owner, date, session, slug, index, patch, view })
          tx.objectStore('workouts').put(view,cacheKey(owner,date))
        })
        try {
          await drain()
          return await read(date)
        } catch (err) {
          notice(err instanceof TypeError ? 'Saved on this device. Sets will sync when you reconnect.' : 'Set queued. Sync needs attention: ' + err.message)
          return view
        }
      })
    },
    async deleteSet(...args) { return locked(async () => { await drain(); return server.deleteSet(...args) }) },
    async adjustWorkout(...args) { return locked(async () => { await drain(); return server.adjustWorkout(...args) }) },
  }
}
export async function clearOffline(owner) {
  if (!owner || !window.indexedDB) return
  await transaction(['queue','workouts'], 'readwrite', tx => {
    for (const name of ['queue','workouts']) {
      const request = tx.objectStore(name).openCursor()
      request.onsuccess = () => {
        const cursor = request.result
        if (!cursor) return
        if ((name === 'queue' ? cursor.value.owner : cursor.key[0]) === owner) cursor.delete()
        cursor.continue()
      }
    }
  })
}
