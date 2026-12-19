import { Quaternion, Vector3 } from 'three'
import {
  endpointBindings, resolveLinkNodePos, vec,
  type ObjectLink, type Part, type SceneObject,
} from '@/entities/project'
import { normalizeObjectParams, objectQuaternion, objectSnapPoints } from '@/entities/project/catalog'
import { wishboneKnuckleDims, wishbonePose, wishboneStaticPose } from '@/entities/project/geometry'
import { profileRadius, type EnvelopeSegment } from './clearanceEnvelope'

const HUB = 'Ступица 4×110'
const KNUCKLE = 'Ось кулака'
const TIP = 'Сошка'
const RACK = new Set(['Левая тяга', 'Правая тяга'])

function armPeers(id: string, links: ObjectLink[]) {
  return links.flatMap(({ a, b }) => {
    const [arm, peer] = a.kind === 'object' && a.id === id ? [a, b] : [b, a]
    return arm.kind === 'object' && arm.id === id && peer.kind === 'object'
      ? [{ armNode: String(arm.node), id: peer.id, node: String(peer.node) }] : []
  })
}

export function wheelForArm(arm: SceneObject, objects: SceneObject[], links: ObjectLink[]) {
  const ids = new Set(armPeers(arm.id, links).filter((peer) =>
    [HUB, KNUCKLE].includes(peer.armNode) && peer.node === 'Ступица').map(({ id }) => id))
  return objects.filter((o) => !o.hidden && o.type === 'wheel' && ids.has(o.id))
}

export type TieEnvelope = {
  id: string
  name: string
  outer: Vector3
  inner?: Vector3
  radius: number
}

export function armClearanceSetup(arm: SceneObject, objects: SceneObject[], parts: Part[], links: ObjectLink[]) {
  const q = objectQuaternion(arm.rot)
  const qInv = q.clone().invert()
  const origin = vec(arm.pos)
  const toLocal = (v: Vector3) => v.clone().sub(origin).applyQuaternion(qInv)
  const toWorld = (v: Vector3) => v.clone().applyQuaternion(q).add(origin)
  const p = normalizeObjectParams('a_arm', arm.params)
  const snaps = objectSnapPoints(arm, parts)
  const find = (label: string) => snaps.find((snap) => snap.label === label)?.point
  const hub = find(HUB)
  const knuckle = find(KNUCKLE)
  if (!hub || !knuckle || p.mode !== 2) return
  const sign = p.side === 1 ? -1 : 1
  const { kH, kDY } = wishboneKnuckleDims(p)
  if (kH <= 0) return
  // Match the physical lower pin and spine used by wishbonePoseAt/steer.
  // The catalogue snap «Ось кулака» is offset to the outside of the mesh.
  const lowerPin = new Vector3(0, sign * p.reach, 0)
  const axis = new Vector3(0, sign * kDY, kH).normalize()
  const base = wishboneStaticPose(p)?.upright
  if (base) {
    lowerPin.applyMatrix4(base)
    axis.transformDirection(base)
  }
  const tip = find(TIP)
  let rack: Vector3 | undefined
  const rods: TieEnvelope[] = []
  const rodIds = new Set<string>()
  const bindings = endpointBindings(links)
  const rackIds = new Set(objects.filter((o) => o.type === 'steering' && !o.hidden).map((o) => o.id))
  const tied = [...bindings].filter(([, ends]) =>
    [...ends.values()].some((n) => n.id === arm.id && n.node === TIP))
  for (const [partId, ends] of tied) {
    rodIds.add(partId)
    const part = parts.find((item) => item.id === partId)
    if (!part || part.hidden || !tip) continue
    const rackNodes = [...ends.entries()].filter(([, n]) => RACK.has(String(n.node)) && rackIds.has(n.id))
    if (rackNodes.length !== 1) continue
    const [innerIndex, innerEnd] = rackNodes[0]
    const inner = resolveLinkNodePos(innerEnd, objects, parts)
    if (!inner) continue
    // Same rack point as inspection bump steer, but never choose one of
    // several conflicting tie paths for this corner.
    if (tied.length === 1) rack = inner
    if (part.pts.length !== 2 || (innerIndex !== 0 && innerIndex !== 1) ||
        part.knots?.some((k) => k.in || k.out)) continue
    const outerEnd = ends.get(1 - innerIndex)
    if (outerEnd?.id !== arm.id || outerEnd.node !== TIP) continue
    const radius = profileRadius(part)
    if (!(radius > 0) || !Number.isFinite(radius)) continue
    rods.push({ id: part.id, name: part.name, outer: tip, inner, radius })
  }
  const jointIds = new Set(armPeers(arm.id, links).filter((peer) =>
    [TIP, KNUCKLE].includes(peer.armNode) && !links.some((l) =>
      (l.a.kind === 'part' && l.b.id === peer.id) || (l.b.kind === 'part' && l.a.id === peer.id)
    )).map(({ id }) => id))
  const joints: TieEnvelope[] = objects.filter((o) => !o.hidden && o.type === 'sphere' && jointIds.has(o.id))
    .flatMap((o) => {
      const radius = o.params.diameter / 2
      return Number.isFinite(radius) && radius > 0 ? [{ id: o.id, name: o.name, outer: vec(o.pos), radius }] : []
    })
  const localHub = toLocal(hub)
  return {
    rods, rodIds, joints,
    poseAt(bump: number) {
      if (tied.length > 1 && bump !== 0) return
      const { pose } = wishbonePose(p, bump, localHub, rack && toLocal(rack))
      const actual = localHub.clone().applyMatrix4(pose.upright).z - localHub.z
      if (!Number.isFinite(actual) || Math.abs(actual - bump) > 0.25) return
      const pivot = lowerPin.clone().applyMatrix4(pose.upright)
      const movedAxis = axis.clone().transformDirection(pose.upright)
      return (angle: number) => {
        const yaw = new Quaternion().setFromAxisAngle(movedAxis, angle)
        const move = (point: Vector3) => toWorld(
          toLocal(point).applyMatrix4(pose.upright).sub(pivot).applyQuaternion(yaw).add(pivot),
        )
        const spin = q.clone().multiply(yaw).multiply(
          new Quaternion().setFromRotationMatrix(pose.upright)).multiply(qInv)
        const tieSegment = (tie: TieEnvelope): EnvelopeSegment => {
          const outer = move(tie.outer)
          return { a: outer, b: tie.inner ?? outer, radius: tie.radius }
        }
        return { move, spin, tieSegment, actualBump: actual }
      }
    },
  }
}
