type SavedScope = { id: string; walls: Record<string, string>; springs: Record<string, string>; approximate: boolean }
const key = (projectId: string) => 'kartlab.stiffness.scope.v1:' + projectId
const strings = (value: unknown) => Object.fromEntries(Object.entries(value ?? {})
  .filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1].length < 30))

export function loadFixtureScope(projectId: string): SavedScope {
  try {
    const raw = localStorage.getItem(key(projectId))
    if (raw && raw.length < 20_000) {
      const value = JSON.parse(raw)
      return { id: typeof value?.id === 'string' ? value.id : '', walls: strings(value?.walls),
        springs: strings(value?.springs), approximate: value?.approximate === true }
    }
  } catch { /* Local storage may be unavailable. */ }
  return { id: '', walls: {}, springs: {}, approximate: false }
}

export function saveFixtureScope(projectId: string, value: SavedScope) {
  try { localStorage.setItem(key(projectId), JSON.stringify(value)) } catch { /* Keep in-session controls working. */ }
}
