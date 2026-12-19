import { Quaternion, Vector3 } from 'three'
import { segments, sideAxes, vec, xyz, type Coord, type JointRule, type Part, type PinRef, type Project } from '../model/model'
import { endDirection, planJoints, type Ends } from './joints'
import { joinParts, near } from './pen'

type MirrorSeam = { point: Coord; refs: readonly [PinRef, PinRef] }
export type ContinuousMirror = {
  physical: Part
  sources: readonly [Part, Part]
  seams: readonly MirrorSeam[]
}
export type ContinuousMirrorProjection = {
  parts: Part[]
  joints: JointRule[]
  bySourceId: ReadonlyMap<string, ContinuousMirror>
  byPhysicalId: ReadonlyMap<string, ContinuousMirror>
}

const positionTolerance = 1e-6
const angleTolerance = 1e-10
const noJoints: JointRule[] = []

function mirrorSeams(a: Part, b: Part): MirrorSeam[] | undefined {
  const m = a.mirror
  const p = b.mirror
  if (!m || !p || m.peer !== b.id || p.peer !== a.id || m.axis !== p.axis || !near(m.origin, p.origin) ||
    a.closed || b.closed || a.route || b.route || Boolean(a.hidden) !== Boolean(b.hidden) ||
    a.color !== b.color || a.group !== b.group || a.round !== b.round || a.w !== b.w ||
    (!a.round && a.h !== b.h) || a.t !== b.t || a.pts.length !== b.pts.length ||
    a.corners?.length || b.corners?.length || [a, b].some(part => part.knots?.some(k => k.in || k.out || k.cut))
  ) return

  const origin = m.origin[m.axis]
  let side = 0
  const result: MirrorSeam[] = []
  for (let i = 0; i < a.pts.length; i++) {
    const point = a.pts[i]
    const other = b.pts[i]
    const reflected: Coord = [...point]
    reflected[m.axis] = 2 * origin - point[m.axis]
    if (!near(reflected, other)) return
    const distance = point[m.axis] - origin
    if (Math.abs(distance) < positionTolerance) {
      if ((i !== 0 && i !== a.pts.length - 1) || !near(point, other)) return
      result.push({ point, refs: [{ part: a.id, index: i }, { part: b.id, index: i }] })
    } else {
      const currentSide = Math.sign(distance)
      if (side && side !== currentSide) return
      side = currentSide
    }
  }
  if (!side || !result.length) return

  const aSpans = segments(a)
  const bSpans = segments(b)
  if ([...aSpans, ...bSpans].some(s => s.length !== 2)) return
  for (const { point, refs: [r] } of result) {
    const end = r.index === 0 ? 0 : 1
    const adj = end === 0 ? 1 : a.pts.length - 2
    if (point.some((value, axis) => axis !== m.axis && Math.abs(value - a.pts[adj][axis]) > positionTolerance) ||
      endDirection(aSpans, end).dot(endDirection(bSpans, end)) > -1 + angleTolerance) return
  }
  return result
}

function planPermitsSeam(part: Part, seams: readonly MirrorSeam[], ends?: Ends): boolean {
  const spans = segments(part)
  return seams.every(({ refs }) => {
    const end = refs[0].index === 0 ? 0 : 1
    const trim = ends?.[end]
    return !trim?.cap && !trim?.cutters?.length && Math.abs(trim?.gap ?? 0) <= positionTolerance &&
      (!trim?.plane || Math.abs(vec(trim.plane).dot(endDirection(spans, end))) >= 1 - angleTolerance)
  })
}

function planar(part: Part): boolean {
  const origin = vec(part.pts[0])
  const ray = vec(part.pts[1]).sub(origin).normalize()
  const normal = new Vector3()
  for (const point of part.pts.slice(2)) {
    normal.copy(vec(point).sub(origin)).cross(ray)
    if (normal.length() > positionTolerance) break
  }
  if (normal.length() <= positionTolerance) return true
  normal.normalize()
  return part.pts.every(point => Math.abs(normal.dot(vec(point).sub(origin))) <= positionTolerance)
}

function profilesAlong(part: Part) {
  const spans = segments(part)
  const axis = (i: number) => vec(spans[i][1]).sub(vec(spans[i][0])).normalize()
  let prev = axis(0)
  const frame = sideAxes(part, prev)
  const rotation = new Quaternion()
  return spans.map(([from, to], i) => {
    const current = axis(i)
    rotation.setFromUnitVectors(prev, current)
    frame.u.applyQuaternion(rotation)
    frame.v.applyQuaternion(rotation)
    prev = current
    return { from, to, u: frame.u.clone(), v: frame.v.clone() }
  })
}

function materialize(a: Part, b: Part, seams: readonly MirrorSeam[]): Part | undefined {
  let joined: ReturnType<typeof joinParts>
  try {
    joined = joinParts([{ ...a, hidden: false }, { ...b, hidden: false }])
  } catch {
    return
  }
  // An orthogonal planar run preserves the transported profile at both source paths.
  // Never "fix" a shape that only looks aligned from the current camera.
  const part: Part = { ...a, ...joined, mirror: undefined }
  if (!planar(part)) return
  // Remove only matching seam vertices, not user-authored collinear nodes elsewhere.
  const retained = part.pts.flatMap((point, index) => seams.some(seam => near(seam.point, point)) ? [] : [index])
  if (retained.length < (part.closed ? 3 : 2)) return
  // If the closed contour started on a removed seam, start the physical
  // contour one anchor earlier so its first blank still crosses that seam.
  if (part.closed && retained[0] !== 0) retained.unshift(retained.pop()!)
  if (!a.round) {
    const sourceFrames = [...profilesAlong(a), ...profilesAlong(b)]
    const findSource = (from: Coord, to: Coord) => sourceFrames.find(s =>
      (near(s.from, from) && near(s.to, to)) || (near(s.to, from) && near(s.from, to)),
    )
    const start = segments(part)[0]
    const first = findSource(start[0], start[1])
    if (!first) return
    part.up = xyz(first.v)
    const joinedFrames = profilesAlong(part)
    for (const span of joinedFrames) {
      const original = findSource(span.from, span.to)
      if (!original) return
      const identical = Math.abs(span.v.dot(original.v)) >= 1 - angleTolerance
      const squareRotated = a.w === a.h && Math.abs(span.v.dot(original.u)) >= 1 - angleTolerance
      if (!identical && !squareRotated) return
    }
    // A closed path can have started at a seam that is now gone. Use the
    // old frame at the new start, not the roll relative to the removed span.
    part.up = xyz(joinedFrames[retained[0]].v)
  }
  part.pts = retained.map(index => part.pts[index])
  part.knots = retained.map(index => part.knots![index])
  return part
}

/**
 * Physical/visual projection only. The project still has the two IDs and live
 * mirror relation, which the editor must use for movement, pins, and selection.
 * Representative names and IDs follow stable source order, not selected side.
 */
export function projectContinuousMirrors(project: Pick<Project, 'parts' | 'joints' | 'objects'>): ContinuousMirrorProjection {
  const { parts, joints = noJoints } = project
  const bySourceId = new Map<string, ContinuousMirror>()
  const byPhysicalId = new Map<string, ContinuousMirror>()
  const byId = new Map(parts.map(part => [part.id, part]))
  const scoped = new Set(joints.flatMap(rule => rule.ids ?? []))
  let ends: ReturnType<typeof planJoints>['ends'] | undefined

  for (const a of parts) {
    if (!a.mirror || bySourceId.has(a.id) || scoped.has(a.id)) continue
    const b = byId.get(a.mirror.peer)
    if (!b || b.id === a.id || scoped.has(b.id) || bySourceId.has(b.id)) continue
    const seams = mirrorSeams(a, b)
    if (!seams || project.objects?.some(object => {
      const ids = object.sourcePartIds
      return ids && ids.includes(a.id) !== ids.includes(b.id)
    })) continue
    if (joints.length) {
      ends ??= planJoints(parts, joints).ends
      if (!planPermitsSeam(a, seams, ends.get(a.id)) || !planPermitsSeam(b, seams, ends.get(b.id))) continue
    }
    const physical = materialize(a, b, seams)
    if (!physical) continue
    const projection: ContinuousMirror = { physical, sources: [a, b], seams }
    bySourceId.set(a.id, projection)
    bySourceId.set(b.id, projection)
    byPhysicalId.set(a.id, projection)
  }
  return {
    parts: bySourceId.size
      ? parts.flatMap(part => {
        const continuous = bySourceId.get(part.id)
        return !continuous ? [part] : part.id === continuous.physical.id ? [continuous.physical] : []
      })
      : parts,
    joints,
    bySourceId,
    byPhysicalId,
  }
}
