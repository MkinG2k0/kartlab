import { MathUtils, Mesh, type Object3D, type Raycaster, type Vector2, type Vector3 } from 'three'
import { chainCircle, controls, vec, type Part, type PinRef, type SceneObject } from '@/entities/project'
import { nodeAlignmentAnchors } from '@/features/edit-project'

type Screen = (point: Vector3) => Vector2

export function meshPartIdAtPoint(mesh: Object3D, point: Vector3): string {
  const { id, mirrorSides } = mesh.userData as {
    id: string
    mirrorSides?: { axis: number; origin: number; positive: string; negative: string }
  }
  if (!mirrorSides) return id
  const side = point.getComponent(mirrorSides.axis) - mirrorSides.origin
  return Math.abs(side) <= 1e-8 ? id : side > 0 ? mirrorSides.positive : mirrorSides.negative
}

export function meshItemAtRay(ray: Raycaster, root: Object3D): string | undefined {
  const hit = ray.intersectObjects(root.children, true)
    .find((hit) => hit.object instanceof Mesh && typeof hit.object.userData.id === 'string')
  return hit ? meshPartIdAtPoint(hit.object, hit.point) : undefined
}

/** Selection prioritizes guides, item measurement prioritizes the struck mesh. */
export function sceneItemAtRay(
  ray: Raycaster,
  root: Object3D,
  guide?: () => { id: string } | undefined,
  priority: 'guide' | 'mesh' = 'guide',
) {
  const mesh = meshItemAtRay(ray, root)
  if (priority === 'mesh' && mesh !== undefined) return mesh
  return guide?.()?.id ?? mesh
}

export function alignmentAnchorAt(
  parts: Part[],
  cursor: Vector2,
  screen: Screen,
  depth: (point: Vector3) => number,
) {
  let nearest: { ref: PinRef; point: Vector3 } | undefined
  let bestDistance = 13
  let bestDepth = Infinity
  for (const part of parts) {
    for (const index of nodeAlignmentAnchors(part)) {
      const point = vec(part.pts[index])
      const distance = screen(point).distanceTo(cursor)
      if (distance > bestDistance) continue
      const z = depth(point)
      if (z < -1 || z > 1 || (distance === bestDistance && z >= bestDepth)) continue
      nearest = { ref: { part: part.id, index }, point }
      bestDistance = distance
      bestDepth = z
    }
  }
  return nearest
}

export function partControlAt(part: Part, cursor: Vector2, screen: Screen) {
  const corner = (part.corners ?? [])
    .filter((c) => c.mode !== 'cut' && c.start >= 0 && c.start + c.count <= part.pts.length)
    .map((c) => ({ id: c.id, distance: screen(vec(c.origin)).distanceTo(cursor) }))
    .sort((a, b) => a.distance - b.distance)[0]
  const control = controls(part)
    .map((c) => ({ ...c, distance: screen(c.point).distanceTo(cursor) }))
    .sort((a, b) => a.distance - b.distance)[0]
  // A virtual corner wins a tie with a real control point.
  if (corner && corner.distance < 12 && (!control || corner.distance <= control.distance)) {
    return { kind: 'corner', id: corner.id } as const
  }
  if (control?.distance < 12) {
    return { kind: 'control', index: control.index, anchor: control.anchor } as const
  }
}

export function nearestHandleAt(
  points: Iterable<Vector3>,
  cursor: Vector2,
  screen: Screen,
  threshold = 14,
): number {
  let index = 0
  let nearest = -1
  let bestDistance = threshold
  for (const point of points) {
    const distance = screen(point).distanceTo(cursor)
    if (distance < bestDistance) {
      bestDistance = distance
      nearest = index
    }
    index++
  }
  return nearest
}

export function chainLoopAt(
  object: SceneObject,
  centers: [Vector3, Vector3],
  cursor: Vector2,
  screen: Screen,
): number {
  let nearest = 8
  let index = -1
  for (const [i, point] of centers.entries()) {
    const ring = chainCircle(object, point, i).map(screen)
    for (let j = 1; j < ring.length; j++) {
      const start = ring[j - 1]
      const v = ring[j].clone().sub(start)
      const t = MathUtils.clamp(cursor.clone().sub(start).dot(v) / (v.lengthSq() || 1), 0, 1)
      const distance = start.clone().addScaledVector(v, t).distanceTo(cursor)
      if (distance < nearest) {
        nearest = distance
        index = i
      }
    }
  }
  return index
}
