import type { CustomObjectDef, Project } from '../model/model'

export type Snapshot = { project: Project; customObjects: CustomObjectDef[]; thumbnail?: string }
export type RemoteProject = { id: string; revision: number; updatedAt: string; snapshot: Snapshot }
export type Job = { mutationId: string; token?: string; revision: number; snapshot: Snapshot | null; blocked?: boolean; attempted?: boolean; failure?: number }
export type Entry = { id: string; remote?: RemoteProject; token?: string; jobs: Job[]; conflicts: Job[] }
export type Entries = Record<string, Entry>
export type ProfileStatus = 'loading' | 'synced' | 'pending' | 'offline' | 'conflict' | 'error'

export const entryFor = (entries: Entries, id: string): Entry =>
  Object.hasOwn(entries, id) ? entries[id] : { id, jobs: [], conflicts: [] }

export function currentToken(entry: Entry) {
  const local = entry.conflicts.at(-1) ?? entry.jobs.at(-1)
  if (local) return local.token ?? local.mutationId
  return entry.token ?? (entry.remote ? 'cloud:' + entry.remote.revision : undefined)
}

export function visibleSnapshot(entry: Entry): Snapshot | undefined {
  const local = entry.conflicts.at(-1) ?? entry.jobs.at(-1)
  if (local) return local.snapshot ?? (entry.conflicts.length || local.blocked ? entry.remote?.snapshot : undefined)
  return entry.remote?.snapshot
}

export function queueEdit(entry: Entry, job: Job, expected: string | undefined) {
  // A stale local editing tab must not cause another tab's changes to disappear.
  if (currentToken(entry) !== expected || entry.conflicts.length) {
    if (entry.conflicts.length && currentToken(entry) === expected) entry.conflicts.pop()
    entry.conflicts.push(job)
  } else {
    const previous = entry.jobs.at(-1)
    if (previous && (!previous.attempted || previous.failure)) entry.jobs.pop()
    entry.jobs.push({ ...job, revision: previous?.revision ?? entry.remote?.revision ?? 0 })
  }
}
