import { anchorIndices, type Coord, type Part, type PinGroup } from '@/entities/project'
import { axes, normal, type Plane } from '@/shared/lib/viewport'

const toleranceMm = 1

export type FrameNodeCandidate = {
  id: string
  partName: string
  index: number
  position: Coord
  distanceMm: number
  normalDeltaMm: number
}

function usableAnchors(part: Part) {
  return anchorIndices(part).filter(
    (index) =>
      !part.corners?.some(
        (corner) => corner.mode !== 'cut' && index >= corner.start && index < corner.start + corner.count,
      ),
  )
}

export function inspectFrameNode(
  parts: ReadonlyArray<Part>,
  pins: ReadonlyArray<PinGroup>,
  part: Part,
  index: number,
  plane: Plane,
) {
  const reference = part.pts[index]
  if (!reference || part.hidden || part.route || !usableAnchors(part).includes(index)) return null

  const normalAxis = normal(plane)
  const projectedAxes = [0, 1, 2].filter((axis) => axis !== normalAxis)
  const pin = pins.find((group) => group.nodes.some((node) => node.part === part.id && node.index === index))
  const boundNodes = new Set(pin?.nodes.map((node) => `${node.part}:${node.index}`))
  const near: FrameNodeCandidate[] = []
  const projected: FrameNodeCandidate[] = []
  for (const candidate of parts) {
    if (candidate.hidden || candidate.route) continue
    for (const i of usableAnchors(candidate)) {
      if (candidate.id === part.id && i === index) continue
      const position = candidate.pts[i]
      const delta = position.map((value, axis) => value - reference[axis])
      const normalDeltaMm = delta[normalAxis]
      const inProjection = Math.hypot(...projectedAxes.map((axis) => delta[axis])) <= toleranceMm
      if (!inProjection) continue
      const distanceMm = Math.hypot(...delta)
      const id = `${candidate.id}:${i}`
      const match = { id, partName: candidate.name, index: i, position, distanceMm, normalDeltaMm }
      if (
        distanceMm <= toleranceMm &&
        candidate.id !== part.id &&
        candidate.id !== part.mirror?.peer &&
        !boundNodes.has(id)
      )
        near.push(match)
      else if (Math.abs(normalDeltaMm) > toleranceMm) projected.push(match)
    }
  }
  return {
    reference,
    axis: axes[normalAxis],
    near: near.sort((a, b) => a.distanceMm - b.distanceMm),
    projected: projected.sort((a, b) => Math.abs(a.normalDeltaMm) - Math.abs(b.normalDeltaMm)),
  }
}
