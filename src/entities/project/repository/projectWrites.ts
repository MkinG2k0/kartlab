import { uid, validProject, type Project } from '../model/model'

export const projectRevision = (p: Project) => p.storageRevision ?? 'legacy:' + p.date
export type ProjectPatch = { name: string } | { star: boolean }
export type WriteOutcome = { current?: Project; conflict?: true; copy?: Project }

type Entry = { version: 2; token: string; expected: string | null; item: Project; remove: boolean }
const prefix = 'kartlab.pending.'

const transact = <T>(db: IDBDatabase, run: (store: IDBObjectStore, result: (value: T) => void, deleted: IDBObjectStore) => void) =>
  new Promise<T>((resolve, reject) => {
    const tx = db.transaction(['projects', 'deleted_projects'], 'readwrite')
    let value: T
    tx.onabort = () => reject(tx.error ?? Error('Не удалось сохранить проект'))
    tx.oncomplete = () => resolve(value)
    run(tx.objectStore('projects'), (next) => { value = next }, tx.objectStore('deleted_projects'))
  })

function journalKeys() {
  try { return Object.keys(localStorage).filter((key) => key.startsWith(prefix)) }
  catch { return [] }
}

function apply(db: IDBDatabase, entry: Entry, legacy = false): Promise<WriteOutcome> {
  const { item, expected, token, remove } = entry
  return transact(db, (store, finish, deleted) => {
    const tombstone = deleted.get(item.id)
    const read = store.get(item.id)
    read.onsuccess = () => {
      const current: Project | undefined = read.result
      if (!legacy && current?.storageRevision === token) return finish({ current }) // already committed
      if (!legacy && remove && !current && tombstone.result === token) return finish({}) // already deleted
      if (!legacy && !tombstone.result && (current ? projectRevision(current) : null) === expected) {
        if (remove) {
          store.delete(item.id)
          // A crashed tab can replay a create after its project was deleted.
          // Retire that identity atomically without keeping deleted geometry.
          deleted.put(token, item.id)
          finish({})
        } else {
          const next = { ...item, star: current ? current.star : item.star, storageRevision: token }
          store.put(next)
          finish({ current: next })
        }
        return
      }
      if (remove) return finish({ current, conflict: true }) // never resurrect or delete a newer version

      // Unknown-base legacy journal entries and concurrent edits are recoverable
      // as separate projects. Deterministic identity makes replay idempotent.
      const id = 'recovered-' + token
      const retiredCopy = deleted.get(id)
      const copyReq = store.get(id)
      copyReq.onsuccess = () => {
        if (retiredCopy.result) return finish({ current, conflict: true })
        const copy: Project = copyReq.result ?? {
          ...item, id, storageRevision: uid(), name: item.name + ' · восстановленная копия', star: false,
        }
        if (!copyReq.result) store.add(copy)
        finish({ current, conflict: true, copy })
      }
    }
  })
}

async function commitJournal(db: IDBDatabase, key: string, raw: string, entry: Entry, legacy = false) {
  const outcome = await apply(db, entry, legacy)
  try {
    if (localStorage.getItem(key) === raw) localStorage.removeItem(key)
    if (entry.remove && !outcome.conflict) {
      localStorage.removeItem('kartlab.history.' + entry.item.id)
      localStorage.removeItem('kartlab.assembly.' + entry.item.id)
    }
  } catch { /* IndexedDB is authoritative. */ }
  return outcome
}

export function saveProject(db: IDBDatabase, item: Project, base: Project | null, remove = false) {
  const token = !base || remove || !item.storageRevision || item.storageRevision === base?.storageRevision
    ? uid() : item.storageRevision
  const next = { ...item, storageRevision: token }
  const entry: Entry = { version: 2, token, item: next, expected: base ? projectRevision(base) : null, remove }
  const key = prefix + token
  const raw = JSON.stringify(entry)
  try { localStorage.setItem(key, raw) } catch { /* IDB may still have space. */ }
  return { next, committed: commitJournal(db, key, raw, entry) }
}

export function patchMetadata(db: IDBDatabase, id: string, patch: ProjectPatch): Promise<WriteOutcome> {
  // Start the transaction immediately; only acknowledge a metadata patch after commit.
  return transact(db, (store, finish) => {
    const req = store.get(id)
    req.onsuccess = () => {
      const current: Project | undefined = req.result
      if (!current) return finish({ conflict: true })
      // Favorites do not affect geometry/history. Geometry writes retain the
      // authoritative star; renames, however, participate in revision checks.
      const next = 'name' in patch
        ? { ...current, name: patch.name, date: Math.max(Date.now(), current.date + 1), storageRevision: uid() }
        : { ...current, star: patch.star }
      store.put(next)
      finish({ current: next })
    }
  })
}

export async function recoverProjectWrites(db: IDBDatabase) {
  const pending = new Map<string, { key: string; raw: string; entry: Entry; legacy: boolean }>()
  for (const key of journalKeys()) {
    try {
      const raw = localStorage.getItem(key)
      if (!raw) continue
      const parsed = JSON.parse(raw)
      if (typeof parsed.item?.id !== 'string' || !validProject(parsed.item)) continue
      const legacy = parsed.version === undefined && key === prefix + parsed.item.id
      if (!legacy && (parsed.version !== 2 || typeof parsed.token !== 'string' || key !== prefix + parsed.token ||
          typeof parsed.remove !== 'boolean' || (parsed.expected !== null && typeof parsed.expected !== 'string'))) continue
      const entry: Entry = legacy
        ? { version: 2, token: 'legacy-' + parsed.item.id, expected: null, item: parsed.item, remove: !!parsed.remove }
        : parsed
      pending.set(entry.token, { key, raw, entry, legacy })
    } catch { /* Malformed entries cannot authorize writes. */ }
  }
  // Recover ancestors before dependent optimistic edits even if storage enumerates out of order.
  const deferred = new Set<string>()
  for (const token of [...pending.keys()]) {
    const chain = []
    let current = pending.get(token)
    while (current) {
      pending.delete(current.entry.token)
      chain.push(current)
      current = current.entry.expected ? pending.get(current.entry.expected) : undefined
    }
    for (const { key, raw, entry, legacy } of chain.reverse()) {
      if (entry.expected && deferred.has(entry.expected)) {
        deferred.add(entry.token)
        continue
      }
      try {
        if (localStorage.getItem(key) === raw) await commitJournal(db, key, raw, entry, legacy)
      } catch {
        // Keep this entry and dependent edits for retry, but let other
        // projects and the authoritative library load normally.
        deferred.add(entry.token)
      }
    }
  }
  return deferred.size > 0
}
