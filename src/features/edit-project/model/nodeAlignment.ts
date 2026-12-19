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
  return alignPartNodes(project, objects, reference, [target], plane)
}

export function alignPartNodes(
  project: Project,
  objects: SceneObject[],
  reference: PinRef,
  targets: readonly PinRef[],
  plane: Plane,
): Partial<Project> | null {
  const partById = new Map(project.parts.map((part) => [part.id, part]))
  function requirePoint(node: PinRef) {
    const part = partById.get(node.part)
    if (!part || !nodeAlignmentAnchors(part).includes(node.index)) {
      throw Error('Выберите опорный и целевые узлы трубы или контура')
    }
    return part.pts[node.index]
  }
  const sourcePoint = requirePoint(reference)
  const axis = normal(plane)
  const seen = new Set<string>()
  const edits = targets.map((target) => {
    const key = JSON.stringify([target.part, target.index])
    if (reference.part === target.part && reference.index === target.index) {
      throw Error('Выберите другой узел: опорный узел остаётся на месте')
    }
    if (seen.has(key)) throw Error('Узел выбран дважды')
    seen.add(key)
    const point = requirePoint(target)
    const expected: Coord = [...point]
    expected[axis] = sourcePoint[axis]
    return { target, point, expected }
  })

  let mapped = project.parts
  const edited = new Set<string>()
  for (const { target, point, expected } of edits) {
    if (samePoint(point, expected)) continue
    const id = new Set([target.part])
    edited.add(target.part)
    mapped = transform(mapped, id, vec(expected).sub(vec(point)), undefined, 0, target.index)
      .map((part) => part.id !== target.part ? part : {
        ...part,
        pts: part.pts.map((point, index) => index === target.index ? expected : point),
      })
  }
  if (!edited.size) return null
  const parts = syncAll(mapped, project.parts, project.pins, edited)
  const nextObjects = syncObjectLinks(objects, objects, parts, project.parts, project.links, new Set(), edited)
  const change = { parts, ...(nextObjects !== objects ? { objects: nextObjects } : {}) }
  // Validate through the transaction's normalizer, including object-driven tube endpoints.
  const next = applyProjectRevision(project, change)
  const nextById = new Map(next.parts.map((part) => [part.id, part]))
  const nextPoint = (node: PinRef) => nextById.get(node.part)?.pts[node.index]
  const kept = nextPoint(reference)
  if (!kept || !samePoint(kept, sourcePoint)) {
    throw Error('Связь или симметрия сдвигает опорный узел. Выберите другой узел.')
  }
  for (const { target, expected } of edits) {
    const aligned = nextPoint(target)
    if (!aligned || !samePoint(aligned, expected)) {
      throw Error('Существующая привязка не позволяет выровнять выбранные узлы')
    }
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
