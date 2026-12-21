import { ProfileRequestError, type ProfileApi } from './api'
import type { ProfileCache } from './cache'
import { currentToken, entryFor, queueEdit, visibleSnapshot, type Entries, type Entry, type Job, type ProfileStatus, type RemoteProject, type Snapshot } from './contracts'

type State = { entries: Entries; status: ProfileStatus }

function reconcile(entries: Entries, projects: RemoteProject[]) {
  const remote = new Map(projects.map((row) => [row.id, row]))
  for (const id of Object.keys(entries)) {
    const entry = entries[id]
    const latest = remote.get(id)
    if (!latest && !entry.jobs.length && !entry.conflicts.length) {
      delete entries[id]
      continue
    }
    if (entry.remote?.revision !== latest?.revision) entry.token = undefined
    entry.remote = latest
  }
  for (const project of projects) {
    if (!Object.hasOwn(entries, project.id)) {
      Object.defineProperty(entries, project.id, {
        value: { id: project.id, remote: project, jobs: [], conflicts: [] },
        enumerable: true, writable: true, configurable: true,
      })
    }
  }
}

function complete(entry: Entry, job: Job, remote: RemoteProject | undefined) {
  if (entry.jobs[0]?.mutationId !== job.mutationId) return
  entry.jobs.shift()
  entry.remote = remote
  entry.token = remote ? (job.token ?? job.mutationId) : undefined
  if (entry.jobs[0]) entry.jobs[0].revision = remote?.revision ?? 0
}

export function profileEngine(
  cache: ProfileCache, api: ProfileApi, signal: AbortSignal, notify: (state: State) => void,
) {
  let state: State = { entries: {}, status: 'loading' }
  let refreshRequested = false
  let unauthorized = false
  let draining: Promise<void> | undefined
  let timer: ReturnType<typeof setTimeout> | undefined

  const emit = (entries: Entries, status = state.status) => {
    if (signal.aborted) return
    state = { entries, status }
    notify(state)
  }
  const write = async (change: (entries: Entries) => void | false) => {
    // Already-started writes finish when switching accounts, under the old owner key.
    const entries = await cache.write(change)
    emit(entries)
    return entries
  }
  async function refresh() {
    const projects = await api.list(signal)
    unauthorized = false
    signal.throwIfAborted()
    await write((entries) => reconcile(entries, projects))
  }

  async function run() {
    try {
      if (!unauthorized) emit(await cache.read())
      if (refreshRequested) {
        refreshRequested = false
        await refresh()
      }
      while (!signal.aborted) {
        const entry = Object.values(state.entries).find((item) => item.jobs[0] && !item.jobs[0].blocked && !item.jobs[0].failure && !item.conflicts.length)
        if (!entry) break
        const candidate = entry.jobs[0]
        const latest = await write((entries) => {
          const head = entryFor(entries, entry.id).jobs[0]
          if (head?.mutationId === candidate.mutationId) head.attempted = true
        })
        const job = entryFor(latest, entry.id).jobs[0]
        if (job?.mutationId !== candidate.mutationId) continue
        if (!job.snapshot && job.revision === 0) {
          await write((entries) => complete(entryFor(entries, entry.id), job, undefined))
          continue
        }
        try {
          signal.throwIfAborted()
          const remote = await api.apply(entry.id, job, signal)
          await write((entries) => complete(entryFor(entries, entry.id), job, remote))
        } catch (error) {
          if (error instanceof ProfileRequestError && [400, 413, 422, 507].includes(error.status)) {
            await write((entries) => {
              const head = entryFor(entries, entry.id).jobs[0]
              if (head?.mutationId !== job.mutationId) return
              // A newer pending snapshot can replace a rejected request without advancing CAS.
              if (entries[entry.id].jobs[1]) {
                entries[entry.id].jobs.shift()
                entries[entry.id].jobs[0].revision = head.revision
              } else head.failure = error.status
            })
            continue
          }
          if (!(error instanceof ProfileRequestError) || ![409, 404].includes(error.status)) throw error
          // 404 after a previously acknowledged DELETE means the same end state.
          if (error.status === 404 && !job.snapshot) {
            await write((entries) => complete(entryFor(entries, entry.id), job, undefined))
            continue
          }
          await write((entries) => {
            const head = entryFor(entries, entry.id).jobs[0]
            if (head?.mutationId === job.mutationId) head.blocked = true
          })
          await refresh()
        }
      }
      if (!signal.aborted) {
        const anyConflict = Object.values(state.entries).some((entry) => entry.conflicts.length || entry.jobs[0]?.blocked)
        const anyFailure = Object.values(state.entries).some((entry) => entry.jobs[0]?.failure)
        emit(state.entries, anyConflict ? 'conflict' : anyFailure ? 'error' : 'synced')
      }
    } catch (error) {
      if (error instanceof ProfileRequestError && error.status === 401) { unauthorized = true; emit({}, 'error') }
      else emit(state.entries, error instanceof ProfileRequestError && error.status < 500 ? 'error' : 'offline')
    }
  }

  async function drain(refreshFirst: boolean) {
    if (signal.aborted) return
    refreshRequested ||= refreshFirst
    if (timer !== undefined) clearTimeout(timer)
    timer = undefined
    if (draining) {
      await draining
      if (refreshRequested && !signal.aborted) return drain(false)
      if (state.status === 'pending') return drain(false)
      return
    }
    draining = run()
    try { await draining } finally { draining = undefined }
  }

  function schedule() {
    if (signal.aborted) return
    if (timer !== undefined) clearTimeout(timer)
    timer = setTimeout(() => { void drain(false) }, 320)
  }

  signal.addEventListener('abort', () => clearTimeout(timer), { once: true })
  return {
    refresh: () => drain(true),
    async retry() {
      signal.throwIfAborted()
      if (unauthorized) return drain(true)
      await write((entries) => {
        for (const entry of Object.values(entries)) if (entry.jobs[0]?.failure) delete entry.jobs[0].failure
      })
      return drain(true)
    },
    async change(id: string, job: Job, expected: string | undefined, preserveWorkspace = false) {
      signal.throwIfAborted()
      if (unauthorized) throw new ProfileRequestError(401)
      await write((entries) => {
        const entry = entryFor(entries, id)
        Object.defineProperty(entries, id, { value: entry, enumerable: true, writable: true, configurable: true })
        const current = visibleSnapshot(entry)
        if (preserveWorkspace && job.snapshot && current && currentToken(entry) === expected) {
          const state = current.project.workspaceState
          if (state) job.snapshot.project.workspaceState = state
          else delete job.snapshot.project.workspaceState
        }
        queueEdit(entry, job, expected)
      })
      emit(state.entries, 'pending')
      schedule()
    },
    async amend(id: string, edit: (snapshot: Snapshot) => Snapshot | undefined) {
      signal.throwIfAborted()
      if (unauthorized) throw new ProfileRequestError(401)
      let changed = false
      await write((entries) => {
        if (!Object.hasOwn(entries, id)) throw new Error('Проект не найден в профиле')
        const entry = entries[id]
        const pending = entry.conflicts.at(-1) ?? entry.jobs.at(-1)
        const current = visibleSnapshot(entry)
        if (!current || (pending && !pending.snapshot)) throw new Error('Проект был удалён')
        const snapshot = edit(current)
        if (!snapshot) return false
        const token = currentToken(entry)
        queueEdit(entry, { snapshot, mutationId: crypto.randomUUID(), token, revision: 0 }, token)
        changed = true
      })
      if (changed) {
        emit(state.entries, 'pending')
        schedule()
      }
    },
    async resolve(id: string, strategy: 'keep-local' | 'use-remote') {
      signal.throwIfAborted()
      if (draining) await draining
      // Only a successful refresh establishes the latest revision for conflict resolution.
      await refresh()
      await write((entries) => {
        const entry = entryFor(entries, id)
        if (!(entry.conflicts.length || entry.jobs[0]?.blocked)) return
        const candidates = [...entry.jobs.slice(-1), ...entry.conflicts]
        const latest = candidates.at(-1)
        entry.conflicts = []
        entry.jobs = []
        if (strategy !== 'keep-local') return
        if (latest?.snapshot === null && entry.remote) {
          entry.jobs.push({ snapshot: null, revision: entry.remote.revision, mutationId: crypto.randomUUID() })
        }
        for (const candidate of candidates) {
          if (!candidate.snapshot) continue
          const copyId = crypto.randomUUID()
          const snapshot = {
            ...candidate.snapshot,
            project: {
              ...candidate.snapshot.project, id: copyId, date: Date.now(),
              name: candidate.snapshot.project.name.slice(0, 130) + ' (конфликтная копия)',
            },
          }
          entries[copyId] = {
            id: copyId, conflicts: [],
            jobs: [{ snapshot, revision: 0, mutationId: crypto.randomUUID() }],
          }
        }
      })
      await drain(false)
    },
  }
}
