export function parseHash(hash: string): { id: string; view: 'editor' | 'report' | 'photo' | 'frameStiffness' | 'customBuilder' } {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash
  if (!raw) return { id: '', view: 'editor' }
  const slash = raw.indexOf('/')
  if (slash === -1) return { id: raw, view: 'editor' }
  const id = raw.slice(0, slash)
  const rest = raw.slice(slash + 1)
  if (id === 'custom' && rest) return { id: rest, view: 'customBuilder' }
  if (rest === 'photo') return { id, view: 'photo' }
  if (rest === 'stiffness') return { id, view: 'frameStiffness' }
  return { id, view: rest === 'report' ? 'report' : 'editor' }
}
