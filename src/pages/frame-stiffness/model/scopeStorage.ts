import { deviceWorkspaceStorage, type ProjectWorkspaceStorage } from '@/entities/project/workspace'
type SavedScope = { id: string; walls: Record<string, string>; springs: Record<string, string>; approximate: boolean }
const strings = (value: unknown) => Object.fromEntries(Object.entries(value ?? {})
  .filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1].length < 30))

export function loadFixtureScope(projectId: string, storage: ProjectWorkspaceStorage = deviceWorkspaceStorage): SavedScope {
  try {
    const raw = storage.read('fixture', projectId)
    if (raw && raw.length < 20_000) {
      const value = JSON.parse(raw)
      return { id: typeof value?.id === 'string' ? value.id : '', walls: strings(value?.walls),
        springs: strings(value?.springs), approximate: value?.approximate === true }
    }
  } catch { /* Local storage may be unavailable. */ }
  return { id: '', walls: {}, springs: {}, approximate: false }
}

export function saveFixtureScope(projectId: string, value: SavedScope, storage: ProjectWorkspaceStorage = deviceWorkspaceStorage) {
  if (storage !== deviceWorkspaceStorage && !storage.read('fixture', projectId) &&
      !value.id && !value.approximate && !Object.keys(value.walls).length && !Object.keys(value.springs).length) return
  storage.write('fixture', projectId, JSON.stringify(value))
}
