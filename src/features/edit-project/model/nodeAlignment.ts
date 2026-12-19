import {
  anchorIndices,
  mirrorGeometry,
  syncAll,
  syncObjectLinks,
  transform,
  vec,
  xyz,
  type Coord,
  type Part,
  type PinRef,
  type Project,
  type SceneObject,
} from '@/entities/project'
import { normal, type Plane } from '@/shared/lib/viewport'
import { applyProjectRevision } from './applyProjectRevision'
import { straightenInView } from './straightenInView'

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

  return applyNodeAlignment(project, objects, [{ node: reference, point: sourcePoint }], edits)
}

export function straightenBetweenSegments(
  project: Project,
  objects: SceneObject[],
  partId: string,
  first: number,
  second: number,
  plane?: Plane,
): Partial<Project> | null {
  const part = project.parts.find(({ id }) => id === partId)
  if (!part?.knots || part.hidden || part.route) throw Error('Выберите контур')
  const segmentCount = part.closed ? part.pts.length : part.pts.length - 1
  const lo = Math.min(first, second)
  const hi = Math.max(first, second)
  if (!Number.isInteger(lo) || !Number.isInteger(hi) || lo < 0 || hi >= segmentCount || hi - lo < 3) {
    throw Error('Между выбранными участками должен быть хотя бы один промежуточный узел')
  }

  return straightenBetweenNodes(project, objects, partId, lo + 1, hi, plane)
}

export function straightenBetweenNodes(
  project: Project,
  objects: SceneObject[],
  partId: string,
  first: number,
  second: number,
  plane?: Plane,
): Partial<Project> | null {
  const part = project.parts.find(({ id }) => id === partId)
  if (!part?.knots || part.hidden || part.route) throw Error('Выберите два узла одного контура')
  const start = Math.min(first, second)
  const end = Math.max(first, second)
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end >= part.pts.length || end - start < 2) {
    throw Error('Выберите два узла, между которыми есть хотя бы один промежуточный узел')
  }
  const anchors = new Set(nodeAlignmentAnchors(part))
  const span = part.pts.slice(start, end + 1)
  if (span.some((_, i) => !anchors.has(start + i))) {
    throw Error('Сначала уберите скругление внутри выбранного промежутка')
  }
  const fixed = part.pts.flatMap((point, index) =>
    index <= start || index >= end ? [{ node: { part: partId, index }, point }] : [],
  )
  if (plane) {
    const { projected, knots } = straightenInView(part, start, end, plane)
    const edits = span.slice(1, -1).map((point, i) => ({
      target: { part: partId, index: start + 1 + i },
      point, expected: projected[i + 1],
    }))
    const changed = knots.some((knot, i) => knot !== part.knots![i])
    return applyNodeAlignment(project, objects, fixed, edits, changed ? { id: partId, knots } : undefined)
  }
  const a = vec(span[0])
  const dir = vec(span[span.length - 1]).sub(a)
  if (dir.lengthSq() < 1e-8) throw Error('Внутренние концы выбранных участков совпадают')

  const fractions = span.map((point) => vec(point).sub(a).dot(dir) / dir.lengthSq())
  fractions[0] = 0
  fractions[fractions.length - 1] = 1
  // Use nearest projection if it preserves node order. For backtracking spans
  // use the original distances along the knots to avoid coincident or swapped nodes.
  if (fractions.some((value, i) => i > 0 && value <= fractions[i - 1] + 1e-8)) {
    const cumulative = [0]
    for (let i = 1; i < span.length; i++) {
      cumulative.push(cumulative[i - 1] + vec(span[i]).distanceTo(vec(span[i - 1])))
    }
    const total = cumulative[cumulative.length - 1]
    cumulative.forEach((value, i) => { fractions[i] = value / total })
  }

  const edits = span.slice(1, -1).map((point, i) => {
    const projected = xyz(a.clone().addScaledVector(dir, fractions[i + 1]))
    return {
      target: { part: partId, index: start + 1 + i },
      point,
      expected: nearPoint(point, projected) ? point : projected,
    }
  })
  const knots = part.knots.map((knot, i) =>
    (i > start && i <= end && knot.in) || (i >= start && i < end && knot.out)
      ? { ...knot, ...(i > start ? { in: undefined } : {}), ...(i < end ? { out: undefined } : {}) }
      : knot,
  )
  const hasHandles = knots.some((knot, i) => knot !== part.knots![i])
  return applyNodeAlignment(project, objects, fixed, edits, hasHandles ? { id: partId, knots } : undefined)
}

function applyNodeAlignment(
  project: Project,
  objects: SceneObject[],
  fixed: readonly { node: PinRef; point: Coord }[],
  edits: readonly { target: PinRef; point: Coord; expected: Coord }[],
  knotEdit?: { id: string; knots: NonNullable<Part['knots']> },
): Partial<Project> | null {
  const partById = new Map(project.parts.map((part) => [part.id, part]))
  let mapped = knotEdit
    ? project.parts.map((part) => part.id === knotEdit.id ? { ...part, knots: knotEdit.knots } : part)
    : project.parts
  const edited = new Set<string>(knotEdit ? [knotEdit.id] : [])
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
  for (const { node, point } of fixed) {
    const kept = nextPoint(node)
    if (!kept || !samePoint(kept, point)) {
      throw Error('Связь или симметрия сдвигает опорные узлы. Выберите другой промежуток.')
    }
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
