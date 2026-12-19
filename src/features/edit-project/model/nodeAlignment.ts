import {
  anchorIndices,
  mirrorGeometry,
  syncAll,
  syncObjectLinks,
  transform,
  vec,
  type Coord,
  type Part,
  type PinRef,
  type Project,
  type SceneObject,
} from '@/entities/project'
import { normal, type Plane } from '@/shared/lib/viewport'
import { applyProjectRevision } from './applyProjectRevision'

export function nodeAlignmentAnchors(part: Part): number[] {
  if (part.hidden || part.route) return []
  return anchorIndices(part).filter(
    (index) =>
      !part.corners?.some(
        (corner) => corner.mode !== 'cut' && index >= corner.start && index < corner.start + corner.count,
      ),
  )
}

const samePoint = (a: Coord, b: Coord) => a.every((value, i) => value === b[i])
const nearPoint = (a: Coord, b: Coord) => a.every((value, i) => Math.abs(value - b[i]) <= 1e-6)

export function alignPartNode(
  project: Project,
  objects: SceneObject[],
  reference: PinRef,
  target: PinRef,
  plane: Plane,
): Partial<Project> | null {
  const partById = new Map(project.parts.map((part) => [part.id, part]))
  const sourcePart = partById.get(reference.part)
  const targetPart = partById.get(target.part)
  if (
    !sourcePart ||
    !targetPart ||
    !nodeAlignmentAnchors(sourcePart).includes(reference.index) ||
    !nodeAlignmentAnchors(targetPart).includes(target.index)
  ) {
    throw Error('Выберите опорный и целевой узлы трубы или контура')
  }
  if (reference.part === target.part && reference.index === target.index) {
    throw Error('Щёлкните по другому узлу: опорный узел остаётся на месте')
  }
  const sourcePoint = sourcePart.pts[reference.index]
  const targetPoint = targetPart.pts[target.index]
  const axis = normal(plane)
  if (sourcePoint[axis] === targetPoint[axis]) return null

  const expected: Coord = [...targetPoint]
  expected[axis] = sourcePoint[axis]
  const edited = new Set([target.part])
  const mapped = transform(
    project.parts,
    edited,
    vec(expected).sub(vec(targetPoint)),
    undefined,
    0,
    target.index,
  ).map((part) =>
    part.id !== target.part
      ? part
      : {
          ...part,
          // Preserve the copied coordinate exactly, regardless of subtraction/addition rounding.
          pts: part.pts.map((point, index) => (index === target.index ? expected : point)),
        },
  )
  const parts = syncAll(mapped, project.parts, project.pins, edited)
  const nextObjects = syncObjectLinks(objects, objects, parts, project.parts, project.links, new Set(), edited)
  const change = { parts, ...(nextObjects !== objects ? { objects: nextObjects } : {}) }
  // Validate through the transaction's normalizer, including object-driven tube endpoints.
  const next = applyProjectRevision(project, change)
  const nextById = new Map(next.parts.map((part) => [part.id, part]))
  const nextPoint = (node: PinRef) => nextById.get(node.part)?.pts[node.index]
  if (!samePoint(nextPoint(reference)!, sourcePoint)) {
    throw Error('Связь или симметрия сдвигает опорный узел. Выберите другой узел.')
  }
  if (!samePoint(nextPoint(target)!, expected)) {
    throw Error('Существующая привязка не позволяет выровнять этот узел')
  }

  for (const pin of project.pins ?? []) {
    const moved = pin.nodes.some((node) => {
      const current = nextPoint(node)
      const before = partById.get(node.part)?.pts[node.index]
      return current && before && !samePoint(current, before)
    })
    if (!moved) continue
    const base = nextPoint(pin.nodes[0])
    if (!base || pin.nodes.some((node) => !nextPoint(node) || !nearPoint(nextPoint(node)!, base))) {
      throw Error('Выравнивание нарушает привязку узлов')
    }
  }
  for (const part of project.parts) {
    if (!part.mirror) continue
    const updated = nextById.get(part.id)!
    const peer = nextById.get(part.mirror.peer)
    if (!peer || (updated === part && peer === partById.get(peer.id))) continue
    if (
      !updated.mirror ||
      updated.mirror.peer !== part.mirror.peer ||
      updated.mirror.axis !== part.mirror.axis ||
      !samePoint(updated.mirror.origin, part.mirror.origin) ||
      mirrorGeometry(updated, part.mirror.axis, part.mirror.origin).pts.some(
        (point, i) => !peer.pts[i] || !nearPoint(point, peer.pts[i]),
      )
    ) {
      throw Error('Выравнивание нарушает симметрию детали')
    }
  }
  return change
}
