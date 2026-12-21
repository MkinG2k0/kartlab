import { useMemo, useRef, useState } from 'react'
import { uid, type CustomObjectDef, type Project } from '@/entities/project'
import { deviceProjectWorkspaceState, restoreDeviceProjectWorkspaceState, type WorkspaceSlot } from '@/entities/project/workspace'
import { setCustomObjectRegistry } from '@/entities/project/catalog'
import {
  CustomObjectAlreadyExistsError, planProjectImport, portableProject, ProjectImportError,
  useProfileProjects, type ProjectPatch,
} from '@/entities/project/repository'
import type { useProjectRepository } from './useProjectRepository'

type Scope = 'profile' | 'local'
const labels = {
  loading: 'Загрузка профиля…', synced: 'Сохранено в профиле', pending: 'Ожидает синхронизации',
  offline: 'Нет связи с профилем', conflict: 'Конфликт версий', error: 'Ошибка синхронизации',
}
const none: CustomObjectDef[] = []
function combine(base: CustomObjectDef[], override: CustomObjectDef[]) {
  const result = new Map(base.map(def => [def.id, def]))
  for (const def of override) result.set(def.id, def)
  return [...result.values()]
}

/** Profile projects never enter the device-wide local project/definition tables. */
export function useWorkspaceRepository(
  device: ReturnType<typeof useProjectRepository>, owner: string | undefined, routeId: string, anchor: string,
) {
  const cloud = useProfileProjects(owner)
  const [preferred, select] = useState<Scope>(owner ? 'profile' : 'local')
  const [writeError, setWriteError] = useState('')
  const activeId = anchor || routeId
  const activeCloud = cloud.projects.find(p => p.id === activeId)
  const scope: Scope = !owner ? 'local' : !activeId ? preferred : activeCloud ? 'profile'
    : device.projects?.some(p => p.id === activeId) ? 'local' : preferred
  const profile = scope === 'profile'
  const projects = profile ? cloud.projects : device.projects
  const localLibrary = device.customObjects ?? none
  const ownedDefs = activeCloud ? cloud.customObjectsFor(activeCloud.id) : none
  const customObjects = useMemo(() => combine(localLibrary, ownedDefs), [localLibrary, ownedDefs])
  // Geometry helpers and their workers currently consume a single active registry;
  // select it before geometry is read on a new project or account.
  setCustomObjectRegistry(customObjects)
  const last = useRef<Promise<void> | undefined>(undefined)
  function track(action: Promise<void>) {
    last.current = action
    void action.catch((err: unknown) => setWriteError(err instanceof Error ? err.message : 'Не удалось сохранить изменения.'))
    return action
  }
  function definitionsFor(id: string) {
    return cloud.projects.some(p => p.id === id) ? combine(localLibrary, cloud.customObjectsFor(id)) : localLibrary
  }
  function update(p: Project, base: Project | null, remove = false) {
    if (!profile) return device.update(p, base, remove)
    return track(remove ? cloud.remove(base ?? p) : cloud.put(p, definitionsFor(p.id), undefined, base ?? undefined))
  }
  function patch(id: string, value: ProjectPatch) {
    const current = cloud.projects.find(p => p.id === id)
    if (!profile) return device.patch(id, value)
    if (!current) return Promise.reject(new Error('Проект не найден в профиле.'))
    return update({ ...current, ...value, date: Date.now() }, current)
  }
  async function saveInto(input: Project, target: Scope) {
    const library = device.customObjects ?? []
    const { project, definitionsToCreate, restoredVersions, missingTemplates } = planProjectImport(input, library)
    // An import never inherits the source browser's revision or overwrites an existing project.
    delete project.storageRevision
    if (target === 'profile') {
      if (!owner || cloud.projects.some(p => p.id === project.id)) throw new Error('В профиле уже есть проект с таким ID.')
      await track(cloud.put(project, [...library, ...definitionsToCreate]))
    } else {
      try {
        for (const definition of definitionsToCreate) await device.saveCustomObject(definition, null)
      } catch (error) {
        if (error instanceof CustomObjectAlreadyExistsError) throw new ProjectImportError(error.message, { cause: error })
        throw new ProjectImportError('Не удалось сохранить шаблоны из файла проекта.', { cause: error })
      }
      await device.update(project, null)
      restoreDeviceProjectWorkspaceState(project)
    }
    return { project, restoredVersions, missingTemplates }
  }
  function create(p: Project) {
    // Includes home actions, file import, community copies and MCP.
    return saveInto(p, scope)
  }
  async function transfer(p: Project) {
    const target = profile ? 'local' : 'profile'
    const copy = { ...portableProject(p, definitionsFor(p.id)), id: uid(), date: Date.now() }
    if (!profile) copy.workspaceState = deviceProjectWorkspaceState(p)
    await saveInto(copy, target)
    select(target)
  }
  function saveCustomObject(def: CustomObjectDef, expected?: number | null, remove = false) {
    if (!activeCloud) return device.saveCustomObject(def, expected, remove)
    const previous = customObjects.find(d => d.id === def.id)
    if ((expected === null && previous) || (typeof expected === 'number' && previous?.date !== expected)) {
      return Promise.reject(new Error('Шаблон изменился. Откройте актуальную версию.'))
    }
    const defs = ownedDefs.filter(d => d.id !== def.id)
    if (!remove) defs.push(def)
    return track(cloud.put({ ...activeCloud, date: Date.now() }, combine(localLibrary, defs), undefined, activeCloud, defs))
  }
  const workspace = owner ? {
    scope, select, status: cloud.status, label: labels[cloud.status], retry: () => { void cloud.retry() },
    statusProject: (id: string) => (cloud.errorFor(id) ?? labels[cloud.statusFor(id)]), transfer,
    conflicts: cloud.conflicts, conflictFor: cloud.conflictFor, resolve: cloud.resolve,
  } : undefined
  return {
    projects, customObjects: device.customObjects ? customObjects : null, workspace, profile, definitionsFor, create,
    hasProjectSource: (id: string) => Boolean(device.projects?.some(p => p.id === id) || owner && cloud.projects.some(p => p.id === id)),
    hasCloudProject: (id: string) => cloud.projects.some(p => p.id === id),
    saveWorkspaceSlot(id: string, slot: WorkspaceSlot, value: string | null) {
      void track(cloud.setWorkspaceSlot(id, slot, value))
    },
    update, patch, saveCustomObject, lastProjectWrite: () => profile ? last.current : device.lastProjectWrite(),
    failed: profile ? Boolean(writeError) : device.failed, upgradeBlocked: device.upgradeBlocked,
    notice: writeError ? { message: writeError, copy: undefined } : device.notice,
    dismissNotice() { setWriteError(''); device.dismissNotice() },
  }
}
