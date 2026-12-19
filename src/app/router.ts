import type { InspectionMode } from '@/pages/inspection'

type Route = { id: string } & (
  { view: 'editor' | 'report' | 'photo' | 'customBuilder' } |
  { view: 'inspection'; mode: InspectionMode }
)

export function parseHash(hash: string): Route {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash
  if (!raw) return { id: '', view: 'editor' }
  const slash = raw.indexOf('/')
  if (slash === -1) return { id: raw, view: 'editor' }
  const id = raw.slice(0, slash)
  const rest = raw.slice(slash + 1)
  if (id === 'custom' && rest) return { id: rest, view: 'customBuilder' }
  if (rest === 'photo') return { id, view: 'photo' }
  if (rest === 'stiffness' || rest === 'inspection/stiffness') return { id, view: 'inspection', mode: 'stiffness' }
  if (rest === 'inspection/kinematics') return { id, view: 'inspection', mode: 'kinematics' }
  if (rest === 'inspection' || rest === 'inspection/section') return { id, view: 'inspection', mode: 'section' }
  return { id, view: rest === 'report' ? 'report' : 'editor' }
}
