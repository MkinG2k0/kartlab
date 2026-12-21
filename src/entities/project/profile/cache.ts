import type { Entries } from './contracts'

export interface ProfileCache {
  read(): Promise<Entries>
  write(change: (entries: Entries) => void | false): Promise<Entries>
}

let opened: Promise<IDBDatabase> | undefined
const openCache = () => opened ??= new Promise((resolve, reject) => {
  const request = indexedDB.open('kartlab-private-projects', 1)
  request.onupgradeneeded = () => request.result.createObjectStore('accounts')
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => {
    opened = undefined
    reject(request.error)
  }
  request.onblocked = () => {
    opened = undefined
    reject(new Error('Закройте другие вкладки KartLab и повторите'))
  }
})

export function profileCache(ownerId: string): ProfileCache {
  async function access(change?: (entries: Entries) => void | false): Promise<Entries> {
    const db = await openCache()
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('accounts', change ? 'readwrite' : 'readonly')
      const store = transaction.objectStore('accounts')
      const request = store.get(ownerId)
      let entries: Entries = {}
      let error: unknown
      request.onsuccess = () => {
        entries = request.result ?? {}
        if (change) {
          try {
            if (change(entries) !== false) store.put(entries, ownerId)
          } catch (cause) {
            error = cause
            transaction.abort()
          }
        }
      }
      transaction.oncomplete = () => resolve(entries)
      transaction.onabort = () => reject(error ?? transaction.error)
    })
  }
  return { read: access, write: access }
}
