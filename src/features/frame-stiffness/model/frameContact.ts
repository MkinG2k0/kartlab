import { Box3, Vector3 } from 'three'
import type { FrameBeam, Vec3 } from './solveFrameStiffness'

const tolerance = 0.05
const roundSides = 32

export function contactSpan(beam: FrameBeam, from: Vec3, to: Vec3) {
  const a = new Vector3(...from), b = new Vector3(...to)
  const tangent = b.clone().sub(a).normalize()
  const up = new Vector3(...(beam.up ?? [0, 0, 1]))
  up.addScaledVector(tangent, -up.dot(tangent)).normalize()
  if (!up.lengthSq()) up.set(0, 1, 0)
  const across = up.clone().cross(tangent).normalize()
  const section = beam.section
  const ring = section.kind === 'round'
    ? Array.from({ length: roundSides }, (_, i) => {
        const angle = 2 * Math.PI * i / roundSides
        return across.clone().multiplyScalar(section.diameter / 2 * Math.cos(angle))
          .addScaledVector(up, section.diameter / 2 * Math.sin(angle))
      })
    : [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, y]) =>
        across.clone().multiplyScalar(x * section.width / 2).addScaledVector(up, y * section.height / 2))
  const edges = ring.slice(0, ring.length / 2).map((vertex, i) => ring[i + 1].clone().sub(vertex).normalize())
  const bounds = new Box3()
  for (const point of ring) {
    bounds.expandByPoint(a.clone().add(point))
    bounds.expandByPoint(b.clone().add(point))
  }
  return { a, b, tangent, ring, edges, bounds }
}
type Span = ReturnType<typeof contactSpan>

function envelopesMeet(a: Span, b: Span) {
  const gap = a.a.clone().sub(b.a)
  const da = a.b.clone().sub(a.a), db = b.b.clone().sub(b.a)
  const separated = (axis: Vector3) => {
    const length = axis.length()
    if (length < 1e-8) return false
    const radius = (s: Span) => Math.max(...s.ring.map((v) => Math.abs(v.dot(axis))))
    const x = da.dot(axis), y = db.dot(axis), g = gap.dot(axis)
    return Math.abs(g + (x - y) / 2) > radius(a) + radius(b) + (Math.abs(x) + Math.abs(y)) / 2 + tolerance * length
  }
  if ([a.tangent, b.tangent, ...a.edges.map((edge) => edge.clone().cross(a.tangent)),
    ...b.edges.map((edge) => edge.clone().cross(b.tangent))].some(separated)) return false
  for (const u of [a.tangent, ...a.edges])
    for (const v of [b.tangent, ...b.edges])
      if (separated(u.clone().cross(v))) return false
  return true
}

function closestParameters(a: Span, b: Span): [number, number] {
  const u = a.b.clone().sub(a.a), v = b.b.clone().sub(b.a), w = a.a.clone().sub(b.a)
  const aa = u.lengthSq(), bb = u.dot(v), cc = v.lengthSq(), dd = u.dot(w), ee = v.dot(w)
  const clamp = (x: number) => Math.max(0, Math.min(1, x))
  const candidates: [number, number][] = [[0, clamp(ee / cc)], [1, clamp((bb + ee) / cc)],
    [clamp(-dd / aa), 0], [clamp((bb - dd) / aa), 1]]
  const det = aa * cc - bb * bb
  if (det > aa * cc * 1e-12) {
    const s = (bb * ee - cc * dd) / det, t = (aa * ee - bb * dd) / det
    if (s >= 0 && s <= 1 && t >= 0 && t <= 1) candidates.push([s, t])
  }
  const score = ([s, t]: [number, number]) => w.clone().addScaledVector(u, s).addScaledVector(v, -t).lengthSq()
  return candidates.reduce((best, pair) => score(pair) < score(best) ? pair : best)
}

export function contactParameters(a: Span, b: Span): [number, number] | undefined {
  if (!a.bounds.clone().expandByScalar(tolerance).intersectsBox(b.bounds)) return
  const pair = closestParameters(a, b)
  // Parallel side-by-side profiles are not automatically seam-welded.
  // Permit near-coaxial continuations and overlapping centerlines.
  if (Math.abs(a.tangent.dot(b.tangent)) > 1 - 1e-8 &&
    a.a.clone().lerp(a.b, pair[0]).distanceTo(b.a.clone().lerp(b.b, pair[1])) > tolerance) return
  return envelopesMeet(a, b) ? pair : undefined
}
