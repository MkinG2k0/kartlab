import { Vector2, Vector3 } from 'three'
import { vec, type Coord } from '@/entities/project'
import { axes, normal, type Plane } from '@/shared/lib/viewport'

type SnapTarget = {
  point: Vector3
  id: string
  label: string
  kind?: 'corner' | 'edge' | 'node' | 'face'
}

type SnapInput = {
  plane: Plane
  height: number
  heightOverride?: number
  draftEnd?: Coord
  axis: number
  enabled: boolean
  step: number
  cursor: Vector2
  findTarget: () => SnapTarget | undefined
  screen: (point: Vector3) => Vector2
  cameraDirection: () => Vector3
  projectOnRay: (origin: Vector3, direction: Vector3) => number
  planeHit: (cursor: Vector2, height: number, ref?: Vector3) => { point: Vector3; planeAxis: number } | null
}

type SnapPlan = {
  point: Vector3 | null
  elevation?: { from: Vector3; to: Vector3 }
  ring?: { point: Vector3; kind: 'corner' | 'edge' }
  axisGuide?: { origin: Vector3; axis: number }
  marker?: { point: Vector3; label: string }
  highlight?: { id: string; label: string }
}

const vectors = axes.map((_, i) => new Vector3().setComponent(i, 1))
const rounded = (n: number, step: number) => Math.round(Math.round(n / step) * step * 1e8) / 1e8

/** Decide where to place the cursor and which guides to show, without painting them. */
export function planDrawingSnap(input: SnapInput): SnapPlan {
  const {
    plane,
    height,
    heightOverride,
    draftEnd,
    axis,
    enabled,
    step,
    cursor,
    findTarget,
    screen,
    cameraDirection,
    projectOnRay,
    planeHit,
  } = input
  const ref = draftEnd ? vec(draftEnd) : undefined
  const n = normal(plane)
  const effectiveHeight = ref ? (heightOverride ?? ref.getComponent(n)) : height
  const plan: SnapPlan = { point: null }
  if (ref && Math.abs(ref.getComponent(n) - height) > 0.5) {
    plan.elevation = { from: ref, to: ref.clone().setComponent(n, height) }
  }
  const hit = enabled ? findTarget() : undefined
  if (hit && (hit.kind === 'corner' || hit.kind === 'edge')) {
    plan.ring = { point: hit.point, kind: hit.kind }
  }
  if (ref && axis >= 0) {
    const dir = vectors[axis]
    let t = hit ? hit.point.clone().sub(ref).dot(dir) : projectOnRay(ref, dir)
    if (!hit && enabled) t = rounded(t, step)
    const point = ref.clone().addScaledVector(dir, t)
    plan.point = point
    plan.axisGuide = { origin: ref, axis }
    plan.marker = { point, label: hit ? hit.label + ' · ' + axes[axis] : 'Ось ' + axes[axis] }
    if (hit) plan.highlight = { id: hit.id, label: hit.label }
    return plan
  }
  if (hit) {
    plan.point = hit.point.clone()
    plan.marker = { point: hit.point, label: hit.label }
    plan.highlight = { id: hit.id, label: hit.label }
    return plan
  }
  if (ref && enabled) {
    const direction = cameraDirection()
    const projectedRef = screen(ref)
    let bestAxis = -1
    let bestPerp = 8
    let bestT = 0
    for (let i = 0; i < 3; i++) {
      if (Math.abs(vectors[i].dot(direction)) > 0.96) continue
      const end = screen(ref.clone().add(vectors[i])).sub(projectedRef)
      if (end.lengthSq() < 1e-6) continue
      const alongScreen = end.normalize()
      const rel = cursor.clone().sub(projectedRef)
      const perp = Math.abs(rel.x * alongScreen.y - rel.y * alongScreen.x)
      if (perp < bestPerp) {
        const t = rounded(projectOnRay(ref, vectors[i]), step)
        if (Math.abs(t) > step * 0.4) {
          bestAxis = i
          bestPerp = perp
          bestT = t
        }
      }
    }
    if (bestAxis >= 0) {
      const point = ref.clone().addScaledVector(vectors[bestAxis], bestT)
      plan.point = point
      plan.axisGuide = { origin: ref, axis: bestAxis }
      plan.marker = { point, label: 'Ось ' + axes[bestAxis] }
      return plan
    }
  }
  const intersection = planeHit(cursor, effectiveHeight, ref)
  if (intersection) {
    const point = intersection.point
    if (enabled) {
      for (let i = 0; i < 3; i++) {
        if (i !== intersection.planeAxis) point.setComponent(i, rounded(point.getComponent(i), step))
      }
    }
    plan.point = point
  }
  return plan
}
