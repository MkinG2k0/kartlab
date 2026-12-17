import { templates } from './templates'
import { validPart, validSceneObject, type Project } from './model'
export const MAX_HISTORY = 30
export type History = { undo: Project[]; redo: Project[] }
let db: IDBDatabase
const prefix = 'kartlab.pending.'
const histPrefix = 'kartlab.history.'
// A synchronous journal covers the gap between a UI change and IDB commit,
// including a tab closed immediately after a keyboard shortcut.
function recover() {
  let keys: string[]
  try {
    keys = Object.keys(localStorage).filter((k) => k.startsWith(prefix))
  } catch {
    return
  }
  for (const key of keys) {
    try {
      const entry = localStorage.getItem(key)
      if (!entry) continue
      const { item, remove } = JSON.parse(entry)
      if (key === prefix + item.id) write(item, remove).catch(() => {})
    } catch {
      continue
    }
  }
}
export async function initialize(): Promise<Project[]> {
  db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('kartlab', 1)
    req.onupgradeneeded = () => {
      const table = req.result.createObjectStore('projects', { keyPath: 'id' })
      templates.forEach((p, i) => table.add({ ...p, star: i === 0, date: Date.now() - i }))
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  recover()
  return new Promise((resolve, reject) => {
    const req = db.transaction('projects').objectStore('projects').getAll()
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}
export function loadHistory(id: string): History {
  try {
    const raw = localStorage.getItem(histPrefix + id)
    if (!raw) return { undo: [], redo: [] }
    const parsed = JSON.parse(raw) as Partial<History>
    const ok = (list: unknown): list is Project[] =>
      Array.isArray(list) &&
      list.every(
        (x) =>
          x &&
          typeof x === 'object' &&
          typeof (x as Project).id === 'string' &&
          Array.isArray((x as Project).parts) &&
          (x as Project).parts.every(validPart) &&
          ((x as Project).objects === undefined ||
            (Array.isArray((x as Project).objects) && (x as Project).objects!.every(validSceneObject))),
      )
    return {
      undo: ok(parsed.undo) ? parsed.undo.slice(-MAX_HISTORY) : [],
      redo: ok(parsed.redo) ? parsed.redo.slice(-MAX_HISTORY) : [],
    }
  } catch {
    return { undo: [], redo: [] }
  }
}
export function saveHistory(id: string, hist: History) {
  let undo = hist.undo.slice(-MAX_HISTORY)
  let redo = hist.redo.slice(-MAX_HISTORY)
  for (;;) {
    try {
      localStorage.setItem(histPrefix + id, JSON.stringify({ undo, redo }))
      return
    } catch {
      if (undo.length > 1) undo = undo.slice(1)
      else if (redo.length > 1) redo = redo.slice(1)
      else if (undo.length || redo.length) {
        undo = []
        redo = []
      } else return
    }
  }
}
export function write(item: Project, remove = false) {
  const key = prefix + item.id
  const data = JSON.stringify({ item, remove })
  try {
    localStorage.setItem(key, data)
    if (remove) {
      localStorage.removeItem(histPrefix + item.id)
      localStorage.removeItem('kartlab.assembly.' + item.id)
    }
  } catch {
    /* IDB can still have space. */
  }
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('projects', 'readwrite')
    const store = tx.objectStore('projects')
    if (remove) store.delete(item.id)
    else store.put(item)
    tx.oncomplete = () => {
      try {
        if (localStorage.getItem(key) === data) localStorage.removeItem(key)
      } catch {
        /* Storage disabled */
      }
      resolve()
    }
    tx.onabort = () => reject(tx.error)
    tx.commit?.()
  })
}
