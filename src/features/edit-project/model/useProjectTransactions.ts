import { useLayoutEffect, useRef, useState } from 'react'
import { uid, type Project } from '@/entities/project'
import { loadHistory, MAX_HISTORY, projectRevision, saveHistory, type History } from '@/entities/project/repository'
import { applyProjectRevision } from './applyProjectRevision'

type PreviewKind = 'corner' | 'slider'
type Preview = { kind: PreviewKind; base: Project; project: Project }
type HistoryScope = { id: string; owner?: string; revision: string; history: History }
const emptyHistory: History = { undo: [], redo: [] }

function sameRevision(a: Project, b: Project) {
  return a.id === b.id && a.date === b.date && a.storageRevision === b.storageRevision
}

/** The callback is the only persistence boundary. In a template editor it updates
 * the unpublished template scene instead of the user's project repository. */
export function useProjectTransactions(
  project: Project,
  save: (next: Project) => void | Promise<void>,
  persistHistory: boolean,
  owner?: string,
) {
  const { id, storageRevision } = project
  const revision = projectRevision(project)
  const loadScope = (): HistoryScope => ({
    id, owner, revision, history: persistHistory ? loadHistory(id, storageRevision, owner) : emptyHistory,
  })
  const [scope, setScope] = useState(loadScope)
  const historyRef = useRef(scope)
  // The rendered base is allowed until React applies our own optimistic head.
  // Any other revision must never inherit the draft's undo or redo snapshots.
  const matches = (entry: HistoryScope) => entry.id === id && entry.owner === owner && (
    !persistHistory || entry.revision === revision || entry.history.head === revision
  )
  const currentHistory = () => matches(historyRef.current) ? historyRef.current.history : loadScope().history
  const history = matches(scope) ? scope.history : emptyHistory
  useLayoutEffect(() => {
    if (!persistHistory) return
    const previous = historyRef.current
    if (previous.id === id && previous.owner === owner && previous.revision === revision) return
    const next = matches(previous) ? { ...previous, revision } : loadScope()
    historyRef.current = next
    setScope(next)
  }, [id, owner, revision, persistHistory])
  const [draft, setDraft] = useState<Preview | null>(null)
  // Reading the latest preview synchronously also makes pointerup + blur idempotent.
  const draftRef = useRef(draft)
  const setPreview = (next: Preview | null) => {
    draftRef.current = next
    setDraft(next)
  }
  const active = draft && sameRevision(draft.base, project) ? draft : null
  useLayoutEffect(() => {
    if (draftRef.current && !sameRevision(draftRef.current.base, project)) setPreview(null)
  }, [project.id, project.date, project.storageRevision])
  const persist = (projectNext: Project, next: History) => {
    const committed = save(projectNext)
    const nextScope = { id, owner, revision, history: next }
    historyRef.current = nextScope
    setScope(nextScope)
    // A rejected stale edit must not erase the other tab's committed undo stack.
    if (persistHistory) void Promise.resolve(committed).then(() => saveHistory(project.id, next, owner), () => {})
  }
  const assertIdle = () => {
    if (draftRef.current) throw Error('Сначала примените или отмените предварительное изменение')
  }
  const record = (change: Partial<Project>) => {
    const next = applyProjectRevision(project, change)
    if (persistHistory) next.storageRevision = uid()
    setPreview(null)
    persist(next, { undo: [...currentHistory().undo, project].slice(-MAX_HISTORY), redo: [], head: next.storageRevision })
  }
  return {
    visible: active?.project ?? project,
    kind: active?.kind,
    history,
    assertIdle,
    preview(kind: PreviewKind, next: Project) {
      if (draftRef.current && draftRef.current.kind !== kind) return
      setPreview({ kind, base: project, project: next })
    },
    cancel: () => setPreview(null),
    apply(kind: PreviewKind, change?: Partial<Project>) {
      const current = draftRef.current
      if (!current || current.kind !== kind || !sameRevision(current.base, project)) return false
      record(change ?? current.project)
      return true
    },
    commit(change: Partial<Project>) {
      assertIdle()
      record(change)
    },
    travel(forward: boolean) {
      assertIdle()
      const { undo, redo } = currentHistory()
      const target = (forward ? redo : undo).at(-1)
      if (!target) return false
      const next = { ...target, star: project.star, date: Math.max(Date.now(), project.date + 1), storageRevision: persistHistory ? uid() : undefined }
      persist(next,
        forward
          ? { undo: [...undo, project].slice(-MAX_HISTORY), redo: redo.slice(0, -1), head: next.storageRevision }
          : { undo: undo.slice(0, -1), redo: [...redo, project].slice(-MAX_HISTORY), head: next.storageRevision },
      )
      return true
    },
  }
}
