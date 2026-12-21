import { useEffect, useMemo, useRef, useState } from 'react'
import type { CustomObjectDef, Project } from '../model/model'
import { validWorkspaceState, type WorkspaceSlot } from '../model/workspaceState'
import { portableProject } from '../repository/backup'
import { profileApi } from './api'
import { profileCache } from './cache'
import { currentToken, entryFor, visibleSnapshot, type Entries, type ProfileStatus, type Snapshot } from './contracts'
import { profileEngine } from './engine'

const safeUuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const noEntries: Entries = {}
const noCustomObjects: CustomObjectDef[] = []

export function useProfileProjects(ownerId?: string) {
  const [view, setView] = useState<{ ownerId: string; entries: Entries; status: ProfileStatus }>()
  const control = useRef<{ ownerId: string; engine: ReturnType<typeof profileEngine> } | undefined>(undefined)
  useEffect(() => {
    if (!ownerId) return
    const abort = new AbortController()
    const engine = profileEngine(profileCache(ownerId), profileApi(ownerId), abort.signal, (next) => {
      setView({ ...next, ownerId })
    })
    control.current = { ownerId, engine }
    function refresh() { void engine.refresh() }
    function becameVisible() { if (document.visibilityState === 'visible') refresh() }
    refresh()
    window.addEventListener('online', refresh)
    document.addEventListener('visibilitychange', becameVisible)
    return () => {
      abort.abort()
      if (control.current?.engine === engine) control.current = undefined
      setView((previous) => previous?.ownerId === ownerId ? undefined : previous)
      window.removeEventListener('online', refresh)
      document.removeEventListener('visibilitychange', becameVisible)
    }
  }, [ownerId])

  const selected = ownerId && view?.ownerId === ownerId ? view : undefined
  const entries = selected?.entries ?? noEntries
  const status = selected?.status ?? (ownerId ? 'loading' : 'synced')
  const projects = useMemo(() => Object.values(entries).flatMap((entry) => {
    const snapshot = visibleSnapshot(entry)
    return snapshot ? [{ ...snapshot.project, storageRevision: currentToken(entry) }] : []
  }), [entries])
  const active = () => {
    if (!ownerId || control.current?.ownerId !== ownerId) throw new Error('Войдите, чтобы сохранить проект в профиле')
    return control.current.engine
  }

  return {
    projects,
    status,
    conflicts: Object.values(entries).filter((entry) => entry.conflicts.length || entry.jobs[0]?.blocked).map((entry) => entry.id),
    conflictFor(id: string): 'edit' | 'delete' | undefined {
      const entry = entryFor(entries, id)
      if (!entry.conflicts.length && !entry.jobs[0]?.blocked) return undefined
      return (entry.conflicts.at(-1) ?? entry.jobs.at(-1))?.snapshot ? 'edit' : 'delete'
    },
    customObjectsFor: (id: string) => visibleSnapshot(entryFor(entries, id))?.customObjects ?? noCustomObjects,
    thumbnailFor: (id: string) => visibleSnapshot(entryFor(entries, id))?.thumbnail,
    errorFor(id: string) {
      switch (entryFor(entries, id).jobs[0]?.failure) {
        case 413: return 'Проект превышает допустимый размер и сохранён только на этом устройстве.'
        case 507: return 'Место в профиле закончилось. Проект сохранён только на этом устройстве.'
        case 400:
        case 422: return 'Сервер отклонил данные проекта. Копия осталась на этом устройстве.'
        default: return undefined
      }
    },
    statusFor(id: string): ProfileStatus {
      const entry = entryFor(entries, id)
      if (entry.conflicts.length || entry.jobs[0]?.blocked) return 'conflict'
      if (entry.jobs[0]?.failure) return 'error'
      if (entry.jobs.length) return status === 'offline' || status === 'error' ? status : 'pending'
      return status === 'offline' || status === 'error' || status === 'loading' ? status : 'synced'
    },
    async put(project: Project, dependencies: CustomObjectDef[], thumbnail?: string, baseProject?: Project, ownedDefinitions?: CustomObjectDef[]) {
      const entry = entryFor(entries, project.id)
      const before = visibleSnapshot(entry)
      const definitions = new Map((ownedDefinitions ?? before?.customObjects ?? []).map((definition) => [definition.id, definition]))
      const used = new Set((project.objects ?? []).filter((object) => object.type === 'custom').map((object) => object.customId))
      for (const definition of [...(project.customDefs ?? []), ...dependencies]) {
        if (used.has(definition.id) && !definitions.has(definition.id)) definitions.set(definition.id, definition)
      }
      const { customDefs: _embedded, ...snapshotProject } = portableProject(project, [...definitions.values()])
      const customObjects = [...definitions.values()]
      const snapshot: Snapshot = { project: snapshotProject, customObjects }
      const image = thumbnail ?? before?.thumbnail
      if (image && image.length <= 1_000_000 && /^data:image\/(png|jpeg|webp);base64,/.test(image)) snapshot.thumbnail = image
      if (snapshot.thumbnail && new Blob([JSON.stringify(snapshot)]).size > 3_720_000) delete snapshot.thumbnail
      const expected = baseProject?.storageRevision ?? project.storageRevision
      // The editor creates its history head before calling save; the durable
      // optimistic row must expose this same token through acknowledgment.
      const mutationId = project.storageRevision && project.storageRevision !== expected && safeUuid.test(project.storageRevision)
        ? project.storageRevision : crypto.randomUUID()
      return active().change(project.id, { snapshot, mutationId, revision: 0 }, expected, Boolean(expected))
    },
    async setWorkspaceSlot(id: string, slot: WorkspaceSlot, value: string | null) {
      // Validate even deletes; an unknown key must never affect persisted data.
      if (!validWorkspaceState({ [slot]: value ?? '{}' })) throw new Error('Недопустимые настройки проекта')
      return active().amend(id, (current) => {
        if ((current.project.workspaceState?.[slot] ?? null) === value) return
        const work = { ...current.project.workspaceState }
        if (value === null) delete work[slot]
        else work[slot] = value
        if (!validWorkspaceState(work)) throw new Error('Слишком много настроек проекта')
        return { ...current, project: { ...current.project, workspaceState: work } }
      })
    },
    async remove(project: Project) {
      return active().change(project.id, { snapshot: null, mutationId: crypto.randomUUID(), revision: 0 }, project.storageRevision)
    },
    async retry() { return active().retry() },
    async resolve(projectId: string, strategy: 'keep-local' | 'use-remote') {
      return active().resolve(projectId, strategy)
    },
  }
}
