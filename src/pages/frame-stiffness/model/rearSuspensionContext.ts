import type { Project } from '@/entities/project'
import { shockEndpoints } from '@/entities/project/catalog'
import { extractSwingarmFrame, type Vec3 } from '@/features/frame-stiffness'

export type SuspensionGuideSpan = { id: string; from: Vec3; to: Vec3; kind: 'tube' | 'shock' | 'spring' }

export function rearSuspensionContext(project: Project): SuspensionGuideSpan[] {
  const arms = (project.objects ?? []).filter((object) => object.type === 'rear_swingarm')
  const ids = new Set(arms.map((arm) => arm.id))
  const attached = new Set<string>()
  for (const { a, b } of project.links ?? []) {
    if (a.kind !== 'object' || b.kind !== 'object') continue
    if (ids.has(a.id)) attached.add(b.id)
    if (ids.has(b.id)) attached.add(a.id)
  }
  const spans: SuspensionGuideSpan[] = []
  for (const arm of arms) {
    // Wall gauge is irrelevant to the reference centerlines.
    const { parts } = extractSwingarmFrame(arm, 0.1)
    for (const part of parts) {
      for (let i = 1; i < part.pts.length; i++) {
        spans.push({ id: part.id + ':' + i, from: part.pts[i - 1], to: part.pts[i], kind: 'tube' })
      }
    }
  }
  for (const object of project.objects ?? []) {
    if (object.type !== 'shock' || !attached.has(object.id)) continue
    const [from, to] = shockEndpoints(object)
    spans.push({ id: object.id, from: from.toArray(), to: to.toArray(), kind: 'shock' })
  }
  return spans
}
