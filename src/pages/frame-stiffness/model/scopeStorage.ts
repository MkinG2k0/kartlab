type SavedScope = { id: string; walls: Record<string, string> }
const key = (projectId: string) => 'kartlab.stiffness.scope.v1:' + projectId

export function loadFixtureScope(projectId: string): SavedScope {
  try {
    const raw = localStorage.getItem(key(projectId))
    if (raw && raw.length < 20_000) {
      const value = JSON.parse(raw)
      const walls = Object.fromEntries(Object.entries(value?.walls ?? {})
        .filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1].length < 30))
      return { id: typeof value?.id === 'string' ? value.id : '', walls }
    }
  } catch { /* Local storage may be unavailable. */ }
  return { id: '', walls: {} }
}

export function saveFixtureScope(projectId: string, value: SavedScope) {
  try { localStorage.setItem(key(projectId), JSON.stringify(value)) } catch { /* Keep in-session controls working. */ }
}
