import * as T from 'three'
import {
  bezier,
  segments,
  sideAxes,
  vec,
  type Coord,
  type Part,
  type SceneObject,
} from '../model/model'
import type { PartMeshSpec } from '../catalog/assemblies'

type Vec2 = [number, number]

export type SkidPlateFrame = {
  linked: boolean
  origin: Coord
  rot: Coord
  polygon: Vec2[]
  size: Coord
  partCount: number
}

export const SKID_PLATE_DEFAULTS = {
  thickness: 3,
  margin: 0,
  mount: -1,
  normalOffset: 0,
  cornerRadius: 10,
  ribStyle: 1,
  ribHeight: 1.5,
  ribPitch: 45,
  w: 600,
  d: 400,
}

function normSkidParams(raw?: Record<string, number>) {
  const num = (k: keyof typeof SKID_PLATE_DEFAULTS) => {
    const v = raw?.[k]
    return typeof v === 'number' && Number.isFinite(v) ? v : SKID_PLATE_DEFAULTS[k]
  }
  return {
    thickness: Math.max(0.5, num('thickness')),
    margin: num('margin'),
    mount: Math.round(Math.max(-1, Math.min(1, num('mount')))),
    normalOffset: num('normalOffset'),
    cornerRadius: Math.max(0, num('cornerRadius')),
    ribStyle: Math.round(Math.max(0, Math.min(2, num('ribStyle')))),
    ribHeight: Math.max(0, num('ribHeight')),
    ribPitch: Math.max(12, num('ribPitch')),
    w: Math.max(10, num('w')),
    d: Math.max(10, num('d')),
  }
}

export function sanitizeObjectSourceParts(
  objects: SceneObject[],
  parts: Part[],
  remap?: Map<string, string>,
): SceneObject[] {
  const alive = new Set(parts.map((p) => p.id))
  return objects.map((o) => {
    if (!o.sourcePartIds?.length) return o
    const next: string[] = []
    const seen = new Set<string>()
    for (const rawId of o.sourcePartIds) {
      const id = remap ? (remap.get(rawId) ?? rawId) : rawId
      if (!alive.has(id) || seen.has(id)) continue
      seen.add(id)
      next.push(id)
    }
    return { ...o, sourcePartIds: next.length ? next : undefined }
  })
}

const DEG = Math.PI / 180
const RAD = 180 / Math.PI
const cleanDeg = (deg: number) => {
  const n = Math.round(deg * 1e5) / 1e5
  return Math.abs(n) < 1e-6 ? 0 : n
}

function rotFromBasis(u: T.Vector3, v: T.Vector3, n: T.Vector3): Coord {
  const m = new T.Matrix4().makeBasis(u, v, n)
  const q = new T.Quaternion().setFromRotationMatrix(m)
  const e = new T.Euler().setFromQuaternion(q, 'XYZ')
  return [cleanDeg(e.x * RAD), cleanDeg(e.y * RAD), cleanDeg(e.z * RAD)]
}

function signedArea(poly: Vec2[]): number {
  let a = 0
  for (let i = 0; i < poly.length; i++) {
    const [x0, y0] = poly[i]
    const [x1, y1] = poly[(i + 1) % poly.length]
    a += x0 * y1 - x1 * y0
  }
  return a * 0.5
}

function dedupePoly(poly: Vec2[], eps = 0.5): Vec2[] {
  const out: Vec2[] = []
  for (const pt of poly) {
    const prev = out.at(-1)
    if (!prev || Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) > eps) {
      out.push([pt[0], pt[1]])
    }
  }
  while (out.length > 2 && Math.hypot(out[0][0] - out.at(-1)![0], out[0][1] - out.at(-1)![1]) <= eps) {
    out.pop()
  }
  return out
}

function ensureCCW(poly: Vec2[]): Vec2[] {
  return signedArea(poly) < 0 ? [...poly].reverse() : poly
}

function roundedRectPolygon(w: number, d: number, r: number): Vec2[] {
  const hw = w / 2
  const hd = d / 2
  const cr = Math.min(Math.max(0, r), hw - 0.1, hd - 0.1)
  if (cr <= 0.25) {
    return [
      [-hw, -hd],
      [hw, -hd],
      [hw, hd],
      [-hw, hd],
    ]
  }
  const pts: Vec2[] = []
  const corners: [number, number, number][] = [
    [hw - cr, -hd + cr, -Math.PI / 2],
    [hw - cr, hd - cr, 0],
    [-hw + cr, hd - cr, Math.PI / 2],
    [-hw + cr, -hd + cr, Math.PI],
  ]
  const arcSegs = 6
  for (const [cx, cy, a0] of corners) {
    for (let i = 0; i <= arcSegs; i++) {
      const a = a0 + (i * (Math.PI / 2)) / arcSegs
      pts.push([cx + cr * Math.cos(a), cy + cr * Math.sin(a)])
    }
  }
  return dedupePoly(pts, 0.25)
}

function fitBestPlane(points: T.Vector3[]): { centroid: T.Vector3; u: T.Vector3; v: T.Vector3; n: T.Vector3 } {
  const centroid = new T.Vector3()
  if (!points.length) {
    return {
      centroid,
      u: new T.Vector3(1, 0, 0),
      v: new T.Vector3(0, 1, 0),
      n: new T.Vector3(0, 0, 1),
    }
  }
  for (const p of points) centroid.add(p)
  centroid.divideScalar(points.length)

  // Symmetric 3x3 covariance matrix
  const a = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ]
  for (const p of points) {
    const dx = p.x - centroid.x
    const dy = p.y - centroid.y
    const dz = p.z - centroid.z
    a[0][0] += dx * dx
    a[0][1] += dx * dy
    a[0][2] += dx * dz
    a[1][1] += dy * dy
    a[1][2] += dy * dz
    a[2][2] += dz * dz
  }
  a[1][0] = a[0][1]
  a[2][0] = a[0][2]
  a[2][1] = a[1][2]

  const vMat = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ]
  for (let sweep = 0; sweep < 32; sweep++) {
    let p = 0
    let q = 1
    let maxOff = Math.abs(a[0][1])
    if (Math.abs(a[0][2]) > maxOff) {
      p = 0
      q = 2
      maxOff = Math.abs(a[0][2])
    }
    if (Math.abs(a[1][2]) > maxOff) {
      p = 1
      q = 2
      maxOff = Math.abs(a[1][2])
    }
    if (maxOff < 1e-10) break
    const app = a[p][p]
    const aqq = a[q][q]
    const apq = a[p][q]
    const tau = (aqq - app) / (2 * apq)
    const t = tau >= 0 ? 1 / (tau + Math.sqrt(1 + tau * tau)) : -1 / (-tau + Math.sqrt(1 + tau * tau))
    const c = 1 / Math.sqrt(1 + t * t)
    const s = t * c

    a[p][p] = app - t * apq
    a[q][q] = aqq + t * apq
    a[p][q] = 0
    a[q][p] = 0
    for (let r = 0; r < 3; r++) {
      if (r === p || r === q) continue
      const arp = a[r][p]
      const arq = a[r][q]
      a[r][p] = c * arp - s * arq
      a[p][r] = a[r][p]
      a[r][q] = s * arp + c * arq
      a[q][r] = a[r][q]
    }
    for (let r = 0; r < 3; r++) {
      const vrp = vMat[r][p]
      const vrq = vMat[r][q]
      vMat[r][p] = c * vrp - s * vrq
      vMat[r][q] = s * vrp + c * vrq
    }
  }

  const evals = [a[0][0], a[1][1], a[2][2]]
  let minIdx = 0
  if (evals[1] < evals[minIdx]) minIdx = 1
  if (evals[2] < evals[minIdx]) minIdx = 2

  const maxEval = Math.max(...evals, 0)
  let n = new T.Vector3(vMat[0][minIdx], vMat[1][minIdx], vMat[2][minIdx])
  if (maxEval < 1e-4 || n.lengthSq() < 1e-8) {
    n.set(0, 0, 1)
  } else {
    n.normalize()
  }

  // Deterministic orientation: horizontal => +Z, longitudinal wall => -X, lateral wall => +Y
  if (Math.abs(n.z) >= 0.25) {
    if (n.z < 0) n.negate()
  } else if (Math.abs(n.x) >= 0.25) {
    if (n.x > 0) n.negate()
  } else {
    if (n.y < 0) n.negate()
  }

  const ref = Math.abs(n.x) < 0.9 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0)
  const v = n.clone().cross(ref).normalize()
  const u = v.clone().cross(n).normalize()
  return { centroid, u, v, n }
}

function samplePart3D(part: Part, fine: boolean): T.Vector3[] {
  const out: T.Vector3[] = []
  const spans = segments(part)
  const steps = fine ? 24 : 14
  for (let si = 0; si < spans.length; si++) {
    const sp = spans[si]
    if (sp.length === 2) {
      if (si === 0) out.push(vec(sp[0]))
      out.push(vec(sp[1]))
    } else {
      const curve = bezier(sp)
      for (let i = si === 0 ? 0 : 1; i <= steps; i++) {
        out.push(curve.getPoint(i / steps))
      }
    }
  }
  return out
}

function closestPointOnSeg2(p: Vec2, a: Vec2, b: Vec2): { pt: Vec2; dist: number; t: number } {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const lenSq = dx * dx + dy * dy
  if (lenSq < 1e-10) {
    return { pt: [a[0], a[1]], dist: Math.hypot(p[0] - a[0], p[1] - a[1]), t: 0 }
  }
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lenSq))
  const qx = a[0] + t * dx
  const qy = a[1] + t * dy
  return { pt: [qx, qy], dist: Math.hypot(p[0] - qx, p[1] - qy), t }
}

function segIntersect2(
  a: Vec2,
  b: Vec2,
  c: Vec2,
  d: Vec2,
  eps = 1e-5,
): { t: number; u: number; pt: Vec2 } | null {
  const rX = b[0] - a[0]
  const rY = b[1] - a[1]
  const sX = d[0] - c[0]
  const sY = d[1] - c[1]
  const denom = rX * sY - rY * sX
  if (Math.abs(denom) < 1e-9) return null
  const qpX = c[0] - a[0]
  const qpY = c[1] - a[1]
  const t = (qpX * sY - qpY * sX) / denom
  const u = (qpX * rY - qpY * rX) / denom
  if (t < -eps || t > 1 + eps || u < -eps || u > 1 + eps) return null
  const tc = Math.max(0, Math.min(1, t))
  const uc = Math.max(0, Math.min(1, u))
  return { t: tc, u: uc, pt: [a[0] + tc * rX, a[1] + tc * rY] }
}

function hasSelfIntersection(poly: Vec2[]): boolean {
  const n = poly.length
  if (n < 4) return false
  for (let i = 0; i < n; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % n]
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue
      const c = poly[j]
      const d = poly[(j + 1) % n]
      const hit = segIntersect2(a, b, c, d, 0)
      if (hit && hit.t > 1e-4 && hit.t < 1 - 1e-4 && hit.u > 1e-4 && hit.u < 1 - 1e-4) {
        return true
      }
    }
  }
  return false
}

function convexHull2D(pts: Vec2[]): Vec2[] {
  const sorted = pts
    .map((p) => [p[0], p[1]] as Vec2)
    .sort((a, b) => (Math.abs(a[0] - b[0]) > 1e-6 ? a[0] - b[0] : a[1] - b[1]))
  const uniq: Vec2[] = []
  for (const p of sorted) {
    const prev = uniq.at(-1)
    if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 0.25) uniq.push(p)
  }
  if (uniq.length < 3) return uniq
  const cross = (o: Vec2, a: Vec2, b: Vec2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const lower: Vec2[] = []
  for (const p of uniq) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop()
    lower.push(p)
  }
  const upper: Vec2[] = []
  for (let i = uniq.length - 1; i >= 0; i--) {
    const p = uniq[i]
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop()
    upper.push(p)
  }
  lower.pop()
  upper.pop()
  return [...lower, ...upper]
}

function extractOuterBoundaryPlanar(chains: { pts: Vec2[]; closed: boolean }[]): Vec2[] | null {
  type RawSeg = { a: Vec2; b: Vec2; chainIdx: number }
  const rawSegs: RawSeg[] = []
  const openEndpoints: { pt: Vec2; chainIdx: number }[] = []

  chains.forEach((c, chainIdx) => {
    const pts = dedupePoly(c.pts, 0.25)
    if (pts.length < 2) return
    const segCount = c.closed ? pts.length : pts.length - 1
    for (let i = 0; i < segCount; i++) {
      const a = pts[i]
      const b = pts[(i + 1) % pts.length]
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.25) {
        rawSegs.push({ a: [a[0], a[1]], b: [b[0], b[1]], chainIdx })
      }
    }
    if (!c.closed) {
      openEndpoints.push({ pt: [pts[0][0], pts[0][1]], chainIdx })
      openEndpoints.push({ pt: [pts.at(-1)![0], pts.at(-1)![1]], chainIdx })
    }
  })

  if (rawSegs.length < 3) return null

  // Snap open endpoints within 15mm to nearby vertices or segments of other chains.
  const SNAP_TOL = 15
  for (const ep of openEndpoints) {
    let bestDist = SNAP_TOL
    let bestPt: Vec2 | null = null
    for (const seg of rawSegs) {
      if (seg.chainIdx === ep.chainIdx) continue
      const c = closestPointOnSeg2(ep.pt, seg.a, seg.b)
      if (c.dist > 1e-4 && c.dist < bestDist) {
        bestDist = c.dist
        bestPt = c.pt
      }
    }
    if (bestPt) {
      rawSegs.push({ a: ep.pt, b: bestPt, chainIdx: ep.chainIdx })
    }
  }

  // Split every segment at all pairwise intersections and near-segment vertices.
  const splits: number[][] = rawSegs.map(() => [0, 1])
  for (let i = 0; i < rawSegs.length; i++) {
    const s1 = rawSegs[i]
    for (let j = i + 1; j < rawSegs.length; j++) {
      const s2 = rawSegs[j]
      const hit = segIntersect2(s1.a, s1.b, s2.a, s2.b)
      if (hit) {
        if (hit.t > 1e-4 && hit.t < 1 - 1e-4) splits[i].push(hit.t)
        if (hit.u > 1e-4 && hit.u < 1 - 1e-4) splits[j].push(hit.u)
      }
    }
    for (let j = 0; j < rawSegs.length; j++) {
      if (i === j) continue
      const s2 = rawSegs[j]
      for (const pt of [s2.a, s2.b]) {
        const cp = closestPointOnSeg2(pt, s1.a, s1.b)
        if (cp.dist < 0.2 && cp.t > 1e-4 && cp.t < 1 - 1e-4) {
          splits[i].push(cp.t)
        }
      }
    }
  }

  // Build vertex-welded graph
  const VERT_TOL = 0.25
  const verts: Vec2[] = []
  const vertOf = (pt: Vec2): number => {
    for (let i = 0; i < verts.length; i++) {
      if (Math.hypot(verts[i][0] - pt[0], verts[i][1] - pt[1]) <= VERT_TOL) return i
    }
    verts.push([pt[0], pt[1]])
    return verts.length - 1
  }

  const adj = new Map<number, Set<number>>()
  const addEdge = (u: number, v: number) => {
    if (u === v) return
    if (!adj.has(u)) adj.set(u, new Set())
    if (!adj.has(v)) adj.set(v, new Set())
    adj.get(u)!.add(v)
    adj.get(v)!.add(u)
  }

  for (let i = 0; i < rawSegs.length; i++) {
    const seg = rawSegs[i]
    const ts = [...new Set(splits[i])].sort((x, y) => x - y)
    for (let k = 0; k < ts.length - 1; k++) {
      if (ts[k + 1] - ts[k] < 1e-5) continue
      const p0: Vec2 = [
        seg.a[0] + ts[k] * (seg.b[0] - seg.a[0]),
        seg.a[1] + ts[k] * (seg.b[1] - seg.a[1]),
      ]
      const p1: Vec2 = [
        seg.a[0] + ts[k + 1] * (seg.b[0] - seg.a[0]),
        seg.a[1] + ts[k + 1] * (seg.b[1] - seg.a[1]),
      ]
      if (Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) > VERT_TOL) {
        addEdge(vertOf(p0), vertOf(p1))
      }
    }
  }

  // Iteratively prune degree-1 dangling stubs
  const queue: number[] = []
  for (const [v, nbrs] of adj) {
    if (nbrs.size <= 1) queue.push(v)
  }
  while (queue.length) {
    const v = queue.pop()!
    const nbrs = adj.get(v)
    if (!nbrs) continue
    for (const nb of [...nbrs]) {
      nbrs.delete(nb)
      const nbSet = adj.get(nb)
      if (nbSet) {
        nbSet.delete(v)
        if (nbSet.size <= 1) queue.push(nb)
      }
    }
    adj.delete(v)
  }

  if (adj.size < 3) return null

  // Connected components of remaining graph
  const visitedVert = new Set<number>()
  let bestPoly: Vec2[] | null = null
  let bestArea = 100

  for (const seed of adj.keys()) {
    if (visitedVert.has(seed)) continue
    const comp = new Set<number>()
    const stack = [seed]
    while (stack.length) {
      const cur = stack.pop()!
      if (comp.has(cur)) continue
      comp.add(cur)
      visitedVert.add(cur)
      for (const nb of adj.get(cur) ?? []) {
        if (!comp.has(nb)) stack.push(nb)
      }
    }
    if (comp.size < 3) continue

    let edgeCount = 0
    for (const v of comp) edgeCount += adj.get(v)?.size ?? 0
    edgeCount /= 2
    if (edgeCount < 3) continue

    // Start at bottommost-then-leftmost vertex -> guaranteed outer boundary corner.
    let startV = -1
    for (const v of comp) {
      if (
        startV < 0 ||
        verts[v][1] < verts[startV][1] - 1e-6 ||
        (Math.abs(verts[v][1] - verts[startV][1]) <= 1e-6 && verts[v][0] < verts[startV][0])
      ) {
        startV = v
      }
    }

    // Virtual backward direction (-1, 0) has angle pi; pick neighbor with smallest positive CCW delta
    const pickNext = (prevV: number | null, curV: number): number => {
      const nbrs = [...(adj.get(curV) ?? [])]
      const cx = verts[curV][0]
      const cy = verts[curV][1]
      const backAngle =
        prevV === null ? Math.PI : Math.atan2(verts[prevV][1] - cy, verts[prevV][0] - cx)

      let bestNbr = nbrs[0]
      let bestDelta = Infinity
      for (const nb of nbrs) {
        if (nb === prevV && nbrs.length > 1) continue
        const a = Math.atan2(verts[nb][1] - cy, verts[nb][0] - cx)
        let d = (a - backAngle) % (Math.PI * 2)
        if (d <= 1e-7) d += Math.PI * 2
        if (d < bestDelta) {
          bestDelta = d
          bestNbr = nb
        }
      }
      return bestNbr
    }

    const firstNext = pickNext(null, startV)
    const walkIds: number[] = [startV]
    let prev = startV
    let cur = firstNext
    const maxSteps = edgeCount * 4 + 32

    for (let step = 0; step < maxSteps; step++) {
      walkIds.push(cur)
      const nxt = pickNext(prev, cur)
      if (cur === startV && nxt === firstNext) {
        walkIds.pop()
        break
      }
      prev = cur
      cur = nxt
      if (walkIds.length > maxSteps) break
    }

    if (walkIds.length < 3) continue
    // Remove degenerate pinch/backtrack spurs from walk if a bridge existed
    const cleanIds: number[] = []
    for (const id of walkIds) {
      if (cleanIds.length >= 2 && cleanIds[cleanIds.length - 2] === id) {
        cleanIds.pop()
      } else {
        cleanIds.push(id)
      }
    }
    const poly = dedupePoly(
      cleanIds.map((id) => verts[id]),
      0.5,
    )
    if (poly.length < 3) continue
    const ccw = ensureCCW(poly)
    const area = signedArea(ccw)
    if (area > bestArea && !hasSelfIntersection(ccw)) {
      bestArea = area
      bestPoly = ccw
    }
  }

  return bestPoly
}

function chainPolylinesFallback(chains: { pts: Vec2[]; closed: boolean }[]): Vec2[] | null {
  const open = chains.map((c) => dedupePoly(c.pts, 0.25)).filter((pts) => pts.length >= 2)
  if (!open.length) return null
  const combined: Vec2[] = [...open[0]]
  const used = new Set<number>([0])
  while (used.size < open.length) {
    const tail = combined.at(-1)!
    let bestIdx = -1
    let reverse = false
    let bestD = Infinity
    for (let i = 0; i < open.length; i++) {
      if (used.has(i)) continue
      const c = open[i]
      const dStart = Math.hypot(c[0][0] - tail[0], c[0][1] - tail[1])
      const dEnd = Math.hypot(c.at(-1)![0] - tail[0], c.at(-1)![1] - tail[1])
      if (dStart < bestD) {
        bestD = dStart
        bestIdx = i
        reverse = false
      }
      if (dEnd < bestD) {
        bestD = dEnd
        bestIdx = i
        reverse = true
      }
    }
    if (bestIdx < 0) break
    used.add(bestIdx)
    const seq = reverse ? [...open[bestIdx]].reverse() : open[bestIdx]
    combined.push(...seq)
  }
  const poly = dedupePoly(combined, 0.5)
  if (poly.length < 3) return null
  const ccw = ensureCCW(poly)
  if (signedArea(ccw) > 100 && !hasSelfIntersection(ccw)) return ccw
  return null
}

function offsetPolygonRaw(poly: Vec2[], margin: number): Vec2[] {
  if (Math.abs(margin) < 1e-4) return poly
  const n = poly.length
  const out: Vec2[] = []
  for (let i = 0; i < n; i++) {
    const prev = poly[(i - 1 + n) % n]
    const cur = poly[i]
    const next = poly[(i + 1) % n]
    let e1x = cur[0] - prev[0]
    let e1y = cur[1] - prev[1]
    const l1 = Math.hypot(e1x, e1y) || 1
    e1x /= l1
    e1y /= l1

    let e2x = next[0] - cur[0]
    let e2y = next[1] - cur[1]
    const l2 = Math.hypot(e2x, e2y) || 1
    e2x /= l2
    e2y /= l2

    // CCW outward normals
    const n1x = e1y
    const n1y = -e1x
    const n2x = e2y
    const n2y = -e2x

    let bx = n1x + n2x
    let by = n1y + n2y
    const bl = Math.hypot(bx, by)
    if (bl < 1e-4) {
      out.push([cur[0] + n1x * margin, cur[1] + n1y * margin])
      continue
    }
    bx /= bl
    by /= bl
    const cosHalf = Math.max(0.4, bx * n1x + by * n1y) // miter clamp <= 2.5 * |margin|
    const step = margin / cosHalf
    out.push([cur[0] + bx * step, cur[1] + by * step])
  }
  return out
}

function offsetPolygonSafe(poly: Vec2[], margin: number): Vec2[] {
  if (Math.abs(margin) < 1e-4) return poly
  const valid = (cand: Vec2[]) => signedArea(cand) > 100 && !hasSelfIntersection(cand)
  const full = offsetPolygonRaw(poly, margin)
  if (valid(full)) return full
  let lo = 0
  let hi = 1
  let best = poly
  for (let i = 0; i < 10; i++) {
    const mid = (lo + hi) * 0.5
    const cand = offsetPolygonRaw(poly, margin * mid)
    if (valid(cand)) {
      best = cand
      lo = mid
    } else {
      hi = mid
    }
  }
  return best
}

function roundPolygonCorners(poly: Vec2[], radius: number): Vec2[] {
  if (radius <= 0.25 || poly.length < 3) return dedupePoly(poly, 0.5)
  const n = poly.length
  const out: Vec2[] = []
  const minTurnRad = 12 * DEG
  for (let i = 0; i < n; i++) {
    const prev = poly[(i - 1 + n) % n]
    const cur = poly[i]
    const next = poly[(i + 1) % n]
    const v1x = prev[0] - cur[0]
    const v1y = prev[1] - cur[1]
    const v2x = next[0] - cur[0]
    const v2y = next[1] - cur[1]
    const l1 = Math.hypot(v1x, v1y)
    const l2 = Math.hypot(v2x, v2y)
    if (l1 < 1 || l2 < 1) {
      out.push([cur[0], cur[1]])
      continue
    }
    const u1x = v1x / l1
    const u1y = v1y / l1
    const u2x = v2x / l2
    const u2y = v2y / l2
    const dot = Math.max(-1, Math.min(1, u1x * u2x + u1y * u2y))
    const interiorAngle = Math.acos(dot)
    const turnAngle = Math.PI - interiorAngle
    if (turnAngle < minTurnRad || interiorAngle < 0.08) {
      out.push([cur[0], cur[1]])
      continue
    }
    const halfInt = interiorAngle * 0.5
    const tanHalf = Math.tan(halfInt)
    if (tanHalf < 1e-4) {
      out.push([cur[0], cur[1]])
      continue
    }
    const maxDist = Math.min(l1, l2) * 0.45
    const reqDist = radius / tanHalf
    const dist = Math.min(maxDist, reqDist)
    if (dist < 0.5) {
      out.push([cur[0], cur[1]])
      continue
    }
    const effRadius = dist * tanHalf
    const t1x = cur[0] + u1x * dist
    const t1y = cur[1] + u1y * dist
    const t2x = cur[0] + u2x * dist
    const t2y = cur[1] + u2y * dist

    let bx = u1x + u2x
    let by = u1y + u2y
    const bl = Math.hypot(bx, by) || 1
    bx /= bl
    by /= bl
    const centerDist = effRadius / Math.sin(halfInt)
    const cx = cur[0] + bx * centerDist
    const cy = cur[1] + by * centerDist
    const a1 = Math.atan2(t1y - cy, t1x - cx)
    let a2 = Math.atan2(t2y - cy, t2x - cx)
    let diff = a2 - a1
    while (diff > Math.PI) diff -= Math.PI * 2
    while (diff < -Math.PI) diff += Math.PI * 2

    const arcSegs = 5
    for (let s = 0; s <= arcSegs; s++) {
      const a = a1 + (diff * s) / arcSegs
      out.push([cx + effRadius * Math.cos(a), cy + effRadius * Math.sin(a)])
    }
  }
  return dedupePoly(out, 0.5)
}

export function resolveSkidPlateFrame(
  obj: SceneObject,
  parts?: Part[],
  fine = false,
): SkidPlateFrame {
  const p = normSkidParams(obj.params)
  const ribPad = p.ribStyle > 0 ? p.ribHeight * 2 : 0
  const byId = parts ? new Map(parts.map((pt) => [pt.id, pt])) : null
  const linkedParts =
    byId && obj.sourcePartIds?.length
      ? obj.sourcePartIds.map((id) => byId.get(id)).filter((x): x is Part => Boolean(x))
      : []

  if (!linkedParts.length) {
    const poly = roundedRectPolygon(p.w, p.d, p.cornerRadius)
    return {
      linked: false,
      origin: [...obj.pos],
      rot: [...obj.rot],
      polygon: poly,
      size: [p.w, p.d, p.thickness + ribPad],
      partCount: 0,
    }
  }

  const sampled3D = linkedParts.map((part) => samplePart3D(part, fine))
  const allPts = sampled3D.flat()
  const { centroid, u, v, n } = fitBestPlane(allPts)

  // Average half tube thickness along plane normal n
  let halfSum = 0
  for (const part of linkedParts) {
    if (part.round) {
      halfSum += part.w * 0.5
    } else {
      const { u: pu, v: pv } = sideAxes(part)
      halfSum += (Math.abs(pu.dot(n)) * part.w + Math.abs(pv.dot(n)) * part.h) * 0.5
    }
  }
  const avgHalfH = halfSum / linkedParts.length
  const mountShift =
    p.mount === -1
      ? -(avgHalfH + p.thickness * 0.5)
      : p.mount === 1
        ? +(avgHalfH + p.thickness * 0.5)
        : 0
  const normalShift = mountShift + p.normalOffset

  const proj = (pt: T.Vector3): Vec2 => {
    const d = pt.clone().sub(centroid)
    return [d.dot(u), d.dot(v)]
  }
  const chains = linkedParts.map((part, idx) => ({
    pts: sampled3D[idx].map(proj),
    closed: Boolean(part.closed),
  }))

  let poly: Vec2[] | null = null
  if (linkedParts.length === 1 && linkedParts[0].closed) {
    const p2 = dedupePoly(chains[0].pts, 0.5)
    if (p2.length >= 3) poly = ensureCCW(p2)
  }
  if (!poly) {
    poly = extractOuterBoundaryPlanar(chains)
  }
  if (!poly) {
    poly = chainPolylinesFallback(chains)
  }
  if (!poly || signedArea(poly) <= 100) {
    const hull = convexHull2D(chains.flatMap((c) => c.pts))
    poly = hull.length >= 3 ? ensureCCW(hull) : roundedRectPolygon(p.w, p.d, p.cornerRadius)
  }

  poly = offsetPolygonSafe(ensureCCW(poly), p.margin)
  poly = roundPolygonCorners(poly, p.cornerRadius)
  if (poly.length < 3 || signedArea(poly) <= 10) {
    poly = roundedRectPolygon(p.w, p.d, p.cornerRadius)
  }

  let minU = Infinity
  let maxU = -Infinity
  let minV = Infinity
  let maxV = -Infinity
  for (const [pu, pv] of poly) {
    if (pu < minU) minU = pu
    if (pu > maxU) maxU = pu
    if (pv < minV) minV = pv
    if (pv > maxV) maxV = pv
  }
  const cu = (minU + maxU) * 0.5
  const cv = (minV + maxV) * 0.5
  const centeredPoly: Vec2[] = poly.map(([pu, pv]) => [pu - cu, pv - cv])

  const worldOrigin = centroid
    .clone()
    .addScaledVector(u, cu)
    .addScaledVector(v, cv)
    .addScaledVector(n, normalShift)

  return {
    linked: true,
    origin: [worldOrigin.x, worldOrigin.y, worldOrigin.z],
    rot: rotFromBasis(u, v, n),
    polygon: centeredPoly,
    size: [Math.max(1, maxU - minU), Math.max(1, maxV - minV), p.thickness + ribPad],
    partCount: linkedParts.length,
  }
}

function pointInPoly(pt: Vec2, poly: Vec2[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0]
    const yi = poly[i][1]
    const xj = poly[j][0]
    const yj = poly[j][1]
    const intersect = yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi
    if (intersect) inside = !inside
  }
  return inside
}

function minEdgeDist(pt: Vec2, poly: Vec2[]): number {
  let best = Infinity
  for (let i = 0; i < poly.length; i++) {
    const d = closestPointOnSeg2(pt, poly[i], poly[(i + 1) % poly.length]).dist
    if (d < best) best = d
  }
  return best
}

function pushTri(out: number[], a: Coord, b: Coord, c: Coord) {
  out.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2])
}

/** Add a beveled trapezoidal frustum protruding outward on face z0 in direction zDir (+1 or -1). */
function pushBeveledLug(
  out: number[],
  baseCorners: [Vec2, Vec2, Vec2, Vec2], // CCW order in XY
  topCorners: [Vec2, Vec2, Vec2, Vec2], // CCW order in XY
  z0: number,
  height: number,
  zDir: 1 | -1,
) {
  const z1 = z0 + zDir * height
  const b: Coord[] = baseCorners.map(([x, y]) => [x, y, z0])
  const t: Coord[] = topCorners.map(([x, y]) => [x, y, z1])

  if (zDir > 0) {
    // Top face (+Z)
    pushTri(out, t[0], t[1], t[2])
    pushTri(out, t[0], t[2], t[3])
    // 4 sloped sides
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      pushTri(out, b[i], b[j], t[j])
      pushTri(out, b[i], t[j], t[i])
    }
  } else {
    // Bottom face (-Z), flip winding
    pushTri(out, t[0], t[2], t[1])
    pushTri(out, t[0], t[3], t[2])
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      pushTri(out, b[i], t[j], b[j])
      pushTri(out, b[i], t[i], t[j])
    }
  }
}

export function buildLongitudinalRibIntervals(
  poly: Vec2[],
  pitch: number,
  edgeMargin = 16,
): { y: number; x0: number; x1: number }[] {
  let minY = Infinity
  let maxY = -Infinity
  for (const [, py] of poly) {
    if (py < minY) minY = py
    if (py > maxY) maxY = py
  }
  const startY = minY + Math.max(18, pitch * 0.5)
  const endY = maxY - Math.max(18, pitch * 0.5)
  if (endY < startY) return []

  const spanCount = Math.floor((endY - startY) / pitch) + 1
  const offset = (endY - startY - (spanCount - 1) * pitch) * 0.5
  const out: { y: number; x0: number; x1: number }[] = []

  for (let row = 0; row < spanCount; row++) {
    const y = startY + offset + row * pitch
    const xs: number[] = []
    for (let i = 0; i < poly.length; i++) {
      const [x1, y1] = poly[i]
      const [x2, y2] = poly[(i + 1) % poly.length]
      if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) {
        xs.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1))
      }
    }
    xs.sort((a, b) => a - b)
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const x0 = xs[k] + edgeMargin
      const x1 = xs[k + 1] - edgeMargin
      if (x1 - x0 >= 24) {
        out.push({ y, x0, x1 })
      }
    }
  }
  return out
}

function buildRibGeometry(
  poly: Vec2[],
  thickness: number,
  ribStyle: number,
  ribHeight: number,
  ribPitch: number,
  fine: boolean,
): T.BufferGeometry | null {
  if (ribStyle <= 0 || ribHeight <= 0.05) return null
  const positions: number[] = []
  const zTop = thickness * 0.5 - 0.02
  const zBot = -thickness * 0.5 + 0.02

  if (ribStyle === 1) {
    // Style 1: Alternating +-45deg raised diamond/lozenge treadplate lugs
    let minX = Infinity
    let maxX = -Infinity
    let minY = Infinity
    let maxY = -Infinity
    for (const [px, py] of poly) {
      if (px < minX) minX = px
      if (px > maxX) maxX = px
      if (py < minY) minY = py
      if (py > maxY) maxY = py
    }
    const polyArea = Math.max(100, Math.abs(signedArea(poly)))
    const maxLugs = fine ? 900 : 650
    const effPitch = Math.max(ribPitch, Math.sqrt(polyArea / maxLugs))
    const L = Math.min(effPitch * 0.62, 34)
    const W = Math.max(4, L * 0.24)
    const LTop = L * 0.55
    const WTop = W * 0.45
    const borderPad = 6

    const cols = Math.floor((maxX - minX) / effPitch) + 2
    const rows = Math.floor((maxY - minY) / effPitch) + 2
    const xStart = (minX + maxX) * 0.5 - ((cols - 1) * effPitch) * 0.5
    const yStart = (minY + maxY) * 0.5 - ((rows - 1) * effPitch) * 0.5

    for (let r = 0; r < rows; r++) {
      const cy = yStart + r * effPitch
      for (let c = 0; c < cols; c++) {
        const cx = xStart + c * effPitch + (r % 2 ? effPitch * 0.5 : 0)
        if (!pointInPoly([cx, cy], poly) || minEdgeDist([cx, cy], poly) < borderPad) continue

        const angle = ((r + c) % 2 === 0 ? 45 : -45) * DEG
        const ca = Math.cos(angle)
        const sa = Math.sin(angle)
        const makeCorners = (hl: number, hw: number): [Vec2, Vec2, Vec2, Vec2] => [
          [cx + (-hl * ca + hw * sa), cy + (-hl * sa - hw * ca)],
          [cx + (hl * ca + hw * sa), cy + (hl * sa - hw * ca)],
          [cx + (hl * ca - hw * sa), cy + (hl * sa + hw * ca)],
          [cx + (-hl * ca - hw * sa), cy + (-hl * sa + hw * ca)],
        ]
        const base = makeCorners(L * 0.5, W * 0.5)
        if (base.some((pt) => !pointInPoly(pt, poly) || minEdgeDist(pt, poly) < borderPad * 0.5)) {
          continue
        }
        const top = makeCorners(LTop * 0.5, WTop * 0.5)
        pushBeveledLug(positions, base, top, zTop, ribHeight, 1)
        pushBeveledLug(positions, base, top, zBot, ribHeight, -1)
      }
    }
  } else if (ribStyle === 2) {
    // Style 2: Longitudinal stiffening beads
    const intervals = buildLongitudinalRibIntervals(poly, ribPitch, 16)
    const baseHalfW = Math.min(ribPitch * 0.32, 16) * 0.5
    const topHalfW = baseHalfW * 0.45
    const taperLen = Math.min(12, baseHalfW * 1.4)
    for (const { y, x0, x1 } of intervals) {
      if (x1 - x0 <= taperLen * 2 + 4) continue
      const base: [Vec2, Vec2, Vec2, Vec2] = [
        [x0, y - baseHalfW],
        [x1, y - baseHalfW],
        [x1, y + baseHalfW],
        [x0, y + baseHalfW],
      ]
      const top: [Vec2, Vec2, Vec2, Vec2] = [
        [x0 + taperLen, y - topHalfW],
        [x1 - taperLen, y - topHalfW],
        [x1 - taperLen, y + topHalfW],
        [x0 + taperLen, y + topHalfW],
      ]
      pushBeveledLug(positions, base, top, zTop, ribHeight, 1)
      pushBeveledLug(positions, base, top, zBot, ribHeight, -1)
    }
  }

  if (!positions.length) return null
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.computeVertexNormals()
  return geo
}

export function buildSkidPlateSpecs(
  obj: SceneObject,
  parts?: Part[],
  fine = false,
): { frame: SkidPlateFrame; specs: PartMeshSpec[] } {
  const p = normSkidParams(obj.params)
  const frame = resolveSkidPlateFrame(obj, parts, fine)

  const shape = new T.Shape()
  frame.polygon.forEach(([x, y], idx) => {
    if (idx === 0) shape.moveTo(x, y)
    else shape.lineTo(x, y)
  })
  shape.closePath()

  const baseGeo = new T.ExtrudeGeometry(shape, {
    depth: p.thickness,
    bevelEnabled: false,
    curveSegments: fine ? 18 : 10,
  })
  baseGeo.translate(0, 0, -p.thickness * 0.5)

  const specs: PartMeshSpec[] = [
    {
      geometry: baseGeo,
      color: 'accent',
      showEdges: true,
      edgeAngle: 35,
    },
  ]

  const ribGeo = buildRibGeometry(frame.polygon, p.thickness, p.ribStyle, p.ribHeight, p.ribPitch, fine)
  if (ribGeo) {
    specs.push({
      geometry: ribGeo,
      color: 'accent',
      showEdges: false,
      noSelectEdges: true,
    })
  }

  return { frame, specs }
}
