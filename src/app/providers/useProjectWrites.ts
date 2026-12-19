import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { projectWithStableSnapLinks, type Project } from '@/entities/project'
import {
  beginProjectWrite, listProjects, patchProjectMetadata, type ProjectPatch, type WriteOutcome,
} from '@/entities/project/repository'

function replace(list: Project[] | null, id: string, value?: Project) {
  const rest = (list ?? []).filter((p) => p.id !== id)
  return value ? [value, ...rest] : rest
}

export function useProjectWrites(
  setProjects: Dispatch<SetStateAction<Project[] | null>>,
  setFailed: Dispatch<SetStateAction<boolean>>,
  home: boolean, ready: boolean,
) {
  const [notice, setNotice] = useState<{ message: string; copy?: Project }>()
  const latest = useRef(new Map<string, number>())
  const generation = useRef(0)
  const channel = useRef<BroadcastChannel | null>(null)
  const lastWrite = useRef<Promise<void> | undefined>(undefined)
  useEffect(() => {
    if (!ready) return
    const changes = new BroadcastChannel('kartlab-projects')
    channel.current = changes
    let disposed = false
    const refresh = async () => {
      // Keep an open editor/report pinned to the revision actually rendered;
      // never rebase its draft/undo stack on a remote project.
      if (!home) return
      const version = generation.current
      try {
        const list = await listProjects()
        if (!disposed && version === generation.current) setProjects(list)
      } catch { if (!disposed) setFailed(true) }
    }
    void refresh()
    changes.onmessage = refresh
    window.addEventListener('focus', refresh)
    return () => {
      disposed = true
      changes.close()
      channel.current = null
      window.removeEventListener('focus', refresh)
    }
  }, [home, ready, setProjects, setFailed])

  function track(id: string, operation: Promise<WriteOutcome>) {
    const seq = ++generation.current
    latest.current.set(id, seq)
    const result = operation.then(({ current, conflict, copy }) => {
      ++generation.current
      if (latest.current.get(id) === seq) {
        latest.current.delete(id)
        setProjects((prev) => replace(prev, id, current))
      }
      if (copy) setProjects((prev) => replace(prev, copy.id, copy))
      channel.current?.postMessage(id)
      if (conflict) {
        const message = copy ? 'Проект изменён или удалён в другой вкладке. Ваши правки сохранены отдельно.'
          : 'Проект изменён или удалён в другой вкладке. Действие не применено.'
        setNotice({ message, copy })
        throw Error(message + (copy ? ' ' + copy.name : ''))
      }
    }, (error) => {
      setFailed(true)
      throw error
    })
    lastWrite.current = result
    // UI mutations are optimistic; the bridge can await the same rejection.
    void result.catch(() => {})
    return result
  }
  function update(source: Project, base: Project | null, remove = false) {
    const item = projectWithStableSnapLinks(source)
    const { next, committed } = beginProjectWrite(item, base, remove)
    if (!remove) setProjects((prev) => replace(prev, item.id, next))
    return track(item.id, committed)
  }
  function patch(id: string, value: ProjectPatch) {
    return track(id, patchProjectMetadata(id, value))
  }
  return { update, patch, notice, dismissNotice: () => setNotice(undefined), lastProjectWrite: () => lastWrite.current }
}
