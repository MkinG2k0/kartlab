import * as T from 'three'
import { syncDrive } from '@/entities/project'
import { activeObjectLinks, endpointBindings, resolveLinkNodePos, syncLinkedEndpoints } from '@/entities/project'
import { previewPose, wishbonePose } from '@/entities/project/geometry'
import { vec, type Coord, type ObjectLink, type Part, type SceneObject } from '@/entities/project'
import {
  fitShockToEndpoints,
  objectQuaternion,
  normalizeObjectParams,
  objectSize,
  objectSnapPoints,
  quaternionToRot,
  shockEndpoints,
} from '@/entities/project/catalog'

export type SectionAxis = 'X' | 'Y' | 'Z'

export type SectionConfig = {
  enabled: boolean
  axis: SectionAxis
  offset: number
  angleA: number
  angleB: number
  flip: boolean
  showPlane: boolean
  showContours: boolean
}

export function defaultSectionConfig(): SectionConfig {
  return {
    enabled: false,
    axis: 'X',
    offset: 0,
    angleA: 0,
    angleB: 0,
    flip: false,
    showPlane: true,
    showContours: true,
  }
}

export type CornerKey = 'frontLeft' | 'frontRight' | 'rearLeft' | 'rearRight'

export type KinematicsConfig = {
  enabled: boolean
  frontLeft: number
  frontRight: number
  rearLeft: number
  rearRight: number
  linkFront: boolean
  linkRear: boolean
}

export function defaultKinematicsConfig(): KinematicsConfig {
  return {
    enabled: false,
    frontLeft: 0,
    frontRight: 0,
    rearLeft: 0,
    rearRight: 0,
    linkFront: false,
    linkRear: true,
  }
}

export type KinematicsTelemetry = {
  key: string
  label: string
  wheelBumpMm: number
  armAngleDeg: number
  shockDeltaMm?: number
  bottomedOut?: boolean
  attachedNames?: string[]
}

export type SuspensionSummary = {
  hasFront: boolean
  hasRearSwingarm: boolean
  hasRearIndep: boolean
  wheelToCorner: Map<string, CornerKey>
}

const DEG = Math.PI / 180

export function computeSectionPlane(cfg: SectionConfig): {
  plane: T.Plane
  normal: T.Vector3
  clipNormal: T.Vector3
  u: T.Vector3
  v: T.Vector3
  origin: T.Vector3
} {
  let n: T.Vector3
  let u: T.Vector3
  let v: T.Vector3
  if (cfg.axis === 'Y') {
    n = new T.Vector3(0, 1, 0)
    u = new T.Vector3(1, 0, 0)
    v = new T.Vector3(0, 0, 1)
  } else if (cfg.axis === 'Z') {
    n = new T.Vector3(0, 0, 1)
    u = new T.Vector3(1, 0, 0)
    v = new T.Vector3(0, 1, 0)
  } else {
    n = new T.Vector3(1, 0, 0)
    u = new T.Vector3(0, 1, 0)
    v = new T.Vector3(0, 0, 1)
  }
  if (cfg.angleA) {
    const qa = new T.Quaternion().setFromAxisAngle(u, cfg.angleA * DEG)
    n.applyQuaternion(qa).normalize()
    v.applyQuaternion(qa).normalize()
  }
  if (cfg.angleB) {
    const qb = new T.Quaternion().setFromAxisAngle(v, cfg.angleB * DEG)
    n.applyQuaternion(qb).normalize()
    u.applyQuaternion(qb).normalize()
  }
  const origin = n.clone().multiplyScalar(cfg.offset)
  const clipNormal = cfg.flip ? n.clone().negate() : n.clone()
  const plane = new T.Plane().setFromNormalAndCoplanarPoint(clipNormal, origin)
  return { plane, normal: n, clipNormal, u, v, origin }
}

export function computeModelBounds(
  parts: Part[],
  objects: SceneObject[],
): { min: Coord; max: Coord; center: Coord; size: Coord } {
  const box = new T.Box3()
  for (const pt of parts) {
    if (pt.hidden) continue
    for (const c of pt.pts) {
      box.expandByPoint(new T.Vector3(c[0], c[1], c[2]))
    }
  }
  for (const o of objects) {
    if (o.hidden) continue
    const [sx, sy, sz] = objectSize(o, parts)
    const hx = sx * 0.5
    const hy = sy * 0.5
    const hz = sz * 0.5
    box.expandByPoint(new T.Vector3(o.pos[0] - hx, o.pos[1] - hy, o.pos[2] - hz))
    box.expandByPoint(new T.Vector3(o.pos[0] + hx, o.pos[1] + hy, o.pos[2] + hz))
  }
  if (box.isEmpty()) {
    return {
      min: [-600, -400, 0],
      max: [600, 400, 500],
      center: [0, 0, 250],
      size: [1200, 800, 500],
    }
  }
  const min = [Math.floor(box.min.x - 40), Math.floor(box.min.y - 40), Math.floor(box.min.z - 40)] as Coord
  const max = [Math.ceil(box.max.x + 40), Math.ceil(box.max.y + 40), Math.ceil(box.max.z + 40)] as Coord
  const center = [(min[0] + max[0]) * 0.5, (min[1] + max[1]) * 0.5, (min[2] + max[2]) * 0.5] as Coord
  const size = [
    Math.max(200, max[0] - min[0]),
    Math.max(200, max[1] - min[1]),
    Math.max(200, max[2] - min[2]),
  ] as Coord
  return { min, max, center, size }
}

export function buildSectionContours(
  root: T.Object3D,
  plane: T.Plane,
  biasNormal: T.Vector3,
): T.LineSegments | null {
  const segCoords: number[] = []
  const va = new T.Vector3()
  const vb = new T.Vector3()
  const vc = new T.Vector3()
  const tmpHit = new T.Vector3()
  const bias = biasNormal.clone().normalize().multiplyScalar(0.35)

  const intersectEdge = (
    p1: T.Vector3,
    p2: T.Vector3,
    d1: number,
    d2: number,
    hits: T.Vector3[],
  ) => {
    if ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) {
      const t = d1 / (d1 - d2)
      tmpHit.copy(p1).lerp(p2, t).add(bias)
      hits.push(tmpHit.clone())
    } else if (Math.abs(d1) <= 1e-4 && Math.abs(d2) > 1e-4) {
      hits.push(p1.clone().add(bias))
    }
  }

  root.updateWorldMatrix(true, true)
  root.traverse((node) => {
    if (!(node instanceof T.Mesh) || !node.visible || node.userData.noClip) return
    const geo = node.geometry as T.BufferGeometry | undefined
    const pos = geo?.getAttribute('position')
    if (!pos) return
    const idx = geo!.getIndex()
    const mat = node.matrixWorld
    const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3)

    for (let t = 0; t < triCount; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2
      va.fromBufferAttribute(pos, i0).applyMatrix4(mat)
      vb.fromBufferAttribute(pos, i1).applyMatrix4(mat)
      vc.fromBufferAttribute(pos, i2).applyMatrix4(mat)

      const d0 = plane.distanceToPoint(va)
      const d1 = plane.distanceToPoint(vb)
      const d2 = plane.distanceToPoint(vc)
      if ((d0 > 1e-4 && d1 > 1e-4 && d2 > 1e-4) || (d0 < -1e-4 && d1 < -1e-4 && d2 < -1e-4)) continue

      const hits: T.Vector3[] = []
      intersectEdge(va, vb, d0, d1, hits)
      intersectEdge(vb, vc, d1, d2, hits)
      intersectEdge(vc, va, d2, d0, hits)
      if (hits.length >= 2) {
        const pA = hits[0]
        const pB = hits.find((h) => h.distanceToSquared(pA) > 1e-6)
        if (pB) {
          segCoords.push(pA.x, pA.y, pA.z, pB.x, pB.y, pB.z)
        }
      }
    }
  })

  if (!segCoords.length) return null
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(segCoords, 3))
  const mat = new T.LineBasicMaterial({ color: '#59efb4', transparent: true, opacity: 0.95 })
  const lines = new T.LineSegments(geo, mat)
  lines.renderOrder = 15
  return lines
}

function cornerLabel(corner: CornerKey): string {
  switch (corner) {
    case 'frontLeft':
      return 'Перед лев.'
    case 'frontRight':
      return 'Перед прав.'
    case 'rearLeft':
      return 'Зад лев.'
    case 'rearRight':
      return 'Зад прав.'
  }
}

export function analyzeSuspension(
  objects: SceneObject[],
  _parts: Part[],
  _links: ObjectLink[] | undefined,
): SuspensionSummary {
  const visible = objects.filter((o) => !o.hidden)
  const wheels = visible.filter((o) => o.type === 'wheel')
  let midX = 0
  if (wheels.length >= 2) {
    const xs = wheels.map((w) => w.pos[0])
    const minX = Math.min(...xs)
    const maxX = Math.max(...xs)
    midX = maxX - minX > 150 ? (minX + maxX) * 0.5 : 0
  }
  const wheelToCorner = new Map<string, CornerKey>()
  for (const w of wheels) {
    const isFront = w.pos[0] < midX
    const isLeft = w.pos[1] < 0
    const corner: CornerKey = isFront
      ? isLeft
        ? 'frontLeft'
        : 'frontRight'
      : isLeft
        ? 'rearLeft'
        : 'rearRight'
    wheelToCorner.set(w.id, corner)
  }

  const arms = visible.filter((o) => o.type === 'a_arm')
  const hasFront = arms.some((a) => a.pos[0] < midX) || wheels.some((w) => w.pos[0] < midX)
  const hasRearSwingarm = visible.some((o) => o.type === 'rear_swingarm')
  const hasRearIndep = arms.some((a) => a.pos[0] >= midX)
  return { hasFront, hasRearSwingarm, hasRearIndep, wheelToCorner }
}

function snapPos(obj: SceneObject, parts: Part[], preferredLabels: string[]): T.Vector3 | null {
  const sps = objectSnapPoints(obj, parts)
  for (const lbl of preferredLabels) {
    const found = sps.find((s) => s.label === lbl)
    if (found) return found.point.clone()
  }
  return sps[0]?.point.clone() ?? vec(obj.pos)
}

function findLinkedPeers(
  srcId: string,
  links: ObjectLink[] | undefined,
  srcNodes?: string[],
): string[] {
  if (!links?.length) return []
  const out: string[] = []
  for (const l of links) {
    if (l.a.kind === 'object' && l.a.id === srcId && l.b.kind === 'object') {
      if (!srcNodes || srcNodes.includes(String(l.a.node))) out.push(l.b.id)
    } else if (l.b.kind === 'object' && l.b.id === srcId && l.a.kind === 'object') {
      if (!srcNodes || srcNodes.includes(String(l.b.node))) out.push(l.a.id)
    }
  }
  return out
}

function findLinkedPeersWithNodes(
  srcId: string,
  links: ObjectLink[] | undefined,
): { peerId: string; srcNode: string; peerNode: string }[] {
  if (!links?.length) return []
  const out: { peerId: string; srcNode: string; peerNode: string }[] = []
  for (const l of links) {
    if (l.a.kind === 'object' && l.a.id === srcId && l.b.kind === 'object') {
      out.push({ peerId: l.b.id, srcNode: String(l.a.node), peerNode: String(l.b.node) })
    } else if (l.b.kind === 'object' && l.b.id === srcId && l.a.kind === 'object') {
      out.push({ peerId: l.a.id, srcNode: String(l.b.node), peerNode: String(l.a.node) })
    }
  }
  return out
}

type RigidTransform = {
  pivot: T.Vector3
  qDelta: T.Quaternion
  translation: T.Vector3
}

function applyRigidTransform(pt: T.Vector3, tf: RigidTransform): T.Vector3 {
  return pt.clone().sub(tf.pivot).applyQuaternion(tf.qDelta).add(tf.pivot).add(tf.translation)
}

const RIGID_STOP_TYPES = new Set<SceneObject['type']>([
  'shock',
  'cv_joint',
  'chain',
  'sprocket',
  'skid_plate',
  'a_arm',
  'rear_swingarm',
  'wheel',
])

const SW_FRAME_NODES = new Set([
  'База к раме',
  'Втулка рамы лев.',
  'Втулка рамы прав.',
  'Ось шарнира (к раме)',
  'Ухо аморта лев.',
  'Ухо аморта прав.',
])

const ROUTE_BOX_TYPES = new Set<SceneObject['type']>([
  'engine',
  'gearbox',
  'brake',
  'rear_axle',
  'fuel_tank',
  'battery',
  'light',
  'plate',
  'box',
])

export function solveSuspensionKinematics(
  objects: SceneObject[],
  parts: Part[],
  savedLinks: ObjectLink[] | undefined,
  cfg: KinematicsConfig,
): { objects: SceneObject[]; parts: Part[]; telemetry: KinematicsTelemetry[] } {
  if (!cfg.enabled) return { objects, parts, telemetry: [] }

  // Unavailable custom points stay in the document but cannot constrain the
  // rigid-body graph (including frame anchors) or drive the preview.
  const links = activeObjectLinks(savedLinks, objects, parts)
  const cur = [...objects]
  const bindings = endpointBindings(links)
  const byId = new Map(cur.map((o, idx) => [o.id, { o, idx }]))
  const origById = new Map(objects.map((o) => [o.id, o]))
  const movedIds = new Set<string>()
  const objTransforms = new Map<string, RigidTransform>()
  const telemetry: KinematicsTelemetry[] = []

  const wheels = objects.filter((o) => !o.hidden && o.type === 'wheel')
  let midX = 0
  if (wheels.length >= 2) {
    const minX = Math.min(...wheels.map((w) => w.pos[0]))
    const maxX = Math.max(...wheels.map((w) => w.pos[0]))
    midX = maxX - minX > 150 ? (minX + maxX) * 0.5 : 0
  }

  const hasFramePartLink = (objId: string): boolean =>
    links.some(
      (l) => (l.a.id === objId && l.b.kind === 'part' && !bindings.has(l.b.id)) ||
        (l.b.id === objId && l.a.kind === 'part' && !bindings.has(l.a.id)),
    )

  const translateOnce = (id: string, delta: T.Vector3) => {
    if (movedIds.has(id)) return
    const entry = byId.get(id)
    if (!entry) return
    entry.o = {
      ...entry.o,
      pos: [entry.o.pos[0] + delta.x, entry.o.pos[1] + delta.y, entry.o.pos[2] + delta.z],
    }
    cur[entry.idx] = entry.o
    movedIds.add(id)
    objTransforms.set(id, {
      pivot: new T.Vector3(),
      qDelta: new T.Quaternion(),
      translation: delta.clone(),
    })
  }

  const rotateRigidlyOnce = (id: string, pivot: T.Vector3, qDelta: T.Quaternion, translation = new T.Vector3()) => {
    if (movedIds.has(id)) return
    const entry = byId.get(id)
    if (!entry) return
    const rel = vec(entry.o.pos).sub(pivot).applyQuaternion(qDelta)
    const nextPos = pivot.clone().add(rel).add(translation)
    const nextRot = quaternionToRot(qDelta.clone().multiply(objectQuaternion(entry.o.rot)))
    entry.o = {
      ...entry.o,
      pos: [nextPos.x, nextPos.y, nextPos.z],
      rot: nextRot,
    }
    cur[entry.idx] = entry.o
    movedIds.add(id)
    objTransforms.set(id, {
      pivot: pivot.clone(),
      qDelta: qDelta.clone(),
      translation,
    })
  }

  const findNearestOfType = (
    origin: T.Vector3,
    targetType: SceneObject['type'],
    snapLabels: string[],
    maxDist: number,
  ): SceneObject | undefined => {
    let best: { o: SceneObject; d: number } | undefined
    for (const o of objects) {
      if (o.hidden || o.type !== targetType) continue
      const sp = snapPos(o, parts, snapLabels)
      if (!sp) continue
      const d = sp.distanceTo(origin)
      if (d <= maxDist && (!best || d < best.d)) best = { o, d }
    }
    return best?.o
  }

  // 1. Double-wishbone / A-arm corners
  for (const armOrig of objects) {
    if (armOrig.hidden || armOrig.type !== 'a_arm') continue
    const isFront = armOrig.pos[0] < midX
    const isLeft = armOrig.params.side === 1 || armOrig.pos[1] < 0
    const corner: CornerKey = isFront
      ? isLeft
        ? 'frontLeft'
        : 'frontRight'
      : isLeft
        ? 'rearLeft'
        : 'rearRight'
    const bumpZ = cfg[corner]
    const sign = armOrig.params.side === 1 ? -1 : 1
    const q0 = objectQuaternion(armOrig.rot)
    const toLocal = (v: T.Vector3) => v.clone().sub(vec(armOrig.pos)).applyQuaternion(q0.clone().invert())
    const oldHub = snapPos(armOrig, parts, ['Ступица 4×110', 'Ось кулака', 'Внешняя ось'])!
    let rack: T.Vector3 | undefined
    for (const ends of bindings.values()) {
      const nodes = [...ends.values()]
      if (!nodes.some((n) => n.id === armOrig.id && n.node === 'Сошка')) continue
      const inner = nodes.find((n) => n.node === 'Левая тяга' || n.node === 'Правая тяга')
      const anchor = inner && resolveLinkNodePos(inner, objects, parts)
      if (anchor) rack = toLocal(anchor)
    }
    const { pose, angle } = wishbonePose(normalizeObjectParams('a_arm', armOrig.params), bumpZ, toLocal(oldHub), rack)
    const deg = Math.round(angle / DEG * 10) / 10
    const nextArm = { ...armOrig }
    previewPose.set(nextArm, pose)
    const entryArm = byId.get(armOrig.id)!
    cur[entryArm.idx] = entryArm.o = nextArm
    const worldRotation = (mat: T.Matrix4) => q0.clone().multiply(
      new T.Quaternion().setFromRotationMatrix(mat)).multiply(q0.clone().invert())
    const qDeltaArm = worldRotation(pose.lower)
    movedIds.add(armOrig.id)
    objTransforms.set(armOrig.id, { pivot: vec(armOrig.pos), qDelta: qDeltaArm, translation: new T.Vector3() })
    const newHub = snapPos(nextArm, parts, ['Ступица 4×110', 'Ось кулака', 'Внешняя ось'])!
    const deltaHub = newHub.sub(oldHub)
    const qHub = worldRotation(pose.upright)
    const followHub = (id: string) => rotateRigidlyOnce(id, oldHub, qHub, deltaHub)

    const linkedHubPeers = findLinkedPeers(armOrig.id, links, ['Ступица 4×110', 'Ось кулака', 'Внешняя ось'])
    for (const pid of linkedHubPeers) {
      const po = origById.get(pid)
      if (po && (po.type === 'wheel' || po.type === 'brake')) {
        followHub(pid)
      }
    }
    if (oldHub) {
      const nearWheel = findNearestOfType(oldHub, 'wheel', ['Ступица', 'Центр'], 95)
      if (nearWheel) {
        followHub(nearWheel.id)
        const wheelBrakePeers = findLinkedPeers(nearWheel.id, links, ['Ступица'])
        for (const bp of wheelBrakePeers) {
          if (origById.get(bp)?.type === 'brake') followHub(bp)
        }
      }
      const nearBrake = findNearestOfType(oldHub, 'brake', ['Ось диска', 'Центр'], 95)
      if (nearBrake) followHub(nearBrake.id)
    }

    // Articulated CV axle near corner
    if (oldHub) {
      const nearCv = findNearestOfType(oldHub, 'cv_joint', ['Конец 2', 'Конец 1', 'Центр'], 140)
      if (nearCv && !movedIds.has(nearCv.id)) {
        const entry = byId.get(nearCv.id)!
        const cvArt = Math.max(-45, Math.min(45, (nearCv.params.articulationDeg ?? 0) + sign * deg * 0.75))
        entry.o = {
          ...entry.o,
          pos: [
            entry.o.pos[0] + deltaHub.x * 0.5,
            entry.o.pos[1] + deltaHub.y * 0.5,
            entry.o.pos[2] + deltaHub.z * 0.5,
          ],
          params: { ...entry.o.params, articulationDeg: Math.round(cvArt * 10) / 10 },
        }
        cur[entry.idx] = entry.o
        movedIds.add(nearCv.id)
      }
    }

    // Shock connected to lower arm U-ear
    const oldEar = snapPos(armOrig, parts, ['Ухо аморта', 'Ступица 4×110', 'Внешняя ось'])
    const newEar = snapPos(nextArm, parts, ['Ухо аморта', 'Ступица 4×110', 'Внешняя ось'])
    const deltaEar = oldEar && newEar ? newEar.clone().sub(oldEar) : new T.Vector3(0, 0, bumpZ)
    let shockDeltaMm: number | undefined
    let bottomedOut = false

    const shockIds = new Set<string>(
      findLinkedPeers(armOrig.id, links, ['Ухо аморта']).filter((id) => origById.get(id)?.type === 'shock'),
    )
    if (!shockIds.size && oldEar) {
      const nearShock = findNearestOfType(oldEar, 'shock', ['Нижн. ухо'], 95)
      if (nearShock) shockIds.add(nearShock.id)
    }
    for (const sid of shockIds) {
      const shOrig = origById.get(sid)
      if (!shOrig || movedIds.has(sid)) continue
      const [oldBot, oldTop] = shockEndpoints(shOrig)
      const linked = findLinkedPeers(armOrig.id, links, ['Ухо аморта']).includes(sid)
      const nextBot = linked && newEar ? newEar : oldBot.clone().add(deltaEar)
      const fitted = fitShockToEndpoints(shOrig, nextBot, oldTop, 1, new T.Vector3(1, 0, 0).applyQuaternion(q0))
      const entry = byId.get(sid)!
      entry.o = fitted
      cur[entry.idx] = fitted
      movedIds.add(sid)
      shockDeltaMm = Math.round((fitted.params.length - shOrig.params.length) * 10) / 10
      bottomedOut = fitted.params.length <= 105
    }

    // Propagate any custom rigid payloads linked to this A-arm's hub or arm body
    const armAttachedNames: string[] = []
    const armHubVisited = new Set<string>()
    const armHubQueue: string[] = []
    const armBodyVisited = new Set<string>()
    const armBodyQueue: string[] = []
    const HUB_NODES = new Set(['Ступица 4×110', 'Ось кулака', 'Внешняя ось'])
    const ARM_BODY_NODES = new Set(['Ухо аморта'])
    for (const { peerId, srcNode } of findLinkedPeersWithNodes(armOrig.id, links)) {
      const po = origById.get(peerId)
      if (!po || po.hidden || movedIds.has(peerId) || RIGID_STOP_TYPES.has(po.type) || hasFramePartLink(peerId)) {
        continue
      }
      if (HUB_NODES.has(srcNode)) {
        armHubVisited.add(peerId)
        armHubQueue.push(peerId)
      } else if (ARM_BODY_NODES.has(srcNode)) {
        armBodyVisited.add(peerId)
        armBodyQueue.push(peerId)
      }
    }
    while (armHubQueue.length) {
      const uid = armHubQueue.shift()!
      if (!movedIds.has(uid)) {
        followHub(uid)
        const uo = origById.get(uid)
        if (uo) armAttachedNames.push(uo.name)
      }
      for (const { peerId: vid } of findLinkedPeersWithNodes(uid, links)) {
        const vo = origById.get(vid)
        if (
          !vo ||
          vo.hidden ||
          movedIds.has(vid) ||
          armHubVisited.has(vid) ||
          RIGID_STOP_TYPES.has(vo.type) ||
          hasFramePartLink(vid)
        ) {
          continue
        }
        armHubVisited.add(vid)
        armHubQueue.push(vid)
      }
    }
    const armPivot = vec(armOrig.pos)
    while (armBodyQueue.length) {
      const uid = armBodyQueue.shift()!
      if (!movedIds.has(uid)) {
        rotateRigidlyOnce(uid, armPivot, qDeltaArm)
        const uo = origById.get(uid)
        if (uo) armAttachedNames.push(uo.name)
      }
      for (const { peerId: vid } of findLinkedPeersWithNodes(uid, links)) {
        const vo = origById.get(vid)
        if (
          !vo ||
          vo.hidden ||
          movedIds.has(vid) ||
          armBodyVisited.has(vid) ||
          RIGID_STOP_TYPES.has(vo.type) ||
          hasFramePartLink(vid)
        ) {
          continue
        }
        armBodyVisited.add(vid)
        armBodyQueue.push(vid)
      }
    }

    telemetry.push({
      key: `${corner}:${armOrig.id}`,
      label: cornerLabel(corner),
      wheelBumpMm: Math.round(deltaHub.z * 10) / 10,
      armAngleDeg: deg,
      shockDeltaMm,
      bottomedOut,
      ...(armAttachedNames.length ? { attachedNames: armAttachedNames } : {}),
    })
  }

  // 2. Rear off-road swingarm ("rear_swingarm")
  for (const swOrig of objects) {
    if (swOrig.hidden || swOrig.type !== 'rear_swingarm') continue
    const rearBumpZ = (cfg.rearLeft + cfg.rearRight) * 0.5
    const len = Math.max(150, swOrig.params.axleOffset ?? swOrig.params.length ?? 380)
    const ratio = Math.max(-0.55, Math.min(0.55, rearBumpZ / len))
    const beta = Math.asin(ratio)
    const deg = Math.round(((beta * 180) / Math.PI) * 10) / 10

    const pivot = vec(swOrig.pos)
    const pivotAxis = new T.Vector3(0, 1, 0).applyQuaternion(objectQuaternion(swOrig.rot)).normalize()
    const qDeltaSw =
      Math.abs(beta) > 1e-5 ? new T.Quaternion().setFromAxisAngle(pivotAxis, -beta) : new T.Quaternion()

    let nextSw = swOrig
    if (Math.abs(beta) > 1e-5) {
      const qNext = qDeltaSw.clone().multiply(objectQuaternion(swOrig.rot))
      nextSw = { ...swOrig, rot: quaternionToRot(qNext) }
      const entry = byId.get(swOrig.id)!
      previewPose.set(nextSw, { mount: new T.Matrix4().makeRotationY(beta) })
      entry.o = nextSw
      cur[entry.idx] = nextSw
    }
    movedIds.add(swOrig.id)
    objTransforms.set(swOrig.id, {
      pivot: pivot.clone(),
      qDelta: qDeltaSw.clone(),
      translation: new T.Vector3(),
    })

    const oldAxlePos = snapPos(swOrig, parts, ['Ось заднего вала'])
    const newAxlePos = snapPos(nextSw, parts, ['Ось заднего вала'])
    const deltaAxle = oldAxlePos && newAxlePos ? newAxlePos.sub(oldAxlePos) : new T.Vector3(0, 0, rearBumpZ)

    const axleIds = new Set<string>(
      findLinkedPeers(swOrig.id, links, ['Ось заднего вала']).filter((id) => origById.get(id)?.type === 'rear_axle'),
    )
    if (!axleIds.size && oldAxlePos) {
      const nearAxle = findNearestOfType(oldAxlePos, 'rear_axle', ['Центр'], 100)
      if (nearAxle) axleIds.add(nearAxle.id)
    }
    for (const axId of axleIds) {
      rotateRigidlyOnce(axId, pivot, qDeltaSw)
      const axOrig = origById.get(axId)
      if (!axOrig) continue
      for (const peerId of findLinkedPeers(axId, links)) {
        const po = origById.get(peerId)
        if (!po) continue
        if (po.type === 'wheel') translateOnce(peerId, deltaAxle)
        else if (po.type === 'brake') rotateRigidlyOnce(peerId, pivot, qDeltaSw)
      }
      for (const endLbl of ['Левый торец', 'Правый торец']) {
        const ep = snapPos(axOrig, parts, [endLbl])
        if (!ep) continue
        const nearW = findNearestOfType(ep, 'wheel', ['Ступица', 'Центр'], 95)
        if (nearW) translateOnce(nearW.id, deltaAxle)
        const nearB = findNearestOfType(ep, 'brake', ['Ось диска', 'Центр'], 95)
        if (nearB) rotateRigidlyOnce(nearB.id, pivot, qDeltaSw)
      }
    }

    // Move any rear wheels near rear_swingarm if no rear_axle exists
    for (const endLbl of ['Левая опора оси', 'Правая опора оси']) {
      const ep = snapPos(swOrig, parts, [endLbl])
      if (!ep) continue
      const nearW = findNearestOfType(ep, 'wheel', ['Ступица', 'Центр'], 160)
      if (nearW) translateOnce(nearW.id, deltaAxle)
    }

    let shockDeltaMm: number | undefined
    let bottomedOut = false
    for (const earLbl of ['Ухо аморта лев.', 'Ухо аморта прав.']) {
      const oldEar = snapPos(swOrig, parts, [earLbl])
      const newEar = snapPos(nextSw, parts, [earLbl])
      if (!oldEar || !newEar) continue
      const deltaEar = newEar.clone().sub(oldEar)
      const earShocks = new Set<string>(
        findLinkedPeers(swOrig.id, links, [earLbl]).filter((id) => origById.get(id)?.type === 'shock'),
      )
      if (!earShocks.size) {
        const nearShock = findNearestOfType(oldEar, 'shock', ['Нижн. ухо'], 95)
        if (nearShock) earShocks.add(nearShock.id)
      }
      for (const sid of earShocks) {
        const shOrig = origById.get(sid)
        if (!shOrig || movedIds.has(sid)) continue
        const [oldBot, oldTop] = shockEndpoints(shOrig)
        const linked = findLinkedPeers(swOrig.id, links, [earLbl]).includes(sid)
        const fitted = fitShockToEndpoints(shOrig, linked ? newEar : oldBot.clone().add(deltaEar), oldTop, 1, pivotAxis)
        const entry = byId.get(sid)!
        entry.o = fitted
        cur[entry.idx] = fitted
        movedIds.add(sid)
        shockDeltaMm = Math.round((fitted.params.length - shOrig.params.length) * 10) / 10
        bottomedOut = bottomedOut || fitted.params.length <= 105
      }
    }

    // Rigid-body BFS for assemblies mounted on the swingarm (engine plate, engine, gearbox/CVT, etc.)
    const attachedNames: string[] = []
    const visited = new Set<string>()
    const queue: string[] = []

    const tryEnqueue = (peerId: string) => {
      if (visited.has(peerId) || movedIds.has(peerId)) return
      const po = origById.get(peerId)
      if (!po || po.hidden || RIGID_STOP_TYPES.has(po.type) || hasFramePartLink(peerId)) return
      visited.add(peerId)
      queue.push(peerId)
    }

    for (const { peerId, srcNode } of findLinkedPeersWithNodes(swOrig.id, links)) {
      if (SW_FRAME_NODES.has(srcNode)) continue
      tryEnqueue(peerId)
    }
    for (const axId of axleIds) {
      for (const { peerId } of findLinkedPeersWithNodes(axId, links)) {
        tryEnqueue(peerId)
      }
    }

    while (queue.length) {
      const uid = queue.shift()!
      if (!movedIds.has(uid)) {
        rotateRigidlyOnce(uid, pivot, qDeltaSw)
        const uo = origById.get(uid)
        if (uo) attachedNames.push(uo.name)
      }
      for (const { peerId: vid } of findLinkedPeersWithNodes(uid, links)) {
        tryEnqueue(vid)
      }
    }

    telemetry.push({
      key: `swingarm:${swOrig.id}`,
      label: 'Задний маятник',
      wheelBumpMm: Math.round(rearBumpZ * 10) / 10,
      armAngleDeg: deg,
      shockDeltaMm,
      bottomedOut,
      ...(attachedNames.length ? { attachedNames } : {}),
    })
  }

  // 3. Flex flexible route endpoints (hoses, cables, wires) attached to moved assemblies
  const movedCandidates: { id: string; obj: SceneObject; tf: RigidTransform; sps: T.Vector3[] }[] = []
  for (const [id, tf] of objTransforms.entries()) {
    const obj = origById.get(id)
    if (!obj || obj.hidden || obj.type === 'wheel' || obj.type === 'shock') continue
    const sps = objectSnapPoints(obj, parts).map((s) => s.point)
    movedCandidates.push({ id, obj, tf, sps })
  }

  const nextParts = parts.map((pt) => {
    if (!pt.route || pt.hidden || pt.pts.length < 2) return pt
    let changed = false
    const nextPts = pt.pts.map((c) => [...c] as Coord)
    const nextKnots = pt.knots ? pt.knots.map((k) => ({ ...k })) : undefined

    for (const endIdx of [0, pt.pts.length - 1]) {
      if (bindings.get(pt.id)?.has(endIdx)) continue
      const p0 = vec(pt.pts[endIdx])
      let bestTf: RigidTransform | null = null
      let bestDist = 35
      for (const cand of movedCandidates) {
        for (const sp of cand.sps) {
          const d = sp.distanceTo(p0)
          if (d <= bestDist) {
            bestDist = d
            bestTf = cand.tf
          }
        }
      }
      if (!bestTf) {
        for (const cand of movedCandidates) {
          if (!ROUTE_BOX_TYPES.has(cand.obj.type)) continue
          const [sx, sy, sz] = objectSize(cand.obj, parts)
          const margin = 15
          const c = cand.obj.pos
          if (
            Math.abs(p0.x - c[0]) <= sx * 0.5 + margin &&
            Math.abs(p0.y - c[1]) <= sy * 0.5 + margin &&
            Math.abs(p0.z - c[2]) <= sz * 0.5 + margin
          ) {
            bestTf = cand.tf
            break
          }
        }
      }
      if (bestTf) {
        const movedPt = applyRigidTransform(p0, bestTf)
        nextPts[endIdx] = [movedPt.x, movedPt.y, movedPt.z]
        if (nextKnots && nextKnots[endIdx]) {
          const k = nextKnots[endIdx]
          if (k.in) {
            const vin = vec(k.in).applyQuaternion(bestTf.qDelta)
            k.in = [vin.x, vin.y, vin.z]
          }
          if (k.out) {
            const vout = vec(k.out).applyQuaternion(bestTf.qDelta)
            k.out = [vout.x, vout.y, vout.z]
          }
        }
        changed = true
      }
    }

    return changed ? { ...pt, pts: nextPts, ...(nextKnots ? { knots: nextKnots } : {}) } : pt
  })

  return { objects: syncDrive(cur, links), parts: syncLinkedEndpoints(nextParts, cur, links), telemetry }
}

export type KinematicsTrack = 'wave' | 'bump' | 'diagonal' | 'roll'

export const KINEMATICS_DURATION_S = 4
export const SECTION_DURATION_S = 6

export type KinematicsMarker = {
  t: number
  kind: 'bottomOut'
  label: string
}

export function evaluateKinematicsTrack(
  t: number,
  track: KinematicsTrack,
  base: Pick<KinematicsConfig, 'linkFront' | 'linkRear'>,
  hasRearIndep: boolean,
): KinematicsConfig {
  const clamped = ((t % 1) + 1) % 1
  const phase = clamped * Math.PI * 2
  const s = Math.sin(phase)

  let frontLeft = 0
  let frontRight = 0
  let rearLeft = 0
  let rearRight = 0

  if (track === 'wave') {
    const f = Math.round(s * 85)
    const r = Math.round(Math.sin(phase + Math.PI * 0.65) * 75)
    frontLeft = f
    frontRight = base.linkFront ? f : Math.round(-f * 0.8)
    rearLeft = r
    rearRight = base.linkRear || !hasRearIndep ? r : Math.round(-r * 0.8)
  } else if (track === 'bump') {
    const v = Math.round(s >= 0 ? s * 110 : s * 70)
    frontLeft = v
    frontRight = v
    rearLeft = v
    rearRight = v
  } else if (track === 'diagonal') {
    const a = Math.round(s >= 0 ? s * 95 : s * 55)
    const b = Math.round(-s >= 0 ? -s * 95 : -s * 55)
    frontLeft = a
    frontRight = base.linkFront ? a : b
    rearLeft = b
    rearRight = base.linkRear || !hasRearIndep ? b : a
  } else {
    const left = Math.round(s * 75)
    const right = Math.round(-s * 75)
    frontLeft = left
    frontRight = base.linkFront ? left : right
    rearLeft = left
    rearRight = base.linkRear || !hasRearIndep ? left : right
  }

  return {
    enabled: true,
    frontLeft,
    frontRight,
    rearLeft,
    rearRight,
    linkFront: base.linkFront,
    linkRear: base.linkRear,
  }
}

export function sampleKinematicsMarkers(
  objects: SceneObject[],
  parts: Part[],
  links: ObjectLink[] | undefined,
  track: KinematicsTrack,
  base: Pick<KinematicsConfig, 'linkFront' | 'linkRear'>,
  hasRearIndep: boolean,
  samples = 48,
): KinematicsMarker[] {
  const markers: KinematicsMarker[] = []
  let prevBottomed = false
  for (let i = 0; i <= samples; i++) {
    const t = i / samples
    const cfg = evaluateKinematicsTrack(t, track, base, hasRearIndep)
    const { telemetry } = solveSuspensionKinematics(objects, parts, links, cfg)
    const bad = telemetry.find((item) => item.bottomedOut)
    const isBottomed = Boolean(bad)
    if (isBottomed && !prevBottomed && bad) {
      markers.push({
        t,
        kind: 'bottomOut',
        label: `Пробой: ${bad.label} (${Math.round(t * 100)}%)`,
      })
    }
    prevBottomed = isBottomed
  }
  return markers
}

export function sectionOffsetFromT(t: number, min: number, max: number): number {
  const clamped = Math.max(0, Math.min(1, t))
  return Math.round(min + (max - min) * clamped)
}

export function sectionTFromOffset(offset: number, min: number, max: number): number {
  if (max <= min) return 0.5
  return Math.max(0, Math.min(1, (offset - min) / (max - min)))
}

export type TimelineSpeed = 0.25 | 0.5 | 1 | 2
