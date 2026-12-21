import { deviceWorkspaceStorage, type ProjectWorkspaceStorage } from '@/entities/project/workspace'
import type { FrameNode } from '@/features/frame-stiffness'

export type RigPicks = [string, string, string, string]
type Site = Pick<FrameNode, 'id' | 'position'>
type Settings = { autoJoin: boolean; force: string; elastic: string; shear: string; scale: number }
type Stored = Partial<Settings> & { sites?: (Site | null)[] }
const numeric = (value: unknown, max = Infinity) => typeof value === 'string' && value.trim() !== '' &&
  Number.isFinite(Number(value.replace(',', '.'))) && Number(value.replace(',', '.')) > 0 && Number(value.replace(',', '.')) <= max
const isSite = (v: Site | null) => v === null || (typeof v?.id === 'string' && Array.isArray(v.position) &&
  v.position.length === 3 && v.position.every(Number.isFinite))

export function loadRig(scope: string, storage: ProjectWorkspaceStorage = deviceWorkspaceStorage): Stored {
  try {
    const data = JSON.parse(storage.read('rig', scope) ?? 'null')
    if (!data || data.version !== 1) return {}
    return {
      sites: Array.isArray(data.sites) && data.sites.length === 4 && data.sites.every(isSite) ? data.sites : undefined,
      force: numeric(data.force, 1e6) ? data.force : undefined,
      elastic: numeric(data.elastic) ? data.elastic : undefined,
      shear: numeric(data.shear) ? data.shear : undefined,
      autoJoin: typeof data.autoJoin === 'boolean' ? data.autoJoin : undefined,
      scale: [1,5,10,25,50,100,250,500,1000].includes(data.scale) ? data.scale : undefined,
    }
  } catch { return {} }
}

export function restoreRigPicks(sites: (Site | null)[], nodes: Site[]): RigPicks {
  const used = new Set<string>()
  return sites.map((site) => {
    if (!site) return ''
    const exact = nodes.find((node) => node.id === site.id)
    const close = exact ? [exact] : nodes.filter((node) => node.position.every((x,i) => Math.abs(x - site.position[i]) <= 1e-6))
    if (close.length !== 1 || used.has(close[0].id)) return ''
    used.add(close[0].id)
    return close[0].id
  }) as RigPicks
}

export function saveRig(scope: string, settings: Settings, picks: RigPicks, nodes: Site[], storage: ProjectWorkspaceStorage = deviceWorkspaceStorage) {
  try {
    const prev = loadRig(scope, storage)
    storage.write('rig', scope, JSON.stringify({ ...settings, version: 1,
      force: numeric(settings.force, 1e6) ? settings.force : prev.force,
      elastic: numeric(settings.elastic) ? settings.elastic : prev.elastic,
      shear: numeric(settings.shear) ? settings.shear : prev.shear,
      sites: picks.map((id) => {
        const site = nodes.find((node) => node.id === id)
        return site ? { id, position: site.position } : null
      }),
    }))
  } catch { /* Saving is optional in private browsing or if the quota is exceeded. */ }
}
