import { Matrix4, Quaternion, Vector3 } from 'three'
import { vec, type SceneObject, type ObjectLink, type ObjectLinkNode } from './model'
import { centers, outerFactor, pitchDiameter } from '../catalog/drive'
import {
  objectBasis,
  objectSnapPoints,
  quaternionToRot,
  shockEndpoints,
  fitShockToEndpoints,
} from '../catalog/sceneObjects'

export function chainEnds(o: SceneObject): [Vector3, Vector3] {
  const x = objectBasis(o)[0].multiplyScalar(o.params.centerDistance / 2)
  return [vec(o.pos).sub(x), vec(o.pos).add(x)]
}
export function chainCircle(o: SceneObject, pt: Vector3, idx: number) {
  const radius = (idx ? o.params.diameterB : o.params.diameterA) / 2
  const [x, , z] = objectBasis(o)
  return Array.from({ length: 65 }, (_, j) => {
    const a = (j * Math.PI) / 32
    return pt
      .clone()
      .addScaledVector(x, Math.cos(a) * radius)
      .addScaledVector(z, Math.sin(a) * radius)
  })
}
export function fitChain(o: SceneObject, a: Vector3, b: Vector3, normal = objectBasis(o)[1]): SceneObject {
  const x = b.clone().sub(a)
  const centerDistance = x.length()
  if (centerDistance < 1e-6) return o
  x.normalize()
  const y = normal.clone().projectOnPlane(x)
  if (y.lengthSq() < 1e-8)
    y.copy(Math.abs(x.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(0, 0, 1)).projectOnPlane(x)
  y.normalize()
  // Reversing the click order must keep slack on the lower run.
  if (x.clone().cross(y).z < -1e-8) y.negate()
  const q = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, x.clone().cross(y)))
  return {
    ...o,
    pos: a.clone().lerp(b, 0.5).toArray(),
    rot: quaternionToRot(q),
    params: { ...o.params, centerDistance },
  }
}
export const twoPoint = (o?: { type: string }) => o?.type === 'shock' || o?.type === 'chain'
export const endLabel = (o: { type: string }, i: number) =>
  o.type === 'chain' ? centers[i] : i ? 'Верх. ухо' : 'Нижн. ухо'
export const endPoints = (o: SceneObject) => (o.type === 'chain' ? chainEnds(o) : shockEndpoints(o))
export const fitEnds = (o: SceneObject, a: Vector3, b: Vector3, fixed?: 0 | 1) =>
  o.type === 'chain' ? fitChain(o, a, b) : fitShockToEndpoints(o, a, b, fixed)

export function driveTarget(links: ObjectLink[] | undefined, id: string, label: string) {
  for (const { a, b } of links ?? []) {
    if (a.id === id && a.node === label && b.kind === 'object') return b
    if (b.id === id && b.node === label && a.kind === 'object') return a
  }
}
export function sprocketNode(o: SceneObject): ObjectLinkNode {
  return { kind: 'object', id: o.id, node: o.type === 'rear_axle' ? 'Звезда (центр)' : 'Центр' }
}
export function wheelPitch(o: SceneObject) {
  return o.type === 'rear_axle'
    ? o.params.sprocketDiameter / outerFactor(o.params.sprocketTeeth)
    : o.params.pitch
}
export function wheelDiameter(o: SceneObject) {
  return pitchDiameter(o.type === 'rear_axle' ? o.params.sprocketTeeth : o.params.teeth, wheelPitch(o))
}

export function syncDrive(objects: SceneObject[], links?: ObjectLink[], previous?: Map<string, SceneObject>) {
  if (!links?.length || !objects.some((o) => o.type === 'chain' || o.type === 'sprocket')) return objects
  const byId = new Map(objects.map((o) => [o.id, o]))
  function target(o: SceneObject, label: string, shaft = false) {
    const node = driveTarget(
      shaft ? links?.filter(({ a, b }) => byId.get(a.id === o.id ? b.id : a.id)?.type !== 'chain') : links,
      o.id,
      label,
    )
    const obj = node && byId.get(node.id)
    const point = obj && objectSnapPoints(obj).find((s) => s.label === node?.node)?.point
    if (obj && point) return { obj, point }
  }
  // Solve the shaft mounts first regardless of tree order. Never drive a shaft from a chain.
  for (const o of objects) {
    if (o.type !== 'sprocket') continue
    const shaft = target(o, 'Центр', true)
    if (!shaft || !['gearbox', 'engine'].includes(shaft.obj.type)) continue
    byId.set(o.id, { ...o, pos: shaft.point.toArray(), rot: [...shaft.obj.rot] })
  }
  return objects.map((orig) => {
    const o = byId.get(orig.id)!
    if (o.type !== 'chain') return o
    const [a, b] = chainEnds(o)
    const params = { ...o.params }
    let axis: Vector3 | undefined
    for (const i of [0, 1]) {
      const mate = target(o, centers[i])
      if (!mate || !['sprocket', 'rear_axle'].includes(mate.obj.type)) continue
      const { obj, point } = mate
      if (!axis || obj.type === 'sprocket') params.pitch = wheelPitch(obj)
      axis = objectBasis(obj)[1]
      params[i ? 'diameterB' : 'diameterA'] = wheelDiameter(obj)
      ;(i ? b : a).copy(point)
    }
    if (!axis) return o
    // A numeric distance edit should move only the free center.
    const prev = previous?.get(o.id)
    if (prev && prev.params.centerDistance !== params.centerDistance && vec(prev.pos).equals(vec(o.pos))) {
      const pinned = centers.map((label) => driveTarget(links, o.id, label))
      const offset = objectBasis(o)[0].multiplyScalar(params.centerDistance)
      if (pinned[0] && !pinned[1]) b.copy(a).add(offset)
      if (pinned[1] && !pinned[0]) a.copy(b).sub(offset)
    }
    if (a.distanceTo(b) < 1e-6) return { ...o, params: { ...params, centerDistance: 0 } }
    return fitChain({ ...o, params }, a, b, axis)
  })
}
