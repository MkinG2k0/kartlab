import { useEffect, useState } from 'react'
import { cutProgressPrefix, type CutPlanningMode } from '@/features/manufacturing'

const storageVersion = 2
const storageKey = (projectId: string) => 'kartlab.reportTodo.' + projectId
type SavedChecklist = { version: number; enabled: boolean; done: string[] }

function loadChecklist(projectId: string) {
  try {
    const raw = localStorage.getItem(storageKey(projectId))
    if (raw) {
      const state = JSON.parse(raw) as Partial<SavedChecklist> | null
      const marks = Array.isArray(state?.done) ? state.done.filter((item) => typeof item === 'string') : []
      const currentVersion = state?.version === storageVersion
      // Old row numbers cannot be safely assigned to current cut geometry.
      return {
        enabled: Boolean(state?.enabled),
        done: new Set(currentVersion ? marks : []),
        resetLegacy: !currentVersion && marks.length > 0,
      }
    }
  } catch {
    /* Ignore malformed or unavailable storage. */
  }
  return { enabled: false, done: new Set<string>(), resetLegacy: false }
}

// ReportPage is mounted with the project ID as its React key.
export function useCutChecklist(projectId: string) {
  const [checklist, setChecklist] = useState(() => loadChecklist(projectId))
  const { enabled, done, resetLegacy } = checklist

  useEffect(() => {
    try {
      const state: SavedChecklist = { version: storageVersion, enabled, done: [...done] }
      localStorage.setItem(storageKey(projectId), JSON.stringify(state))
    } catch {
      /* Ignore storage quota/privacy errors. */
    }
  }, [projectId, enabled, done])

  return {
    enabled,
    done,
    resetLegacy,
    toggleEnabled: () => setChecklist((prev) => ({ ...prev, enabled: !prev.enabled })),
    toggle: (key: string) => setChecklist((prev) => {
      const next = new Set(prev.done)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return { ...prev, done: next }
    }),
    clear: (mode: CutPlanningMode) => setChecklist((prev) => ({
      ...prev,
      done: new Set([...prev.done].filter((key) => !key.startsWith(cutProgressPrefix(mode)))),
    })),
  }
}
