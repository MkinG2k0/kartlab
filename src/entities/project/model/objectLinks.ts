import * as T from 'three'
import { centers } from '../catalog/drive'
import { isAxleBearingNode } from '../catalog/assemblies/rearAxleBearings'
import { syncDrive, driveTarget } from './driveLinks'
import {
  anchorIndices,
  uid,
  vec,
  type ObjectLink,
  type ObjectLinkNode,
  type Part,
  type SceneObject,
  type SceneObjectType,
} from './model'
import { fitShockToEndpoints, objectQuaternion, objectSnapPoints, shockEndpoints, syncObjectMirrors } from '../catalog/sceneObjects'
import type { ObjectSnapPoint } from '../catalog/sceneObjects'
import { CUSTOM_ORIGIN_SNAP_ID, isCustomSnapId, stabilizeObjectLinkNode } from './objectSnapIdentity'

export type NodeRole =
  | 'hub'
  | 'shock_eye'
  | 'frame_mount'
  | 'deck_mount'
  | 'axle_center'
  | 'drive'
  | 'steering'
  | 'hydraulic'
  | 'generic'

const DECK_PAYLOAD_TYPES = new Set<SceneObjectType>([
  'plate',
  'box',
  'engine',
  'gearbox',
  'battery',
  'fuel_tank',
  'bracket',
  'cylinder',
  'capsule',
  'light',
])
const DECK_BOTTOM_LABELS = ['Низ', 'Опора', 'Низ АКБ', 'База сварки', 'Основание']

export function snapNodeRole(type: SceneObjectType, label: string): NodeRole {
  if (type === 'rear_swingarm' && label === 'Площадка (верх)') {
    return 'deck_mount'
  }
  if (
    (type === 'rear_swingarm' && label === 'Ось заднего вала') ||
    (type === 'rear_axle' && label === 'Центр')
  ) {
    return 'axle_center'
  }
  if (
    label === 'Ступица' ||
    label === 'Ступица 4×110' ||
    label === 'Ось диска' ||
    label === 'Внешняя ось' ||
    (type === 'a_arm' && label === 'Ось кулака')
  ) {
    return 'hub'
  }
  if (label === 'Левый торец' || label === 'Правый торец') {
    return type === 'rear_axle' ? 'hub' : 'drive'
  }
  if (
    label === 'Верх. ухо' ||
    label === 'Нижн. ухо' ||
    label === 'Ухо аморта' ||
    label === 'Ухо аморта лев.' ||
    label === 'Ухо аморта прав.' ||
    label === 'Ось болта'
  ) {
    return 'shock_eye'
  }
  if (
    label === 'Крепление низ' ||
    label === 'Крепление верх' ||
    label === 'База к раме низ' ||
    label === 'База к раме верх' ||
    label === 'База к раме' ||
    label === 'Ось к раме' ||
    label === 'Ось шарнира (к раме)' ||
    label === 'Ось шарнира' ||
    label === 'Сварка рычага' ||
    label === 'Втулка рамы лев.' ||
    label === 'Втулка рамы прав.' ||
    label === 'Левая опора оси' ||
    label === 'Правая опора оси' ||
    label === 'Основание' ||
    label === 'Опора' ||
    label === 'Салазки' ||
    label === 'Низ АКБ' ||
    label === 'Низ' ||
    label === 'Подшипник левый' ||
    label === 'Подшипник правый' ||
    label === 'Верх'
  ) {
    return 'frame_mount'
  }
  if (
    label === 'Вал' ||
    label === 'Входной вал' ||
    label === 'Выходной вал' ||
    label === 'Звезда (центр)' ||
    label === 'Тормозной диск'
  ) {
    return 'drive'
  }
  if (label === 'Левая тяга' || label === 'Правая тяга' || label === 'Сошка') {
    return 'steering'
  }
  if (label === 'Выход ГТЦ' || label === 'Штуцер суппорта') {
    return 'hydraulic'
  }
  return 'generic'
}

function snapNodeRoles(type: SceneObjectType, label: string): NodeRole[] {
  const primary = snapNodeRole(type, label)
  const roles: NodeRole[] = [primary]
  if ((label === 'Левый торец' || label === 'Правый торец') && !roles.includes('drive')) {
    roles.push('drive')
  }
  if (label === 'Ось кулака' && !roles.includes('steering')) {
    roles.push('steering')
  }
  if (type === 'bracket' && label === 'Ось болта') {
    roles.push('frame_mount')
  }
  if ((label === 'Подшипник левый' || label === 'Подшипник правый') && !roles.includes('frame_mount')) {
    roles.push('frame_mount')
  }
  if (DECK_PAYLOAD_TYPES.has(type) && DECK_BOTTOM_LABELS.includes(label) && !roles.includes('deck_mount')) {
    roles.push('deck_mount')
  }
  return roles
}

export function pairCompatibility(
  a: { kind: 'object' | 'part'; type?: SceneObjectType; label?: string },
  b: { kind: 'object' | 'part'; type?: SceneObjectType; label?: string },
): number {
  if (a.type === 'chain' || b.type === 'chain') {
    const [chain, wheel] = a.type === 'chain' ? [a,b] : [b,a]
    if (!centers.some(c => c === chain.label)) return 0
    return (wheel.type === 'sprocket' && wheel.label === 'Центр') ||
      (wheel.type === 'rear_axle' && wheel.label === 'Звезда (центр)') ? 4 : 0
  }
  if (a.type === 'sprocket' || b.type === 'sprocket') {
    const shaft = a.type === 'sprocket' ? b : a
    return (shaft.type === 'gearbox' && shaft.label === 'Посадка звезды') ||
      (shaft.type === 'engine' && shaft.label === 'Вал') ? 4 : 0
  }
  const rolesA: NodeRole[] =
    a.kind === 'part' ? ['frame_mount'] : snapNodeRoles(a.type ?? 'box', a.label ?? 'Центр')
  const rolesB: NodeRole[] =
    b.kind === 'part' ? ['frame_mount'] : snapNodeRoles(b.type ?? 'box', b.label ?? 'Центр')

  for (const r of rolesA) {
    if (r !== 'generic' && rolesB.includes(r)) return 3
  }
  if (
    (a.kind === 'object' && a.label === 'Центр') ||
    (b.kind === 'object' && b.label === 'Центр')
  ) {
    return 1
  }
  return 2
}

function partMidpoint(part: Part): T.Vector3 | null {
  if (part.pts.length < 2) return null
  return vec(part.pts[0]).add(vec(part.pts.at(-1)!)).multiplyScalar(0.5)
}

export function resolveLinkNodePos(
  node: ObjectLinkNode,
  objects: SceneObject[],
  parts: Part[],
): T.Vector3 | null {
  if (node.kind === 'object') {
    const obj = objects.find((o) => o.id === node.id)
    if (!obj) return null
    const end = stabilizeObjectLinkNode(node, obj)
    if (end.snapId !== undefined) {
      if (obj.type !== 'custom') return null
      if (end.snapId === CUSTOM_ORIGIN_SNAP_ID) return vec(obj.pos)
      return objectSnapPoints(obj, parts).find((sp) => sp.snapId === end.snapId)?.point.clone() ?? null
    }
    const sp = objectSnapPoints(obj, parts).find((s) => s.label === end.node)
    if (sp) return sp.point.clone()
    return obj.type === 'custom' || (obj.type === 'rear_axle' && isAxleBearingNode(end.node)) ? null : vec(obj.pos)
  }
  const part = parts.find((p) => p.id === node.id)
  if (!part) return null
  if (node.node === 'mid') return partMidpoint(part)
  if (typeof node.node !== 'number') return null
  const pt = part.pts[node.node]
  return pt ? vec(pt) : null
}

function endpointKey(n: ObjectLinkNode) {
  return JSON.stringify([n.kind, n.id, n.snapId ?? n.node, n.snapId === undefined])
}

function snapEndpoint(id: string, sp: Pick<ObjectSnapPoint, 'label' | 'snapId'>): ObjectLinkNode {
  return sp.snapId === undefined
    ? { kind: 'object', id, node: sp.label }
    : { kind: 'object', id, node: sp.label, snapId: sp.snapId }
}

export function sanitizeObjectLinks(
  objects: SceneObject[],
  parts: Part[],
  links: ObjectLink[] | undefined,
): ObjectLink[] {
  if (!links?.length) return []
  const objById = new Map(objects.map((o) => [o.id, o]))
  const partById = new Map(parts.map((p) => [p.id, p]))
  const validEnd = (n: ObjectLinkNode): boolean => {
    if (!n || typeof n.id !== 'string') return false
    if (n.kind === 'object') {
      const o = objById.get(n.id)
      if (!o || typeof n.node !== 'string') return false
      // Preserve dormant endpoints by exact identity, never by fallback.
      if (o.type === 'custom') return n.snapId === undefined || isCustomSnapId(n.snapId)
      return n.snapId === undefined && ((o.type === 'rear_axle' && isAxleBearingNode(n.node)) ||
        objectSnapPoints(o, parts).some((s) => s.label === n.node))
    }
    if (n.kind === 'part') {
      const pt = partById.get(n.id)
      if (!pt || n.snapId !== undefined) return false
      if (n.node === 'mid') return pt.pts.length >= 2
      return typeof n.node === 'number' && anchorIndices(pt).includes(n.node)
    }
    return false
  }
  const out: ObjectLink[] = []
  const seen = new Set<string>()
  for (const l of links) {
    if (!l || typeof l.id !== 'string') continue
    if (!validEnd(l.a) || !validEnd(l.b)) continue
    if (l.a.kind === l.b.kind && l.a.id === l.b.id) continue
    const a = stabilizeObjectLinkNode(l.a, objById.get(l.a.id))
    const b = stabilizeObjectLinkNode(l.b, objById.get(l.b.id))
    const ka = endpointKey(a)
    const kb = endpointKey(b)
    const pairKey = JSON.stringify([ka, kb].sort())
    if (seen.has(pairKey)) continue
    seen.add(pairKey)
    out.push(a === l.a && b === l.b ? l : { ...l, a, b })
  }
  return out
}

export function addObjectLink(
  links: ObjectLink[] | undefined,
  a: ObjectLinkNode,
  b: ObjectLinkNode,
): ObjectLink[] {
  const cur = links ?? []
  if (a.kind === b.kind && a.id === b.id) return cur
  const ka = endpointKey(a)
  const kb = endpointKey(b)
  const dup = cur.some((l) => {
    const la = endpointKey(l.a)
    const lb = endpointKey(l.b)
    if ((la === ka && lb === kb) || (la === kb && lb === ka)) return true
    const sameTargets =
      (l.a.kind === a.kind && l.a.id === a.id && l.b.kind === b.kind && l.b.id === b.id) ||
      (l.a.kind === b.kind && l.a.id === b.id && l.b.kind === a.kind && l.b.id === a.id)
    if (sameTargets && (la === ka || lb === ka || la === kb || lb === kb)) return true
    return false
  })
  if (dup) return cur
  const center = [a,b].find(n => n.kind === 'object' && n.snapId === undefined && centers.some(c => c === n.node))
  const kept = center ? removeObjectNodeLinks(cur, center.id, String(center.node)) : cur
  return [...kept, { id: uid(), a, b }]
}

/** Mirror endpoint ownership without reinterpreting a display label as a node ID. */
export function addMirroredObjectLink(
  links: ObjectLink[],
  { from, to }: { from: ObjectLinkNode; to: ObjectLinkNode },
  objects: SceneObject[],
  parts: Part[],
): ObjectLink[] {
  const peer = (end: ObjectLinkNode) => (end.kind === 'object' ? objects : parts)
    .find(item => item.id === end.id)?.mirror?.peer
  const fromPeer = peer(from)
  if (!fromPeer) return links
  const toPeer = peer(to)
  return toPeer
    ? addObjectLink(links, { ...from, id: fromPeer }, { ...to, id: toPeer })
    : links
}

export function removeObjectLink(links: ObjectLink[] | undefined, linkId: string): ObjectLink[] {
  if (!links?.length) return []
  return links.filter((l) => l.id !== linkId)
}

export function unbindObjectLinks(links: ObjectLink[] | undefined, ids: Set<string>): ObjectLink[] {
  if (!links?.length) return []
  return links.filter((l) => !ids.has(l.a.id) && !ids.has(l.b.id))
}

export function removeObjectNodeLinks(
  links: ObjectLink[] | undefined,
  objId: string,
  nodeLabel: string,
): ObjectLink[] {
  if (!links?.length) return []
  return links.filter(
    (l) =>
      !(
        (l.a.kind === 'object' && l.a.id === objId && l.a.snapId === undefined && l.a.node === nodeLabel) ||
        (l.b.kind === 'object' && l.b.id === objId && l.b.snapId === undefined && l.b.node === nodeLabel)
      ),
  )
}

export function objectLinksFor(links: ObjectLink[] | undefined, id: string): ObjectLink[] {
  if (!links?.length) return []
  return links.filter((l) => l.a.id === id || l.b.id === id)
}

export function linkedObjectNodes(links: ObjectLink[] | undefined, obj: SceneObject): Set<string> {
  const set = new Set<string>()
  for (const { a, b } of links ?? []) {
    for (const end of [a, b]) {
      if (end.kind !== 'object' || end.id !== obj.id || typeof end.node !== 'string') continue
      const node = stabilizeObjectLinkNode(end, obj)
      set.add(node.snapId ?? end.node)
    }
  }
  return set
}

export function connectedObjectIds(
  links: ObjectLink[] | undefined,
  startIds: Set<string>,
  objects: SceneObject[],
  parts: Part[],
): Set<string> {
  const visited = new Set(startIds)
  if (!links?.length) return visited
  const queue = [...startIds]
  const active = activeObjectLinks(links, objects, parts)
  while (queue.length) {
    const id = queue.pop()!
    for (const l of active) {
      if (l.a.kind === 'object' && l.b.kind === 'object') {
        if (l.a.id === id && !visited.has(l.b.id)) {
          visited.add(l.b.id)
          queue.push(l.b.id)
        } else if (l.b.id === id && !visited.has(l.a.id)) {
          visited.add(l.a.id)
          queue.push(l.a.id)
        }
      }
    }
  }
  return visited
}

function sameObjGeometry(a: SceneObject, b: SceneObject): boolean {
  if (
    Math.abs(a.pos[0] - b.pos[0]) > 1e-6 ||
    Math.abs(a.pos[1] - b.pos[1]) > 1e-6 ||
    Math.abs(a.pos[2] - b.pos[2]) > 1e-6 ||
    Math.abs(a.rot[0] - b.rot[0]) > 1e-6 ||
    Math.abs(a.rot[1] - b.rot[1]) > 1e-6 ||
    Math.abs(a.rot[2] - b.rot[2]) > 1e-6
  ) {
    return false
  }
  const ak = Object.keys(a.params)
  const bk = Object.keys(b.params)
  if (ak.length !== bk.length) return false
  for (const k of ak) {
    if (a.params[k] !== b.params[k]) return false
  }
  return true
}

function samePartGeometry(a: Part, b: Part): boolean {
  if (a.pts.length !== b.pts.length) return false
  for (let i = 0; i < a.pts.length; i++) {
    if (
      Math.abs(a.pts[i][0] - b.pts[i][0]) > 1e-6 ||
      Math.abs(a.pts[i][1] - b.pts[i][1]) > 1e-6 ||
      Math.abs(a.pts[i][2] - b.pts[i][2]) > 1e-6
    ) {
      return false
    }
  }
  return true
}

// Dormant endpoints stay in the document but do not constrain geometry.
export function activeObjectLinks(
  links: ObjectLink[] | undefined,
  objects: SceneObject[],
  parts: Part[],
): ObjectLink[] {
  if (!links?.length) return links ?? []
  const dynamic = new Map(objects.filter((o) => o.type === 'custom' || o.type === 'rear_axle').map((o) => [o.id, o.type]))
  if (!dynamic.size) return links
  const active = (n: ObjectLinkNode) => n.kind !== 'object' ||
    (dynamic.get(n.id) !== 'custom' && !(dynamic.get(n.id) === 'rear_axle' && isAxleBearingNode(n.node))) ||
    resolveLinkNodePos(n, objects, parts) !== null
  return links.filter(({ a, b }) => active(a) && active(b))
}

// A rod or hose follows the joint at each end. It is not a chassis anchor.
export function endpointBindings(links: ObjectLink[] | undefined) {
  const bindings = new Map<string, Map<number, ObjectLinkNode>>()
  for (const { a, b } of links ?? []) {
    const [pt, obj] = a.kind === 'part' ? [a, b] : [b, a]
    if (pt.kind !== 'part' || obj.kind !== 'object' || typeof pt.node !== 'number') continue
    const role = snapNodeRole('box', String(obj.node))
    if (role !== 'steering' && role !== 'hydraulic') continue
    if (!bindings.has(pt.id)) bindings.set(pt.id, new Map())
    bindings.get(pt.id)!.set(pt.node, obj)
  }
  return bindings
}

export function syncLinkedEndpoints(parts: Part[], objects: SceneObject[], links: ObjectLink[] | undefined) {
  const bindings = endpointBindings(links)
  if (!bindings.size) return parts
  return parts.map((part) => {
    const ends = bindings.get(part.id)
    if (!ends) return part
    let pts = part.pts
    for (const [i, node] of ends) {
      const point = resolveLinkNodePos(node, objects, parts)
      if (!point || !pts[i] || point.distanceToSquared(vec(pts[i])) < 1e-12) continue
      if (pts === part.pts) pts = [...pts]
      pts[i] = point.toArray()
    }
    return pts === part.pts ? part : { ...part, pts }
  })
}

export function syncObjectLinks(
  nextObjects: SceneObject[],
  prevObjects: SceneObject[],
  nextParts: Part[],
  prevParts: Part[],
  links: ObjectLink[] | undefined,
  editedObjIds: Set<string>,
  editedPartIds: Set<string>,
): SceneObject[] {
  if (!links?.length) return nextObjects

  const curObjs = [...nextObjects]
  const curById = new Map(curObjs.map((o, idx) => [o.id, { o, idx }]))
  const prevObjById = new Map(prevObjects.map((o) => [o.id, o]))
  const prevPartById = new Map(prevParts.map((p) => [p.id, p]))

  const active = activeObjectLinks(links, nextObjects, nextParts)
  const bindings = endpointBindings(active)
  const settledObjs = new Set<string>(editedObjIds)
  for (const o of curObjs) {
    const prev = prevObjById.get(o.id)
    if (prev && !sameObjGeometry(o, prev)) settledObjs.add(o.id)
  }

  const settledParts = new Set<string>(editedPartIds)
  for (const pt of nextParts) {
    const prev = prevPartById.get(pt.id)
    if (prev && !samePartGeometry(pt, prev)) settledParts.add(pt.id)
  }

  const newlyMovedObjs = new Set<string>()

  const propagate = (seedObjs: string[], seedParts: string[]) => {
    const objQueue = [...seedObjs]
    const partQueue = [...seedParts]

    while (objQueue.length || partQueue.length) {
      let srcKind: 'object' | 'part'
      let srcId: string
      if (partQueue.length) {
        srcKind = 'part'
        srcId = partQueue.shift()!
      } else {
        srcKind = 'object'
        srcId = objQueue.shift()!
      }

      for (const l of active) {
        let srcNode: ObjectLinkNode | null = null
        let dstNode: ObjectLinkNode | null = null
        if (l.a.kind === srcKind && l.a.id === srcId) {
          srcNode = l.a
          dstNode = l.b
        } else if (l.b.kind === srcKind && l.b.id === srcId) {
          srcNode = l.b
          dstNode = l.a
        }
        if (!srcNode || !dstNode || dstNode.kind !== 'object') continue
        if (srcKind === 'part' && bindings.get(srcId)?.get(Number(srcNode.node))?.id === dstNode.id) continue
        if (settledObjs.has(dstNode.id)) continue

        const dstEntry = curById.get(dstNode.id)
        if (!dstEntry || dstEntry.o.sourcePartIds?.length) continue
        if ([dstEntry.o.type, curById.get(srcId)?.o.type].some(t => t === 'chain' || t === 'sprocket')) continue

        if (dstEntry.o.type === 'shock') {
          const botLinks = active.filter(
            (x) =>
              (x.a.kind === 'object' && x.a.id === dstNode.id && x.a.node === 'Нижн. ухо') ||
              (x.b.kind === 'object' && x.b.id === dstNode.id && x.b.node === 'Нижн. ухо'),
          )
          const topLinks = active.filter(
            (x) =>
              (x.a.kind === 'object' && x.a.id === dstNode.id && x.a.node === 'Верх. ухо') ||
              (x.b.kind === 'object' && x.b.id === dstNode.id && x.b.node === 'Верх. ухо'),
          )
          if (botLinks.length > 0 && topLinks.length > 0) {
            const resolveEyeDelta = (eyeLinks: ObjectLink[]): T.Vector3 => {
              for (const el of eyeLinks) {
                const other = el.a.id === dstNode.id ? el.b : el.a
                const op = resolveLinkNodePos(other, prevObjects, prevParts)
                const np = resolveLinkNodePos(other, curObjs, nextParts)
                if (op && np) {
                  const diff = np.clone().sub(op)
                  if (diff.length() > 1e-5) return diff
                }
              }
              return new T.Vector3(0, 0, 0)
            }
            const botDelta = resolveEyeDelta(botLinks)
            const topDelta = resolveEyeDelta(topLinks)
            if (botDelta.length() <= 1e-5 && topDelta.length() <= 1e-5) continue
            const [oldBot, oldTop] = shockEndpoints(prevObjById.get(dstNode.id) ?? dstEntry.o)
            const fixedEnd =
              botDelta.length() <= 1e-5 ? (0 as const) : topDelta.length() <= 1e-5 ? (1 as const) : undefined
            const moved = fitShockToEndpoints(
              dstEntry.o,
              oldBot.clone().add(botDelta),
              oldTop.clone().add(topDelta),
              fixedEnd,
            )
            curObjs[dstEntry.idx] = moved
            dstEntry.o = moved
            settledObjs.add(dstNode.id)
            newlyMovedObjs.add(dstNode.id)
            objQueue.push(dstNode.id)
            continue
          }
        }
        const oldPos = resolveLinkNodePos(srcNode, prevObjects, prevParts)
        const newPos = resolveLinkNodePos(srcNode, curObjs, nextParts)
        if (!oldPos || !newPos) continue
        const delta = newPos.sub(oldPos)
        if (delta.length() <= 1e-5) continue

        const moved: SceneObject = {
          ...dstEntry.o,
          pos: [
            dstEntry.o.pos[0] + delta.x,
            dstEntry.o.pos[1] + delta.y,
            dstEntry.o.pos[2] + delta.z,
          ],
        }
        curObjs[dstEntry.idx] = moved
        dstEntry.o = moved
        settledObjs.add(dstNode.id)
        newlyMovedObjs.add(dstNode.id)
        objQueue.push(dstNode.id)
      }
    }
  }

  propagate([...settledObjs], [...settledParts])

  if (newlyMovedObjs.size) {
    const mirrored = syncObjectMirrors(curObjs, newlyMovedObjs)
    const mirrorMoved: string[] = []
    mirrored.forEach((mo, i) => {
      if (mo !== curObjs[i]) {
        curObjs[i] = mo
        const entry = curById.get(mo.id)
        if (entry) entry.o = mo
        if (!settledObjs.has(mo.id)) {
          settledObjs.add(mo.id)
          mirrorMoved.push(mo.id)
        }
      }
    })
    if (mirrorMoved.length) {
      propagate(mirrorMoved, [])
    }
  }

  return syncDrive(curObjs, active, prevObjById)
}

export type MagneticSnapMatch = {
  delta: T.Vector3
  fromObjId: string
  fromLabel: string
  fromSnapId?: string
  to: ObjectLinkNode
  toLabel: string
  toName: string
  worldPoint: T.Vector3
  priority: number
  screenDist: number
  worldDist: number
}

function findSnapMatch(
  fromPoints: (ObjectSnapPoint & { fromObj: SceneObject })[],
  ignoreObjIds: Set<string>,
  allObjects: SceneObject[],
  allParts: Part[],
  project: (p: T.Vector3) => T.Vector2,
  axisDir?: T.Vector3,
  screenRadiusPx = 26,
  worldMaxDist = 140,
  allowScreen3DSnap = false,
): MagneticSnapMatch | null {
  const normAxis = axisDir ? axisDir.clone().normalize() : undefined
  const targetObjects = allObjects.filter(
    (o) => !o.hidden && !ignoreObjIds.has(o.id) && o.type !== 'skid_plate',
  )
  const targetParts = allParts.filter((p) => !p.hidden && !p.route)

  let best: MagneticSnapMatch | null = null
  let bestScore = -Infinity

  const consider = (
    fromObj: SceneObject,
    fromSp: ObjectSnapPoint,
    toNode: ObjectLinkNode,
    toPoint: T.Vector3,
    toLabel: string,
    toName: string,
    priority: number,
  ) => {
    if (!priority) return
    const rawDelta = toPoint.clone().sub(fromSp.point)
    let delta: T.Vector3
    let worldDist: number
    if (normAxis) {
      const along = rawDelta.dot(normAxis)
      const perp = rawDelta.clone().addScaledVector(normAxis, -along).length()
      if (perp > 8) return
      delta = normAxis.clone().multiplyScalar(along)
      worldDist = Math.abs(along)
    } else {
      delta = rawDelta
      worldDist = rawDelta.length()
    }
    const screenDist = project(fromSp.point).distanceTo(project(toPoint))
    const screen3dOk =
      (allowScreen3DSnap || priority === 4) && !normAxis && screenDist <= screenRadiusPx && (priority >= 3 || toNode.kind === 'part')
    if (!((screenDist <= screenRadiusPx && worldDist <= worldMaxDist) || (priority !== 4 && worldDist <= 28) || screen3dOk)) return

    const score = priority * 1000 - screenDist * 10 - worldDist * 0.1
    if (score > bestScore) {
      bestScore = score
      best = {
        delta,
        fromObjId: fromObj.id,
        fromLabel: fromSp.label,
        fromSnapId: fromSp.snapId,
        to: toNode,
        toLabel,
        toName,
        worldPoint: toPoint.clone(),
        priority,
        screenDist,
        worldDist,
      }
    }
  }

  for (const { fromObj, ...fsp } of fromPoints) {
    for (const tObj of targetObjects) {
      const toSps = objectSnapPoints(tObj, allParts)
      for (const tsp of toSps) {
        const pri = pairCompatibility(
          { kind: 'object', type: fromObj.type, label: fsp.label },
          { kind: 'object', type: tObj.type, label: tsp.label },
        )
        consider(
          fromObj,
          fsp,
          snapEndpoint(tObj.id, tsp),
          tsp.point,
          tsp.label,
          tObj.name,
          pri,
        )
      }
    }
    for (const tPart of targetParts) {
      const midPt = partMidpoint(tPart)
      if (midPt) {
        const pri = pairCompatibility(
          { kind: 'object', type: fromObj.type, label: fsp.label },
          { kind: 'part' },
        )
        consider(
          fromObj,
          fsp,
          { kind: 'part', id: tPart.id, node: 'mid' },
          midPt,
          'Середина',
          tPart.name,
          pri,
        )
      }
      for (const idx of anchorIndices(tPart)) {
        const pt = vec(tPart.pts[idx])
        const pri = pairCompatibility(
          { kind: 'object', type: fromObj.type, label: fsp.label },
          { kind: 'part' },
        )
        consider(
          fromObj,
          fsp,
          { kind: 'part', id: tPart.id, node: idx },
          pt,
          `Узел ${idx + 1}`,
          tPart.name,
          pri,
        )
      }
    }
  }

  return best
}

export function findMagneticObjectSnap(
  movingObjs: SceneObject[],
  ignoreObjIds: Set<string>,
  allObjects: SceneObject[],
  allParts: Part[],
  project: (p: T.Vector3) => T.Vector2,
  axisDir?: T.Vector3,
  screenRadiusPx = 26,
  worldMaxDist = 140,
): MagneticSnapMatch | null {
  const fromPoints: (ObjectSnapPoint & { fromObj: SceneObject })[] = []
  for (const mObj of movingObjs) {
    if (mObj.type === 'skid_plate') continue
    for (const fsp of objectSnapPoints(mObj, allParts)) {
      fromPoints.push({ fromObj: mObj, ...fsp })
    }
  }
  return findSnapMatch(
    fromPoints,
    ignoreObjIds,
    allObjects,
    allParts,
    project,
    axisDir,
    screenRadiusPx,
    worldMaxDist,
  )
}

export function findMagneticNodeSnap(
  fromObj: SceneObject,
  fromLabel: string,
  fromPoint: T.Vector3,
  ignoreObjIds: Set<string>,
  allObjects: SceneObject[],
  allParts: Part[],
  project: (p: T.Vector3) => T.Vector2,
  axisDir?: T.Vector3,
  screenRadiusPx = 28,
  worldMaxDist = 220,
): MagneticSnapMatch | null {
  return findSnapMatch(
    [{ fromObj, point: fromPoint, label: fromLabel }],
    ignoreObjIds,
    allObjects,
    allParts,
    project,
    axisDir,
    screenRadiusPx,
    worldMaxDist,
    true,
  )
}

export function autoBindObjectLinks(
  objects: SceneObject[],
  parts: Part[],
  existingLinks: ObjectLink[] | undefined,
  tol = 60,
  scopeIds?: Set<string>,
): { links: ObjectLink[]; added: number; summary: string[] } {
  let links = sanitizeObjectLinks(objects, parts, existingLinks)
  const beforeCount = links.length
  const visible = objects.filter((o) => !o.hidden && o.type !== 'skid_plate')
  const visibleParts = parts.filter((pt) => !pt.hidden && !pt.route)
  const summary: string[] = []

  const spsMap = new Map<string, ObjectSnapPoint[]>()
  for (const o of visible) spsMap.set(o.id, objectSnapPoints(o, parts))

  for (let i = 0; i < visible.length; i++) {
    for (let j = i + 1; j < visible.length; j++) {
      const oa = visible[i]
      const ob = visible[j]
      if (oa.mirror?.peer === ob.id || ob.mirror?.peer === oa.id) continue
      if (scopeIds && !scopeIds.has(oa.id) && !scopeIds.has(ob.id)) continue

      const spsA = spsMap.get(oa.id)!
      const spsB = spsMap.get(ob.id)!
      let bestPair: { a: ObjectSnapPoint; b: ObjectSnapPoint; dist: number } | null = null

      for (const sa of spsA) {
        for (const sb of spsB) {
          const pri = pairCompatibility(
            { kind: 'object', type: oa.type, label: sa.label },
            { kind: 'object', type: ob.type, label: sb.label },
          )
          if (pri < 3) continue
          if ((oa.type==='chain' && driveTarget(links,oa.id,sa.label)) ||
              (ob.type==='chain' && driveTarget(links,ob.id,sb.label))) continue
          const d = sa.point.distanceTo(sb.point)
          if (d <= tol && (!bestPair || d < bestPair.dist)) {
            bestPair = { a: sa, b: sb, dist: d }
          }
        }
      }

      if (bestPair) {
        const next = addObjectLink(
          links,
          snapEndpoint(oa.id, bestPair.a),
          snapEndpoint(ob.id, bestPair.b),
        )
        if (next.length > links.length) {
          links = next
          summary.push(`${oa.name} (${bestPair.a.label}) ↔ ${ob.name} (${bestPair.b.label})`)
        }
      }
    }
  }

  // Bind payloads resting on rear_swingarm deck ("Площадка (верх)") via surface-contact check
  for (const sw of visible) {
    if (sw.type !== 'rear_swingarm') continue
    const swCenter = vec(sw.pos)
    const invQ = objectQuaternion(sw.rot).invert()
    const a0x = (sw.params.bushingDiameter ?? 44) * 0.5 * 0.9
    const swLen = sw.params.length ?? 480
    const halfMaxW = Math.max(sw.params.pivotSpan ?? 420, sw.params.rearWidth ?? 460) * 0.5
    const dropZ = sw.params.dropZ ?? 0
    const tubeSize = sw.params.tubeSize ?? 30

    for (const obj of visible) {
      if (!DECK_PAYLOAD_TYPES.has(obj.type)) continue
      if (scopeIds && !scopeIds.has(sw.id) && !scopeIds.has(obj.id)) continue
      const alreadyLinked = links.some(
        (l) =>
          (l.a.kind === 'object' && l.b.kind === 'object') &&
          ((l.a.id === sw.id && l.b.id === obj.id) || (l.b.id === sw.id && l.a.id === obj.id)),
      )
      if (alreadyLinked) continue
      const sps = spsMap.get(obj.id)!
      const botSp = DECK_BOTTOM_LABELS.map((lbl) => sps.find((s) => s.label === lbl)).find(Boolean)
      if (!botSp) continue
      const local = botSp.point.clone().sub(swCenter).applyQuaternion(invQ)
      if (local.x < a0x - 15 || local.x > swLen - 20) continue
      if (Math.abs(local.y) > halfMaxW + 35) continue
      const t = Math.max(0, Math.min(1, (local.x - a0x) / Math.max(1, swLen - a0x)))
      const deckZ = dropZ * t + tubeSize * 0.5
      if (Math.abs(local.z - deckZ) > 25) continue

      const next = addObjectLink(
        links,
        { kind: 'object', id: sw.id, node: 'Площадка (верх)' },
        snapEndpoint(obj.id, botSp),
      )
      if (next.length > links.length) {
        links = next
        summary.push(`${sw.name} (Площадка (верх)) ↔ ${obj.name} (${botSp.label})`)
      }
    }
  }

  // Match a straight tie rod only when both ends identify the same steering side.
  for (const part of parts) {
    if (part.hidden || part.closed || part.pts.length < 2) continue
    const hose = part.route === 'brake_hose'
    if (!hose && (part.route || !part.round || part.pts.length !== 2)) continue
    const ends = [0, part.pts.length - 1].map((index) => {
      let best: { obj: SceneObject; snap: ObjectSnapPoint; distance: number; index: number } | undefined
      for (const obj of visible) {
        for (const snap of spsMap.get(obj.id)!) {
          if (snapNodeRole(obj.type, snap.label) !== (hose ? 'hydraulic' : 'steering')) continue
          const distance = snap.point.distanceTo(vec(part.pts[index]))
          if (distance <= tol && (!best || distance < best.distance)) best = { obj, snap, distance, index }
        }
      }
      return best
    })
    if (!hose && (!ends.some((e) => e?.snap.label === 'Сошка') || !ends.some((e) => e?.obj.type === 'steering'))) continue
    for (const end of ends) {
      if (!end || (scopeIds && !scopeIds.has(part.id) && !scopeIds.has(end.obj.id))) continue
      if (links.some(({ a, b }) => [a,b].some((n) => n.id === part.id && n.node === end.index))) continue
      links = addObjectLink(links, { kind: 'part', id: part.id, node: end.index },
        snapEndpoint(end.obj.id, end.snap))
      summary.push(part.name + ' ↔ ' + end.obj.name + ' (' + end.snap.label + ')')
    }
  }

  // Also bind frame-mounted suspension assemblies (rear_swingarm / a_arm / bracket) to nearby frame Part midpoints or anchors.
  const frameMountTypes = new Set<SceneObjectType>(['rear_swingarm', 'a_arm', 'bracket', 'pivot_bushing', 'kart_pedal'])
  const frameTol = Math.min(tol, 45)
  for (const o of visible) {
    if (!frameMountTypes.has(o.type)) continue
    if (scopeIds && !scopeIds.has(o.id)) continue
    const hasPartLink = links.some(
      (l) => (l.a.id === o.id && l.b.kind === 'part') || (l.b.id === o.id && l.a.kind === 'part'),
    )
    if (hasPartLink) continue

    const sps = spsMap.get(o.id)!
    let bestFrame: {
      objLabel: string
      partId: string
      partNode: 'mid' | number
      partName: string
      dist: number
    } | null = null

    for (const sp of sps) {
      if (snapNodeRole(o.type, sp.label) !== 'frame_mount') continue
      for (const pt of visibleParts) {
        const mid = partMidpoint(pt)
        if (mid) {
          const d = sp.point.distanceTo(mid)
          if (d <= frameTol && (!bestFrame || d < bestFrame.dist)) {
            bestFrame = { objLabel: sp.label, partId: pt.id, partNode: 'mid', partName: pt.name, dist: d }
          }
        }
        for (const idx of anchorIndices(pt)) {
          const d = sp.point.distanceTo(vec(pt.pts[idx]))
          if (d <= frameTol && (!bestFrame || d < bestFrame.dist)) {
            bestFrame = { objLabel: sp.label, partId: pt.id, partNode: idx, partName: pt.name, dist: d }
          }
        }
      }
    }

    if (bestFrame) {
      const next = addObjectLink(
        links,
        { kind: 'object', id: o.id, node: bestFrame.objLabel },
        { kind: 'part', id: bestFrame.partId, node: bestFrame.partNode },
      )
      if (next.length > links.length) {
        links = next
        summary.push(`${o.name} (${bestFrame.objLabel}) ↔ ${bestFrame.partName}`)
      }
    }
  }

  return { links, added: links.length - beforeCount, summary }
}

export function snapAndLinkObjects(
  movingObj: SceneObject,
  targetKind: 'object' | 'part',
  targetId: string,
  objects: SceneObject[],
  parts: Part[],
  existingLinks: ObjectLink[] | undefined,
  onlyFromNode?: string,
): {
  delta: T.Vector3
  links: ObjectLink[]
  from: ObjectLinkNode
  to: ObjectLinkNode
  fromLabel: string
  toLabel: string
  targetName: string
} | null {
  const fromSps = objectSnapPoints(movingObj, parts).filter((sp) => !onlyFromNode || sp.label === onlyFromNode)
  let best: {
    pri: number
    dist: number
    from: ObjectSnapPoint
    toNode: ObjectLinkNode
    toLabel: string
    targetName: string
    delta: T.Vector3
  } | null = null

  if (targetKind === 'object') {
    const targetObj = objects.find((o) => o.id === targetId)
    if (!targetObj || targetObj.id === movingObj.id) return null
    for (const fsp of fromSps) {
      for (const tsp of objectSnapPoints(targetObj, parts)) {
        const pri = pairCompatibility(
          { kind: 'object', type: movingObj.type, label: fsp.label },
          { kind: 'object', type: targetObj.type, label: tsp.label },
        )
        const dist = fsp.point.distanceTo(tsp.point)
        if (pri && (!best || pri > best.pri || (pri === best.pri && dist < best.dist))) {
          best = {
            pri,
            dist,
            from: fsp,
            toNode: snapEndpoint(targetObj.id, tsp),
            toLabel: tsp.label,
            targetName: targetObj.name,
            delta: tsp.point.clone().sub(fsp.point),
          }
        }
      }
    }
  } else {
    const targetPart = parts.find((p) => p.id === targetId)
    if (!targetPart) return null
    for (const fsp of fromSps) {
      const mid = partMidpoint(targetPart)
      if (mid) {
        const pri = pairCompatibility(
          { kind: 'object', type: movingObj.type, label: fsp.label },
          { kind: 'part' },
        )
        const dist = fsp.point.distanceTo(mid)
        if (pri && (!best || pri > best.pri || (pri === best.pri && dist < best.dist))) {
          best = {
            pri,
            dist,
            from: fsp,
            toNode: { kind: 'part', id: targetPart.id, node: 'mid' },
            toLabel: 'Середина',
            targetName: targetPart.name,
            delta: mid.clone().sub(fsp.point),
          }
        }
      }
      for (const idx of anchorIndices(targetPart)) {
        const pt = vec(targetPart.pts[idx])
        const pri = pairCompatibility(
          { kind: 'object', type: movingObj.type, label: fsp.label },
          { kind: 'part' },
        )
        const dist = fsp.point.distanceTo(pt)
        if (pri && (!best || pri > best.pri || (pri === best.pri && dist < best.dist))) {
          best = {
            pri,
            dist,
            from: fsp,
            toNode: { kind: 'part', id: targetPart.id, node: idx },
            toLabel: `Узел ${idx + 1}`,
            targetName: targetPart.name,
            delta: pt.clone().sub(fsp.point),
          }
        }
      }
    }
  }

  if (!best) return null
  const from = snapEndpoint(movingObj.id, best.from)
  const baseLinks = onlyFromNode ? existingLinks?.filter((link) =>
    [link.a, link.b].every((end) => end.id !== movingObj.id ||
      endpointKey(stabilizeObjectLinkNode(end, movingObj)) !== endpointKey(from))) : existingLinks
  const links = addObjectLink(
    baseLinks,
    from,
    best.toNode,
  )
  return {
    delta: best.delta,
    links,
    from,
    to: best.toNode,
    fromLabel: best.from.label,
    toLabel: best.toLabel,
    targetName: best.targetName,
  }
}
