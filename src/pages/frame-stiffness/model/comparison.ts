import { deviceWorkspaceStorage, type ProjectWorkspaceStorage } from '@/entities/project/workspace'
import type { Vec3 } from '@/features/frame-stiffness'

export type Conditions = {
  nodes: readonly { id: string; position: Vec3 }[]
  autoJoin?: boolean
  fixture?: string
  forceN: number
  elasticModulusMPa: number
  shearModulusMPa: number
}

export type Reference = { conditions: Conditions; stiffness: number }

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
const positive = (n: unknown): n is number => finite(n) && n > 0

export function loadReference(projectId: string, storage: ProjectWorkspaceStorage = deviceWorkspaceStorage): Reference | null {
  try {
    const raw = storage.read('reference', projectId)
    if (!raw || raw.length > 20000) return null
    const saved = JSON.parse(raw)
    const c = saved?.conditions
    if (
      !positive(saved?.stiffness) || !positive(c?.forceN) || !positive(c?.elasticModulusMPa) ||
      !positive(c?.shearModulusMPa) || !Array.isArray(c?.nodes) || c.nodes.length !== 4 ||
      !c.nodes.every((node: { id?: unknown; position?: unknown } | null) =>
        typeof node?.id === 'string' && Array.isArray(node.position) &&
        node.position.length === 3 && node.position.every(finite),
      ) || new Set(c.nodes.map((node: { id: string }) => node.id)).size !== 4
    ) return null
    return saved as Reference
  } catch {
    return null
  }
}

export function storeReference(projectId: string, value: Reference | null, storage: ProjectWorkspaceStorage = deviceWorkspaceStorage) {
  return storage.write('reference', projectId, value ? JSON.stringify(value) : null)
}

export function sameConditions(a: Conditions, b: Conditions): boolean {
  return a.fixture === b.fixture && Boolean(a.autoJoin) === Boolean(b.autoJoin) && a.forceN === b.forceN && a.elasticModulusMPa === b.elasticModulusMPa &&
    a.shearModulusMPa === b.shearModulusMPa && a.nodes.length === b.nodes.length &&
    a.nodes.every((node, i) => node.position.every((x, axis) => Math.abs(x - b.nodes[i].position[axis]) <= 1e-6))
}
