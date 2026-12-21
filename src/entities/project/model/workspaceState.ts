export type WorkspaceKind = 'assembly' | 'cut' | 'fixture' | 'rig' | 'reference' | 'driverFit'
export type WorkspaceSlot = WorkspaceKind | `rig:${string}` | `reference:${string}`
export type WorkspaceState = Partial<Record<WorkspaceSlot, string>>

const slotPattern = /^(assembly|cut|fixture|driverFit|(?:rig|reference)(?::(?:assembled|rear-swingarm):[A-Za-z0-9_-]{1,128})?)$/
const slotLimit = 200_000
const prefixes: Record<WorkspaceKind, string> = {
  driverFit: 'kartlab.driver-fit.v1:',
  assembly: 'kartlab.assembly.',
  cut: 'kartlab.reportTodo.',
  fixture: 'kartlab.stiffness.scope.v1:',
  rig: 'kartlab:frame-stiffness:rig:v1:',
  reference: 'kartlab.frame-stiffness.reference.v1:',
}

export function validWorkspaceState(input: unknown): input is WorkspaceState {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return false
  let size = 0
  return Object.entries(input).every(([slot, value]) => {
    if (!slotPattern.test(slot) || typeof value !== 'string' || value.length > slotLimit) return false
    size += value.length + slot.length
    if (size > 400_000) return false
    try {
      const parsed = JSON.parse(value)
      return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
    } catch { return false }
  })
}

export interface ProjectWorkspaceStorage {
  read(kind: WorkspaceKind, scope: string): string | null
  write(kind: WorkspaceKind, scope: string, value: string | null): boolean
}

export const deviceWorkspaceStorage: ProjectWorkspaceStorage = {
  read(kind, scope) {
    try {
      return (kind === 'reference' ? sessionStorage : localStorage).getItem(prefixes[kind] + scope)
    } catch { return null }
  },
  write(kind, scope, value) {
    try {
      const storage = kind === 'reference' ? sessionStorage : localStorage
      const key = prefixes[kind] + scope
      if (value === null) storage.removeItem(key)
      else storage.setItem(key, value)
      return true
    } catch { return false }
  },
}

function slotFor(projectId: string, kind: WorkspaceKind, scope: string): WorkspaceSlot | undefined {
  const name = kind + (scope === projectId ? '' : scope.startsWith(projectId + ':') ? scope.slice(projectId.length) : ':invalid')
  return slotPattern.test(name) ? name as WorkspaceSlot : undefined
}

export function cloudWorkspaceStorage(projectId: string, state: WorkspaceState | undefined,
  save: (slot: WorkspaceSlot, value: string | null) => void): ProjectWorkspaceStorage {
  return {
    read(kind, scope) {
      const slot = slotFor(projectId, kind, scope)
      return slot ? state?.[slot] ?? null : null
    },
    write(kind, scope, value) {
      const slot = slotFor(projectId, kind, scope)
      if (!slot || (value !== null && !validWorkspaceState({ [slot]: value }))) return false
      save(slot, value)
      return true
    },
  }
}

export function deviceProjectWorkspaceState(project: { id: string; objects?: readonly { id: string; type: string }[] }) {
  const state: WorkspaceState = {}
  const read = (kind: WorkspaceKind, scope = project.id) => {
    const slot = slotFor(project.id, kind, scope)
    const value = deviceWorkspaceStorage.read(kind, scope)
    if (slot && value !== null && validWorkspaceState({ ...state, [slot]: value })) state[slot] = value
  }
  for (const kind of Object.keys(prefixes) as WorkspaceKind[]) read(kind)
  for (const arm of project.objects?.filter(object => object.type === 'rear_swingarm') ?? []) {
    for (const kind of ['rig', 'reference'] as const) {
      read(kind, project.id + ':rear-swingarm:' + arm.id)
      read(kind, project.id + ':assembled:' + arm.id)
    }
  }
  return state
}

export function restoreDeviceProjectWorkspaceState(project: { id: string; workspaceState?: WorkspaceState }) {
  if (!project.workspaceState || !validWorkspaceState(project.workspaceState)) return
  for (const [slot, value] of Object.entries(project.workspaceState)) {
    const [kind, ...suffix] = slot.split(':') as [WorkspaceKind, ...string[]]
    if (value !== undefined) deviceWorkspaceStorage.write(kind, [project.id, ...suffix].join(':'), value)
  }
}
