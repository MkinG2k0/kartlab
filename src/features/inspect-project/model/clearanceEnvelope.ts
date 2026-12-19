import { Line3, Vector3 } from 'three'
import { segments, vec, type Part } from '@/entities/project'

export type EnvelopeSegment = { a: Vector3; b: Vector3; radius: number }
export type TyreEnvelope = { inner: number; outer: number; halfWidth: number }

// Conservative section: the rectangle in radial/axial space sweeps out an
// annular cylinder around wheel-local Y. The nominal bore stays OPEN.
export function tyreSdf(p: Vector3, tyre: TyreEnvelope) {
  const radial = Math.hypot(p.x, p.z)
  const r = Math.max(tyre.inner - radial, radial - tyre.outer)
  const y = Math.abs(p.y) - tyre.halfWidth
  return Math.hypot(Math.max(0, r), Math.max(0, y)) + Math.min(0, Math.max(r, y))
}

export function profileRadius(part: Part) {
  return (part.round ? part.w : Math.hypot(part.w, part.h)) / 2
}

export function tubeEnvelope(part: Part): EnvelopeSegment[] {
  const radius = profileRadius(part)
  if (!(radius > 0) || !Number.isFinite(radius) || part.pts.length < 2) return []
  const result: EnvelopeSegment[] = []
  function add(points: Vector3[], depth: number) {
    const a = points[0]
    const b = points.at(-1)!
    const line = new Line3(a, b)
    const error = points.slice(1, -1).reduce((max, p) =>
      Math.max(max, line.closestPointToPoint(p, true, new Vector3()).distanceTo(p)), 0)
    // The full Bezier is inside the convex hull of its control points.
    if (points.length !== 4 || error <= 1 || depth >= 8) {
      if (a.distanceToSquared(b) > 1e-10 || error > 0) result.push({ a, b, radius: radius + error })
      return
    }
    const [ab, bc, cd] = points.slice(1).map((p, i) => p.clone().lerp(points[i], 0.5))
    const [abc, bcd] = [ab.clone().lerp(bc, 0.5), bc.clone().lerp(cd, 0.5)]
    const mid = abc.clone().lerp(bcd, 0.5)
    add([a, ab, abc, mid], depth + 1)
    add([mid, bcd, cd, b], depth + 1)
  }
  for (const span of segments(part)) {
    if (span.length !== 2 && span.length !== 4) continue
    const points = span.map(vec)
    if (points.every((p) => p.toArray().every(Number.isFinite))) add(points, 0)
  }
  return result
}

export function segmentGap(a: Vector3, b: Vector3, radius: number, tyre: TyreEnvelope) {
  const length = a.distanceTo(b)
  if (length === 0) return { gap: tyreSdf(a, tyre) - radius, point: a.clone() }
  const intervals = Math.max(1, Math.min(256, Math.ceil(length / 4)))
  const point = new Vector3()
  let gap = Infinity
  let nearest = 0
  for (let i = 0; i <= intervals; i++) {
    point.lerpVectors(a, b, i / intervals)
    const distance = tyreSdf(point, tyre) - radius
    if (distance < gap) {
      gap = distance
      nearest = i / intervals
    }
  }
  // SDF is 1-Lipschitz. Subtract half the chord sample spacing to bound
  // a closer point between samples. A nonpositive bound is not a collision.
  return { gap: gap - length / (2 * intervals), point: point.lerpVectors(a, b, nearest) }
}
