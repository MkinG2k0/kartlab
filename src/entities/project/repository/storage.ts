import { templates } from './templates'
import { validPart, validSceneObject, type CustomObjectDef, type Project } from '../model/model'
import { projectWithStableSnapLinks } from '../model/objectSnapIdentity'
export const MAX_HISTORY = 30
export type History = { undo: Project[]; redo: Project[] }
let db: IDBDatabase
const prefix = 'kartlab.pending.'
const customPrefix = 'kartlab.custom_pending.'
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
function recoverCustomObjects() {
  let keys: string[]
  try {
    keys = Object.keys(localStorage).filter((k) => k.startsWith(customPrefix))
  } catch {
    return
  }
  for (const key of keys) {
    try {
      const entry = localStorage.getItem(key)
      if (!entry) continue
      const { item, remove } = JSON.parse(entry)
      if (key === customPrefix + item.id) writeCustomObject(item, remove).catch(() => {})
    } catch {
      continue
    }
  }
}
export async function initialize(): Promise<Project[]> {
  db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('kartlab', 4)
    req.onupgradeneeded = (ev) => {
      const idb = req.result
      if (!idb.objectStoreNames.contains('projects')) {
        const table = idb.createObjectStore('projects', { keyPath: 'id' })
        templates.forEach((p, i) => table.add({ ...p, star: i === 0, date: Date.now() - i }))
      } else if (ev.oldVersion < 4) {
        const table = req.transaction!.objectStore('projects')
        const getAllReq = table.getAll()
        getAllReq.onsuccess = () => {
          const existing = (getAllReq.result ?? []) as Project[]
          const existingIds = new Set(existing.map((p) => p.id))
          const existingNames = new Set(existing.map((p) => p.name))
          templates.forEach((tpl, i) => {
            if (!existingIds.has(tpl.id) && !existingNames.has(tpl.name)) {
              table.add({ ...tpl, star: false, date: Date.now() - i })
            }
          })
        }
      }
      if (!idb.objectStoreNames.contains('custom_objects')) {
        idb.createObjectStore('custom_objects', { keyPath: 'id' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  recover()
  recoverCustomObjects()
  // Migrate old label-only references while the original template labels
  // still exist, including unopened projects. Read and write in the same
  // transaction so another tab's project edits are not overwritten.
  return new Promise<Project[]>((resolve, reject) => {
    const tx = db.transaction(['projects', 'custom_objects'], 'readwrite')
    const projectsStore = tx.objectStore('projects')
    const projectsReq = projectsStore.getAll()
    const defsReq = tx.objectStore('custom_objects').getAll()
    let projects: Project[] = []
    let definitions = new Map<string, CustomObjectDef>()
    let migrated = false
    const migrate = () => {
      if (migrated || projectsReq.readyState !== 'done' || defsReq.readyState !== 'done' ||
          projectsReq.error || defsReq.error) return
      migrated = true
      definitions = new Map((defsReq.result as CustomObjectDef[]).map((def) => [def.id, def]))
      projects = (projectsReq.result as Project[]).map((project) => {
        const updated = projectWithStableSnapLinks(project, (id) => id ? definitions.get(id) : undefined)
        if (updated !== project) projectsStore.put(updated)
        return updated
      })
    }
    projectsReq.onsuccess = defsReq.onsuccess = migrate
    tx.onabort = () => reject(tx.error)
    tx.oncomplete = () => {
      migrateSnapHistory(definitions)
      resolve(projects)
    }
  })
}
export async function initializeCustomObjects(): Promise<CustomObjectDef[]> {
  if (!db) await initialize()
  return new Promise((resolve, reject) => {
    const req = db.transaction('custom_objects').objectStore('custom_objects').getAll()
    req.onsuccess = () => resolve(req.result ?? [])
    req.onerror = () => reject(req.error)
  })
}
export function writeCustomObject(item: CustomObjectDef, remove = false, expectedDate?: number) {
  if (expectedDate !== undefined) {
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction('custom_objects', 'readwrite')
      const store = tx.objectStore('custom_objects')
      const request = store.get(item.id)
      request.onsuccess = () => {
        if (request.result?.date !== expectedDate) {
          tx.abort()
          return
        }
        store.put(item)
      }
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error ?? Error('Шаблон изменился. Откройте свежую версию.'))
    })
  }
  const key = customPrefix + item.id
  const data = JSON.stringify({ item, remove })
  try {
    localStorage.setItem(key, data)
  } catch {
    /* IDB can still have space. */
  }
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('custom_objects', 'readwrite')
    const store = tx.objectStore('custom_objects')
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
function migrateSnapHistory(definitions: Map<string, CustomObjectDef>) {
  if (!definitions.size) return
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(histPrefix)) continue
      try {
        const raw = localStorage.getItem(key)
        if (!raw) continue
        const { undo, redo } = JSON.parse(raw) as Partial<History>
        if (!Array.isArray(undo) || !Array.isArray(redo)) continue
        let changed = false
        const migrate = (project: Project) => {
          if (!project || typeof project !== 'object') return project
          const updated = projectWithStableSnapLinks(project, (id) => id ? definitions.get(id) : undefined)
          changed ||= updated !== project
          return updated
        }
        const updated = { undo: undo.map(migrate), redo: redo.map(migrate) }
        if (changed) localStorage.setItem(key, JSON.stringify(updated))
      } catch {
        // History is best-effort; do not make a project unavailable if the
        // browser refuses a storage write or an old snapshot is malformed.
      }
    }
  } catch {
    // Local storage is disabled.
  }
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
      undo: ok(parsed.undo) ? parsed.undo.slice(-MAX_HISTORY).map((project) => projectWithStableSnapLinks(project)) : [],
      redo: ok(parsed.redo) ? parsed.redo.slice(-MAX_HISTORY).map((project) => projectWithStableSnapLinks(project)) : [],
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
