import { mirrorGeometry, uid, type Part, type Project, type PinGroup } from '@/entities/project'
import {
  closePath,
  openPathAt,
  splitPathAt,
  insertKnot,
  shiftCornersOnInsert,
} from '@/entities/project/geometry'

export function insertPathNode(single: Part, active: number, pins: PinGroup[] | undefined) {
  const i = single.closed ? active : Math.min(active, single.pts.length - 2)
  const nextPins = (pins ?? []).map((g) => ({
    ...g,
    nodes: g.nodes.map((n) => (n.part === single.id && n.index > i ? { ...n, index: n.index + 1 } : n)),
  }))

  return {
    changes: { ...insertKnot(single, i), corners: shiftCornersOnInsert(single.corners, i) },
    pins: nextPins,
    index: i + 1,
  }
}

export function openPathNode(single: Part, active: number, pins: PinGroup[] | undefined) {
  const nLen = single.pts.length
  const nextPins = (pins ?? []).map((g) => ({
    ...g,
    nodes: g.nodes.flatMap((n) => {
      if (n.part !== single.id) return [n]
      if (n.index === active)
        return [
          { part: single.id, index: 0 },
          { part: single.id, index: nLen },
        ]
      return [{ part: single.id, index: (n.index - active + nLen) % nLen }]
    }),
  }))

  return { changes: { ...openPathAt(single, active), corners: undefined }, pins: nextPins }
}

export function splitPathNode(single: Part, active: number, p: Pick<Project, 'parts' | 'pins'>) {
  const [left, right] = splitPathAt(single, active)
  const secondId = uid()
  const firstPart: Part = { ...single, ...left, corners: undefined, mirror: undefined }
  const secondPart: Part = {
    ...single,
    ...right,
    corners: undefined,
    id: secondId,
    name: single.name + ' · 2',
    mirror: undefined,
  }
  const peer = single.mirror ? p.parts.find((x) => x.id === single.mirror!.peer) : undefined
  let nextParts: Part[]
  if (peer && single.mirror) {
    const { axis, origin } = single.mirror
    const peerSecondId = uid()
    const peerFirst: Part = {
      ...peer,
      ...mirrorGeometry(firstPart, axis, origin),
      mirror: { peer: firstPart.id, axis, origin },
    }
    const peerSecond: Part = {
      ...peer,
      ...mirrorGeometry(secondPart, axis, origin),
      id: peerSecondId,
      name: peer.name + ' · 2',
      mirror: { peer: secondPart.id, axis, origin },
    }
    firstPart.mirror = { peer: peerFirst.id, axis, origin }
    secondPart.mirror = { peer: peerSecond.id, axis, origin }
    nextParts = p.parts.flatMap((x) =>
      x.id === single.id ? [firstPart, secondPart] : x.id === peer.id ? [peerFirst, peerSecond] : [x],
    )
  } else {
    nextParts = p.parts.flatMap((x) => (x.id === single.id ? [firstPart, secondPart] : [x]))
  }
  const nextPins = (p.pins ?? []).map((g) => ({
    ...g,
    nodes: g.nodes.flatMap((n) => {
      if (n.part !== single.id) return [n]
      if (n.index === active)
        return [
          { part: single.id, index: active },
          { part: secondId, index: 0 },
        ]
      if (n.index > active) return [{ part: secondId, index: n.index - active }]
      return [n]
    }),
  }))

  return { changes: { parts: nextParts, pins: nextPins }, secondId }
}

export function closePathNodes(single: Part, pins: PinGroup[] | undefined) {
  const closedPath = closePath(single)
  const lastIdx = single.pts.length - 1
  const nextPins =
    closedPath.pts.length < single.pts.length
      ? (pins ?? []).map((g) => ({
          ...g,
          nodes: g.nodes.map((n) => (n.part === single.id && n.index === lastIdx ? { ...n, index: 0 } : n)),
        }))
      : undefined
  const validCorners = single.corners?.filter((c) => c.start + c.count <= closedPath.pts.length)

  return {
    changes: { ...closedPath, corners: validCorners?.length ? validCorners : undefined },
    pins: nextPins,
  }
}
