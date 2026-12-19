import { Quaternion, Ray, Vector3 } from 'three'
import { bezier, segments, sideAxes, vec, xyz, type Coord, type JointRule, type Part } from '../model/model'

// A joint is anchored at an open end. Crossing axes without an end do not
// create a notch. Rebuild the memberships from coordinates on every edit.
const endTolerance = 0.05
const axisTolerance = 0.1

// Interior crossings of straight spans are advisory. Cutting one here would
// split a continuous member into two parts with different end treatments.
export function crossings(parts: Part[]) {
  const structural = parts.filter((p) => !p.route)
  const lines = structural.flatMap((part) =>
    segments(part)
      .filter((span) => span.length === 2)
      .map(([start, end]) => {
        const a = vec(start),
          b = vec(end)
        return { part, a, b, ray: new Ray(a, b.clone().sub(a).normalize()), length: a.distanceTo(b) }
      }),
  )
  const found: { names: string; point: Coord }[] = []
  const u = new Vector3(),
    v = new Vector3()
  for (let i = 0; i < lines.length; i++)
    for (let j = i + 1; j < lines.length; j++) {
      const a = lines[i],
        b = lines[j]
      if (a.part === b.part || Math.abs(a.ray.direction.dot(b.ray.direction)) > 1 - 1e-10) continue
      a.ray.distanceSqToSegment(b.a, b.b, u, v)
      if (u.distanceTo(v) > axisTolerance) continue
      const x = u.distanceTo(a.a),
        y = v.distanceTo(b.a)
      if (Math.min(x, y, a.length - x, b.length - y) <= axisTolerance) continue
      found.push({ names: a.part.name + ' × ' + b.part.name, point: xyz(u.clone().lerp(v, 0.5)) })
    }
  return found
}
export type Trim = { plane?: Coord; cutters?: string[]; gap?: number; cap?: boolean }
export type Ends = [Trim, Trim]
type End = { id: string; index: 0 | 1; dir: Vector3; part: Part }
type Joint = { origin: Vector3; ends: End[]; through: string[] }
export type Plan = {
  ends: Map<string, Ends>
  count: number
  mitres: number
  notches: number
  caps: number
  issues: string[]
}
export const defaults: JointRule = { mode: 'auto', gap: 0, caps: false }
export function partGeometry({ id, pts, up, knots, closed, round, w, h, t }: Part) {
  return [id, pts, up, knots, closed, round, w, h, t]
}
export function geometryKey(parts: Part[], rules: JointRule[] = []) {
  return rules.length ? JSON.stringify([rules, parts.map(partGeometry)]) : ''
}
export function endDirection(spans: Coord[][], i: 0 | 1) {
  const s = i ? spans.at(-1)! : spans[0]
  return i
    ? vec(s.at(-2)!)
        .sub(vec(s.at(-1)!))
        .normalize()
    : vec(s[1]).sub(vec(s[0])).normalize()
}
function axisTest(pts: Coord[]) {
  const tolerance = axisTolerance
  const a = vec(pts[0]),
    b = vec(pts.at(-1)!),
    d = b.clone().sub(a)
  const min = a.clone(),
    max = a.clone()
  pts.forEach((x) => {
    min.min(vec(x))
    max.max(vec(x))
  })
  min.addScalar(-tolerance)
  max.addScalar(tolerance)
  const c = pts.length === 4 ? bezier(pts) : null
  return (pt: Vector3) => {
    if (pt.x < min.x || pt.y < min.y || pt.z < min.z || pt.x > max.x || pt.y > max.y || pt.z > max.z)
      return false
    if (!c) {
      const f = Math.min(1, Math.max(0, pt.clone().sub(a).dot(d) / (d.lengthSq() || 1)))
      return a.clone().addScaledVector(d, f).distanceTo(pt) <= tolerance
    }
    const dist = (t: number) => c.getPoint(t).distanceToSquared(pt)
    let t = 0
    for (let i = 1; i <= 64; i++) if (dist(i / 64) < dist(t)) t = i / 64
    let l = Math.max(0, t - 1 / 64),
      r = Math.min(1, t + 1 / 64)
    for (let i = 0; i < 38; i++) {
      const x = (l * 2 + r) / 3,
        y = (l + r * 2) / 3
      if (dist(x) < dist(y)) r = y
      else l = x
    }
    return dist((l + r) / 2) <= tolerance ** 2
  }
}
type SpanFrame = {
  pts: Coord[]
  uStart: Vector3
  vStart: Vector3
  tStart: Vector3
  uEnd: Vector3
  vEnd: Vector3
  tEnd: Vector3
  samples?: { pt: Vector3; t: Vector3; u: Vector3; v: Vector3 }[]
}
function buildSpanFrames(part: Part, spans: Coord[][]): SpanFrame[] {
  const firstDir = vec(spans[0][1]).sub(vec(spans[0][0])).normalize()
  let prev = firstDir.clone()
  const frame = sideAxes(part, prev)
  const transport = (axis: Vector3) => {
    const q = new Quaternion().setFromUnitVectors(prev, axis)
    frame.u.applyQuaternion(q).normalize()
    frame.v.applyQuaternion(q).normalize()
    prev = axis.clone()
  }
  return spans.map((pts) => {
    if (pts.length === 2) {
      const axis = vec(pts[1]).sub(vec(pts[0])).normalize()
      transport(axis)
      return {
        pts,
        uStart: frame.u.clone(),
        vStart: frame.v.clone(),
        tStart: axis.clone(),
        uEnd: frame.u.clone(),
        vEnd: frame.v.clone(),
        tEnd: axis.clone(),
      }
    }
    const c = bezier(pts)
    const steps = 64
    const samples: { pt: Vector3; t: Vector3; u: Vector3; v: Vector3 }[] = []
    for (let i = 0; i <= steps; i++) {
      const u = i / steps
      const t = (i === 0 ? vec(pts[1]).sub(vec(pts[0])) : i === steps ? vec(pts[3]).sub(vec(pts[2])) : c.getTangent(u)).normalize()
      transport(t)
      samples.push({ pt: c.getPoint(u), t: t.clone(), u: frame.u.clone(), v: frame.v.clone() })
    }
    return {
      pts,
      uStart: samples[0].u.clone(),
      vStart: samples[0].v.clone(),
      tStart: samples[0].t.clone(),
      uEnd: samples[steps].u.clone(),
      vEnd: samples[steps].v.clone(),
      tEnd: samples[steps].t.clone(),
      samples,
    }
  })
}
function envelopeTest(host: Part, frames: SpanFrame[]) {
  const maxRadius = (host.round ? host.w / 2 : Math.hypot(host.w, host.h) / 2) + 0.1
  const inset = 0.05
  const spanTests = frames.map((sf, idx) => {
    const a = vec(sf.pts[0]),
      b = vec(sf.pts.at(-1)!)
    const prevIdx = idx > 0 ? idx - 1 : host.closed && frames.length > 1 ? frames.length - 1 : -1
    const nextIdx = idx < frames.length - 1 ? idx + 1 : host.closed && frames.length > 1 ? 0 : -1
    const miterStart =
      prevIdx >= 0
        ? (() => {
            const m = frames[prevIdx].tEnd.clone().add(sf.tStart)
            return m.lengthSq() > 1e-8 ? m.normalize() : sf.tStart.clone()
          })()
        : null
    const miterEnd =
      nextIdx >= 0
        ? (() => {
            const m = sf.tEnd.clone().add(frames[nextIdx].tStart)
            return m.lengthSq() > 1e-8 ? m.normalize() : sf.tEnd.clone()
          })()
        : null
    const pad = miterStart || miterEnd ? maxRadius * 3 : maxRadius
    const min = a.clone(),
      max = a.clone()
    sf.pts.forEach((x) => {
      min.min(vec(x))
      max.max(vec(x))
    })
    min.addScalar(-pad)
    max.addScalar(pad)
    const trimStart = !host.closed && idx === 0
    const trimEnd = !host.closed && idx === frames.length - 1
    const c = sf.pts.length === 4 ? bezier(sf.pts) : null
    const d = b.clone().sub(a)
    const len = d.length()
    const dir = len > 1e-8 ? d.clone().divideScalar(len) : new Vector3(1, 0, 0)
    return (pt: Vector3, endDir: Vector3) => {
      if (pt.x < min.x || pt.y < min.y || pt.z < min.z || pt.x > max.x || pt.y > max.y || pt.z > max.z)
        return false
      let q: Vector3, T: Vector3, u: Vector3, v: Vector3
      if (!c) {
        if (Math.abs(dir.dot(endDir)) > 0.995) return false
        const proj = pt.clone().sub(a).dot(dir)
        if (miterStart) {
          if (pt.clone().sub(a).dot(miterStart) < 0 || proj < -maxRadius * 4) return false
        } else if (proj < (trimStart ? inset : 0)) return false
        if (miterEnd) {
          if (pt.clone().sub(b).dot(miterEnd) > 0 || proj > len + maxRadius * 4) return false
        } else if (proj > len - (trimEnd ? inset : 0)) return false
        q = a.clone().addScaledVector(dir, proj)
        T = dir
        u = sf.uStart
        v = sf.vStart
      } else {
        const dist = (tVal: number) => c.getPoint(tVal).distanceToSquared(pt)
        let tBest = 0
        for (let i = 1; i <= 64; i++) if (dist(i / 64) < dist(tBest)) tBest = i / 64
        let l = Math.max(0, tBest - 1 / 64),
          r = Math.min(1, tBest + 1 / 64)
        for (let i = 0; i < 38; i++) {
          const x = (l * 2 + r) / 3,
            y = (l + r * 2) / 3
          if (dist(x) < dist(y)) r = y
          else l = x
        }
        const tVal = (l + r) / 2
        q = c.getPoint(tVal)
        T = c.getTangent(tVal).normalize()
        if (Math.abs(T.dot(endDir)) > 0.995) return false
        const along = pt.clone().sub(q).dot(T)
        if (tVal < 1e-4 && along < (trimStart ? inset : -inset)) return false
        if (tVal > 1 - 1e-4 && along > (trimEnd ? -inset : inset)) return false
        const nearest = sf.samples![Math.round(tVal * 64)]
        const rot = new Quaternion().setFromUnitVectors(nearest.t, T)
        u = nearest.u.clone().applyQuaternion(rot)
        v = nearest.v.clone().applyQuaternion(rot)
      }
      const delta = pt.clone().sub(q)
      delta.addScaledVector(T, -delta.dot(T))
      if (host.round) return delta.length() < host.w / 2 - inset
      return Math.abs(delta.dot(u)) < host.w / 2 - inset && Math.abs(delta.dot(v)) < host.h / 2 - inset
    }
  })
  return (pt: Vector3, endDir: Vector3) => spanTests.some((test) => test(pt, endDir))
}
function endSamples(part: Part, frames: SpanFrame[], index: 0 | 1, origin: Vector3) {
  const sf = index ? frames.at(-1)! : frames[0]
  const u = index ? sf.uEnd : sf.uStart
  const v = index ? sf.vEnd : sf.vStart
  const sampleInset = 0.15
  if (part.round) {
    const r = Math.max(0.1, part.w / 2 - sampleInset)
    const pts: Vector3[] = []
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4
      pts.push(origin.clone().addScaledVector(u, r * Math.cos(a)).addScaledVector(v, r * Math.sin(a)))
    }
    return pts
  }
  const hw = Math.max(0.1, part.w / 2 - sampleInset)
  const hh = Math.max(0.1, part.h / 2 - sampleInset)
  return [
    origin.clone().addScaledVector(u, hw).addScaledVector(v, hh),
    origin.clone().addScaledVector(u, -hw).addScaledVector(v, hh),
    origin.clone().addScaledVector(u, -hw).addScaledVector(v, -hh),
    origin.clone().addScaledVector(u, hw).addScaledVector(v, -hh),
    origin.clone().addScaledVector(u, hw),
    origin.clone().addScaledVector(u, -hw),
    origin.clone().addScaledVector(v, hh),
    origin.clone().addScaledVector(v, -hh),
  ]
}
function findNodes(parts: Part[]) {
  const nodes: Joint[] = []
  const partFrames = new Map<string, SpanFrame[]>()
  const axes = parts.map((part) => {
    const spans = segments(part)
    const frames = buildSpanFrames(part, spans)
    partFrames.set(part.id, frames)
    if (!part.closed)
      for (const index of [0, 1] as const) {
        const origin = vec(index ? part.pts.at(-1)! : part.pts[0])
        let node = nodes.find(
          (x) => x.origin.distanceTo(origin) <= endTolerance && !x.ends.some((e) => e.id === part.id),
        )
        if (!node) {
          node = { origin, ends: [], through: [] }
          nodes.push(node)
        }
        node.ends.push({ part, id: part.id, index, dir: endDirection(spans, index) })
      }
    return { id: part.id, tests: spans.map(axisTest), env: envelopeTest(part, frames) }
  })
  for (const node of nodes)
    for (const { id, tests, env } of axes) {
      if (node.ends.some((e) => e.id === id)) continue
      if (tests.some((test) => test(node.origin))) {
        node.through.push(id)
        continue
      }
      if (
        node.ends.some(
          (e) =>
            env(node.origin, e.dir) ||
            endSamples(e.part, partFrames.get(e.id)!, e.index, node.origin).some((pt) => env(pt, e.dir)),
        )
      ) {
        node.through.push(id)
      }
    }
  return nodes
}
function compatible(a: Part, b: Part) {
  return a.round === b.round && a.w === b.w && (a.round || a.h === b.h)
}
function bestPair(ends: End[]) {
  let best = Infinity,
    pair: End[] = []
  for (let i = 0; i < ends.length; i++)
    for (let j = i + 1; j < ends.length; j++) {
      const a = ends[i],
        b = ends[j]
      const dot = a.dir.dot(b.dir)
      if (!compatible(a.part, b.part) || dot >= 0.985) continue
      if (dot < best) {
        best = dot
        pair = [a, b]
      }
    }
  return pair
}
export function planJoints(parts: Part[], rules: JointRule[]): Plan {
  const plan: Plan = { ends: new Map(), count: 0, mitres: 0, notches: 0, caps: 0, issues: [] }
  const structural = parts.filter((p) => !p.route)
  if (!rules.length || !structural.length) return plan
  const global = rules.find((r) => !r.ids)
  const priority = [...rules].reverse()
  function change(e: End, t: Trim) {
    let pair = plan.ends.get(e.id)
    if (!pair) {
      pair = [{}, {}]
      plan.ends.set(e.id, pair)
    }
    pair[e.index] = t
  }
  for (const node of findNodes(structural)) {
    const ids = [...node.ends.map((e) => e.id), ...node.through]
    if (ids.length === 1) {
      const rule = priority.find((r) => !r.ids || r.ids.includes(ids[0]))
      if (rule?.caps) {
        change(node.ends[0], { cap: true })
        plan.caps++
      }
      continue
    }
    const rule = priority.find((r) => !r.ids || ids.filter((id) => r.ids!.includes(id)).length >= 2)
    if (!rule) continue
    const order = rule.ids
    const included = (id: string) => !!global || !!order?.includes(id)
    const rank = (id: string) => (order?.includes(id) ? order.indexOf(id) : Infinity)
    const ends = node.ends.filter((e) => included(e.id)).sort((a, b) => rank(a.id) - rank(b.id))
    const through = node.through.filter(included)
    if (!ends.length) continue
    const gap = rule.gap
    const keep = [...through]
    if (!through.length) {
      const pair = rule.mode === 'auto' ? bestPair(ends) : rule.mode === 'mitre' ? ends.slice(0, 2) : []
      if (pair.length === 2) {
        const [a, b] = pair
        if (a.dir.dot(b.dir) > 0.99999) {
          plan.issues.push('Совпадают направления у «' + a.part.name + '»')
          continue
        }
        const n = a.dir.clone().sub(b.dir).normalize()
        // Use the same midplane even when the two endpoints differ within tolerance.
        const origin = (e: End) => vec(e.index ? e.part.pts.at(-1)! : e.part.pts[0])
        const planeGap = gap + origin(b).sub(origin(a)).dot(n)
        change(a, { plane: xyz(n), gap: planeGap })
        change(b, { plane: xyz(n.negate()), gap: planeGap })
        keep.push(a.id, b.id)
        plan.mitres++
      } else keep.push(ends[0].id)
    }
    for (const end of ends) {
      if (keep.includes(end.id)) continue
      change(end, { cutters: [...keep], gap })
      plan.notches++
      keep.push(end.id)
    }
    plan.count++
  }
  return plan
}
export type CutMesh = { vertices: number[]; normals: number[]; triangles: number[]; cutEdges?: number[] }
export type CadResult = { meshes: Map<string, CutMesh>; warnings: string[]; blob?: Blob }
