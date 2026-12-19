import { useLayoutEffect, useRef, useState } from 'react'
import type { Project } from '@/entities/project'
import { loadHistory, MAX_HISTORY, saveHistory, type History } from '@/entities/project/repository'
import { applyProjectRevision } from './applyProjectRevision'

type PreviewKind = 'corner' | 'slider'
type Preview = { kind: PreviewKind; base: Project; project: Project }

function sameRevision(a: Project, b: Project) {
  return a.id === b.id && a.date === b.date
}

/** The callback is the only persistence boundary. In a template editor it updates
 * the unpublished template scene instead of the user's project repository. */
export function useProjectTransactions(
  project: Project,
  save: (next: Project) => void,
  persistHistory: boolean,
) {
  const [history, setHistory] = useState<History>(() =>
    persistHistory ? loadHistory(project.id) : { undo: [], redo: [] },
  )
  const historyRef = useRef(history)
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
  }, [project.id, project.date])
  const writeHistory = (next: History) => {
    historyRef.current = next
    setHistory(next)
    if (persistHistory) saveHistory(project.id, next)
  }
  const assertIdle = () => {
    if (draftRef.current) throw Error('Сначала примените или отмените предварительное изменение')
  }
  const record = (change: Partial<Project>) => {
    const next = applyProjectRevision(project, change)
    setPreview(null)
    writeHistory({ undo: [...historyRef.current.undo, project].slice(-MAX_HISTORY), redo: [] })
    save(next)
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
      const { undo, redo } = historyRef.current
      const target = (forward ? redo : undo).at(-1)
      if (!target) return false
      writeHistory(
        forward
          ? { undo: [...undo, project].slice(-MAX_HISTORY), redo: redo.slice(0, -1) }
          : { undo: undo.slice(0, -1), redo: [...redo, project].slice(-MAX_HISTORY) },
      )
      save({ ...target, date: Math.max(Date.now(), project.date + 1) })
      return true
    },
  }
}
