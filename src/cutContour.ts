import { Vector3 } from 'three'

type Point = [distance: number, depth: number]
type Segment = [Point, Point]
type Strip = { width: number; lines: Segment[] }

export type CutContour = {
  strips: Strip[]
  /** Distance into the part at the longest point, relative to the modeled end. */
  inset: number
  depth: number
  normal?: Vector3
  edges?: number[]
}

type Section = { w: number; h: number; round?: boolean }
type EndFrame = {
  origin: Vector3
  inward: Vector3
  u: Vector3
  v: Vector3
}

const tolerance = 0.06 // mm, including the tolerance of the tessellated CAD edges
// Seen from the start toward the end. Strip 1 is the +v face.
const corners = [[-1, 1], [1, 1], [1, -1], [-1, -1]]

function sectionCorners(part: Section, frame: EndFrame) {
  return corners.map(([u, v]) => frame.u.clone().multiplyScalar(u * part.w / 2).addScaledVector(frame.v, v * part.h / 2))
}

export function planarCutContour(
  part: Section,
  frame: EndFrame,
  normal: Vector3,
  gap = 0,
  tip?: { normal: Vector3; offset: number },
): CutContour | undefined {
  const facing = normal.dot(frame.inward) < 0 ? normal.clone().negate() : normal
  const denom = facing.dot(frame.inward)
  if (denom < 1e-4) return
  const tipDenom = tip?.normal.dot(frame.inward)
  const cutAt = (r: Vector3) => (gap / 2 - r.dot(facing)) / denom
  if (part.round) {
    if (!tip || tipDenom === undefined || tipDenom >= -1e-4) return
    const radius = part.w / 2
    const width = Math.PI * part.w
    const points = Array.from({ length: 181 }, (_, i): Point => {
      const angle = i * Math.PI / 90
      const r = frame.u.clone().multiplyScalar(radius * Math.sin(angle)).addScaledVector(frame.v, radius * Math.cos(angle))
      return [width * i / 180, Math.max(cutAt(r), (tip.offset - r.dot(tip.normal)) / tipDenom)]
    })
    return finishContour([{ width, lines: points.slice(1).map((p, i) => [points[i], p]) }], part, frame)
  }
  const across = sectionCorners(part, frame)
  const widths = [part.w, part.h, part.w, part.h]
  const cuts = across.map(cutAt)
  const tips = tip && tipDenom !== undefined && tipDenom < -1e-4
    ? across.map((r) => (tip.offset - r.dot(tip.normal)) / tipDenom)
    : undefined
  const strips = widths.map((width, i): Strip => {
    const next = (i + 1) % widths.length
    const a = cuts[i], b = cuts[next]
    if (!tips) return { width, lines: [[[0, a], [width, b]]] }
    const c = tips[i], d = tips[next]
    const start: Point = [0, Math.max(a, c)]
    const end: Point = [width, Math.max(b, d)]
    if ((a - c) * (b - d) >= 0) return { width, lines: [[start, end]] }
    const t = (a - c) / (a - c - b + d)
    const mid: Point = [width * t, a + (b - a) * t]
    return { width, lines: [[start, mid], [mid, end]] }
  })
  return finishContour(strips, part, frame)
}

function coverage(strip: Strip) {
  const ranges = strip.lines.map(([a, b]) => [Math.min(a[0], b[0]), Math.max(a[0], b[0])]).sort((a, b) => a[0] - b[0])
  let end = 0
  for (const [a, b] of ranges) {
    if (a > end + tolerance) return false
    end = Math.max(end, b)
  }
  return end >= strip.width - tolerance
}

export function cadCutContour(
  part: Section,
  frame: EndFrame,
  edges: number[],
  straightLength: number,
): CutContour | undefined {
  const widths = part.round ? [Math.PI * part.w] : [part.w, part.h, part.w, part.h]
  const strips = widths.map((width): Strip => ({ width, lines: [] }))
  const radial = part.w / 2
  // Only collect edges in this terminal half of the straight run. If it
  // cannot be isolated from the other end, do not export a partial template.
  const limit = straightLength / 2
  const local = (i: number) => {
    const r = new Vector3(edges[i], edges[i + 1], edges[i + 2]).sub(frame.origin)
    return [r.dot(frame.u), r.dot(frame.v), r.dot(frame.inward)]
  }
  for (let i = 0; i + 5 < edges.length; i += 6) {
    const [u0, v0, depth0] = local(i)
    const [u1, v1, depth1] = local(i + 3)
    if (Math.max(Math.abs(depth0), Math.abs(depth1)) >= limit) continue
    if (part.round) {
      if (Math.max(Math.abs(Math.hypot(u0, v0) - radial), Math.abs(Math.hypot(u1, v1) - radial)) > tolerance) continue
      const strip = strips[0]
      const distance = (u: number, v: number) => radial * ((Math.PI / 2 - Math.atan2(v, u) + 2 * Math.PI) % (2 * Math.PI))
      const a = distance(u0, v0)
      let b = distance(u1, v1)
      if (b - a > strip.width / 2) b -= strip.width
      if (a - b > strip.width / 2) b += strip.width
      if (Math.abs(b - a) < 1e-5 && Math.min(a, strip.width - a) < tolerance) continue
      for (const shift of [-strip.width, 0, strip.width]) {
        const from = a + shift, to = b + shift
        if (Math.max(from, to) < 0 || Math.min(from, to) > strip.width) continue
        const point = (s: number, d: number): Point => {
          const clamped = Math.max(0, Math.min(strip.width, s))
          return [clamped, s === clamped ? d : depth0 + (depth1 - depth0) * (clamped - from) / (to - from)]
        }
        strip.lines.push([point(from, depth0), point(to, depth1)])
      }
    } else {
      const across = [[u0, u1], [-v0, -v1], [-u0, -u1], [v0, v1]]
      const faces = [[v0, v1], [u0, u1], [-v0, -v1], [-u0, -u1]]
      const heights = [part.h, part.w, part.h, part.w]
      strips.forEach((strip, j) => {
        const [f, g] = faces[j]
        if (Math.max(Math.abs(f - heights[j] / 2), Math.abs(g - heights[j] / 2)) > tolerance) return
        const [a, b] = across[j].map((s) => s + strip.width / 2)
        if (Math.min(a, b) < -tolerance || Math.max(a, b) > strip.width + tolerance) return
        if (Math.abs(a - b) < 1e-5 && Math.min(a, strip.width - a) < tolerance) return
        const clamp = (s: number) => Math.max(0, Math.min(strip.width, s))
        strip.lines.push([[clamp(a), depth0], [clamp(b), depth1]])
      })
    }
  }
  if (!strips.every(coverage)) return
  return finishContour(strips, part, frame)
}

function finishContour(strips: Strip[], part: Section, frame: EndFrame): CutContour {
  const points = strips.flatMap((strip) => strip.lines.flat())
  const inset = Math.min(...points.map((p) => p[1]))
  const depth = Math.max(...points.map((p) => p[1])) - inset
  const outer = sectionCorners(part, frame)
  const spatial = strips.flatMap((strip, i) => strip.lines.flat().map(([s, d]) => {
    const angle = Math.PI / 2 - s * 2 / part.w
    const r = part.round
      ? frame.u.clone().multiplyScalar(part.w / 2 * Math.cos(angle)).addScaledVector(frame.v, part.w / 2 * Math.sin(angle))
      : outer[i].clone().lerp(outer[(i + 1) % 4], s / strip.width)
    return { r, d }
  }))
  const first = spatial[0]
  const furthest = spatial.reduce((a, b) => a.r.distanceToSquared(first.r) > b.r.distanceToSquared(first.r) ? a : b)
  const chord = furthest.r.clone().sub(first.r)
  const area = (r: Vector3) => chord.clone().cross(r.clone().sub(first.r)).lengthSq()
  const third = spatial.reduce((a, b) => area(a.r) > area(b.r) ? a : b)
  const to3d = ({ r, d }: typeof first) => r.clone().addScaledVector(frame.inward, d)
  const base = to3d(first)
  const normal = to3d(furthest).sub(base).cross(to3d(third).sub(base)).normalize()
  const axial = normal.dot(frame.inward)
  const planar = Math.abs(axial) > 1e-4 &&
    spatial.every((p) => Math.abs(to3d(p).sub(base).dot(normal) / axial) <= tolerance)
  const edges = planar && !part.round
    ? outer.map((r) => Math.max(0, (base.clone().sub(r).dot(normal) / axial) - inset))
    : undefined
  return {
    strips: strips.map(({ width, lines }) => ({
      width,
      lines: lines.map(([[a, b], [c, d]]) => [[a, b - inset], [c, d - inset]]),
    })),
    inset,
    depth,
    normal: planar ? normal : undefined,
    edges,
  }
}
