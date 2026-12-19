import { Quaternion, Vector3 } from 'three'
import {
  anchors,
  bezier,
  lengthOf,
  mirrorPart,
  segments,
  sideAxes,
  uid,
  validPart,
  vec,
  xyz,
  type Coord,
  type CornerFeature,
  type JointRule,
  type Knot,
  type ObjectLink,
  type Part,
  type Path,
  type PinGroup,
  type SceneObject,
} from '../model/model'
import { routeBendLimit } from '../catalog/routes'

export function mirrored(delta: Coord): Knot {
  return { in: xyz(vec(delta).negate()), out: delta }
}
export function smoothKnot(p: Part, i: number): Knot {
  const pts = p.pts,
    n = pts.length,
    o = vec(pts[i])
  const a = i || p.closed ? vec(pts[(i + n - 1) % n]) : undefined
  const b = i < n - 1 || p.closed ? vec(pts[(i + 1) % n]) : undefined
  const dir = (b ?? o).clone().sub(a ?? o)
  const length = Math.min(a?.distanceTo(o) ?? Infinity, b?.distanceTo(o) ?? Infinity)
  if (dir.length() < 1e-6) return {}
  return mirrored(xyz(dir.setLength(length / 3)))
}
export const near = (a: Coord, b: Coord) => vec(a).distanceTo(vec(b)) < 1e-6
// Subdivide the exact cubic by de Casteljau, leaving its shape untouched.
export function insertKnot(part: Part, i: number): Path {
  const span = segments(part)[i]
  const pts = part.pts.slice(),
    knots = part.knots!.slice(),
    j = (i + 1) % pts.length
  const mid = (a: Coord, b: Coord) => xyz(vec(a).lerp(vec(b), 0.5))
  const delta = (to: Coord, from: Coord) => xyz(vec(to).sub(vec(from)))
  if (span.length === 2) {
    pts.splice(i + 1, 0, mid(span[0], span[1]))
    knots.splice(i + 1, 0, {})
  } else {
    const [a, b, c, d] = span,
      ab = mid(a, b),
      bc = mid(b, c),
      cd = mid(c, d)
    const left = mid(ab, bc),
      right = mid(bc, cd),
      point = mid(left, right)
    knots[i] = { ...knots[i], out: delta(ab, a), split: true }
    knots[j] = { ...knots[j], in: delta(cd, d), split: true }
    pts.splice(i + 1, 0, point)
    knots.splice(i + 1, 0, { in: delta(left, point), out: delta(right, point) })
  }
  return { pts, knots, closed: part.closed }
}
export function toPath(p: Part): Path {
  if (p.knots) return { pts: p.pts, knots: p.knots, closed: p.closed }
  const [a, b] = anchors(p)
  return {
    pts: [a, b],
    knots:
      p.pts.length === 2
        ? [{}, {}]
        : [{ out: xyz(vec(p.pts[1]).sub(vec(a))) }, { in: xyz(vec(p.pts[2]).sub(vec(b))) }],
  }
}
export function reversePath(path: Path): Path {
  return {
    ...path,
    pts: [...path.pts].reverse(),
    knots: [...path.knots].reverse().map((k) => ({
      ...(k.out ? { in: k.out } : {}),
      ...(k.in ? { out: k.in } : {}),
      ...(k.split ? { split: true } : {}),
      ...(k.cut ? { cut: { ...k.cut } } : {}),
    })),
  }
}
function reverse(path: Path) {
  const rev = reversePath(path)
  path.pts = rev.pts
  path.knots = rev.knots
}
function junction(left: Knot, right: Knot): Knot {
  return { in: left.in, out: right.out, split: true }
}
export function openPathAt(part: Part, index: number): Path {
  if (!part.closed || !part.knots) throw Error('Выберите замкнутый контур.')
  const n = part.pts.length
  const idx = ((index % n) + n) % n
  const pts: Coord[] = []
  const knots: Knot[] = []
  for (let k = 0; k < n; k++) {
    const src = (idx + k) % n
    pts.push(part.pts[src])
    knots.push({ ...part.knots[src] })
  }
  pts.push(part.pts[idx])
  const at = part.knots[idx]
  knots[0] = at.out ? { out: at.out } : {}
  knots.push(at.in ? { in: at.in } : {})
  return { pts, knots, closed: false }
}
export function splitPathAt(part: Part, index: number): [Path, Path] {
  if (part.closed || !part.knots) throw Error('Выберите открытый контур.')
  if (index <= 0 || index >= part.pts.length - 1) throw Error('Выберите внутренний узел для разделения.')
  const at = part.knots[index]
  const left: Path = {
    pts: part.pts.slice(0, index + 1),
    knots: [...part.knots.slice(0, index), at.in ? { in: at.in } : {}],
    closed: false,
  }
  const right: Path = {
    pts: part.pts.slice(index),
    knots: [at.out ? { out: at.out } : {}, ...part.knots.slice(index + 1)],
    closed: false,
  }
  return [left, right]
}
export function closePath(part: Part): Path {
  if (!part.knots) throw Error('Преобразуйте деталь в контур.')
  if (part.pts.length >= 4 && near(part.pts[0], part.pts.at(-1)!)) {
    const pts = part.pts.slice(0, -1)
    const knots = part.knots.slice(0, -1)
    knots[0] = junction(part.knots.at(-1)!, part.knots[0])
    return { pts, knots, closed: true }
  }
  return { pts: part.pts, knots: part.knots, closed: true }
}
// Consume a chain in either direction, irrespective of selection order.
export function joinParts(parts: Part[]): Path {
  const first = parts[0]
  if (parts.some((p) => p.closed || p.hidden)) throw Error('Выберите открытые видимые линии.')
  if (
    parts.some(
      (p) => p.round !== first.round || p.t !== first.t || p.w !== first.w || (!p.round && p.h !== first.h),
    )
  )
    throw Error('Для соединения задайте одинаковое сечение всем деталям.')
  const pool = parts.map((p) => {
    const path = toPath(p)
    return { pts: path.pts.slice(), knots: path.knots.slice() }
  })
  const ends = pool.flatMap((p) => [p.pts[0], p.pts.at(-1)!])
  if (ends.some((a) => ends.filter((b) => near(a, b)).length > 2))
    throw Error('В цепочке есть развилка. Выберите один путь.')
  const main = pool.shift()!
  while (pool.length) {
    const findNext = () =>
      pool.findIndex((p) => near(main.pts.at(-1)!, p.pts[0]) || near(main.pts.at(-1)!, p.pts.at(-1)!))
    let i = findNext()
    if (i < 0) {
      reverse(main)
      i = findNext()
    }
    if (i < 0) throw Error('Концы соседних линий должны совпадать.')
    const next = pool.splice(i, 1)[0]
    if (!near(main.pts.at(-1)!, next.pts[0])) reverse(next)
    main.knots.push(junction(main.knots.pop()!, next.knots[0]), ...next.knots.slice(1))
    main.pts.push(...next.pts.slice(1))
  }
  const closed = near(main.pts[0], main.pts.at(-1)!)
  if (closed) {
    main.pts.pop()
    main.knots[0] = junction(main.knots.pop()!, main.knots[0])
    if (main.pts.length < 3) throw Error('Для контура нужны три узла.')
  }
  return { ...main, closed }
}
export function simplifyCollinearPath(path: Path): Path {
  const pts = path.pts.slice()
  const knots = path.knots.slice()
  const cosTol = Math.cos((0.5 * Math.PI) / 180)
  const minPts = path.closed ? 3 : 2
  let changed = true
  while (changed && pts.length > minPts) {
    changed = false
    const n = pts.length
    const start = path.closed ? 0 : 1
    const end = path.closed ? n : n - 1
    for (let i = start; i < end; i++) {
      const prev = (i - 1 + n) % n
      const next = (i + 1) % n
      const k = knots[i],
        kp = knots[prev],
        kn = knots[next]
      if (k.in || k.out || k.cut || kp.out || kn.in) continue
      const d1 = vec(pts[i]).sub(vec(pts[prev]))
      const d2 = vec(pts[next]).sub(vec(pts[i]))
      if (d1.length() < 1e-6 || d2.length() < 1e-6) continue
      if (d1.normalize().dot(d2.normalize()) >= cosTol) {
        pts.splice(i, 1)
        knots.splice(i, 1)
        changed = true
        break
      }
    }
  }
  return { pts, knots, closed: path.closed }
}

export type CornerMode = 'fillet' | 'chamfer' | 'cut'

export type CornerFilletInfo = {
  cornerDeg: number
  minRadius: number
  maxRadius: number
  defaultRadius: number
  resetSmooth: boolean
}

export type CornerChamferInfo = {
  cornerDeg: number
  minSetback: number
  maxSetback: number
  defaultSetback: number
  resetSmooth: boolean
}

export type CornerTipCutInfo = {
  cornerDeg: number
  minDepth: number
  maxDepth: number
  defaultDepth: number
  tipOffset: number
  currentDepth?: number
  currentCap?: boolean
  resetSmooth: boolean
}

export type CornerCutPlane = {
  origin: Vector3
  normal: Vector3
  offset: number
  depth: number
  sMax: number
  sMin: number
  cap: boolean
  prevIdx: number
  nextIdx: number
}

export function sameTubeProfile(a: Part, b: Part): boolean {
  return (
    a.round === b.round &&
    a.t === b.t &&
    a.w === b.w &&
    (a.round || a.h === b.h) &&
    a.route === b.route
  )
}

function frameAtNode(part: Part, index: number): { u: Vector3; v: Vector3 } {
  const spans = segments(part)
  let prev = vec(spans[0][1]).sub(vec(spans[0][0])).normalize()
  const frame = sideAxes(part, prev)
  const transport = (axis: Vector3) => {
    if (axis.lengthSq() < 1e-12) return
    const q = new Quaternion().setFromUnitVectors(prev, axis)
    frame.u.applyQuaternion(q).normalize()
    frame.v.applyQuaternion(q).normalize()
    prev = axis.clone()
  }
  for (let s = 0; s < index; s++) {
    const pts = spans[s]
    if (pts.length === 2) {
      transport(vec(pts[1]).sub(vec(pts[0])).normalize())
    } else {
      const c = bezier(pts)
      transport(vec(pts[1]).sub(vec(pts[0])).normalize())
      const steps = 16
      for (let i = 1; i < steps; i++) transport(c.getTangent(i / steps).normalize())
      transport(vec(pts[3]).sub(vec(pts[2])).normalize())
    }
  }
  return { u: frame.u.clone(), v: frame.v.clone() }
}

function splitCubic(span: Coord[], t: number): [Coord[], Coord[]] {
  const [p0, p1, p2, p3] = span.map(vec)
  const p01 = p0.clone().lerp(p1, t)
  const p12 = p1.clone().lerp(p2, t)
  const p23 = p2.clone().lerp(p3, t)
  const p012 = p01.clone().lerp(p12, t)
  const p123 = p12.clone().lerp(p23, t)
  const p0123 = p012.clone().lerp(p123, t)
  return [
    [xyz(p0), xyz(p01), xyz(p012), xyz(p0123)],
    [xyz(p0123), xyz(p123), xyz(p23), xyz(p3)],
  ]
}

function paramAtArcLength(span: Coord[], dist: number, fromEnd: boolean): number {
  const c = bezier(span)
  const steps = 64
  const pts = c.getPoints(steps)
  const cum = [0]
  for (let i = 0; i < steps; i++) cum.push(cum[i] + pts[i].distanceTo(pts[i + 1]))
  const total = cum[steps]
  const target = fromEnd ? total - dist : dist
  if (target <= 0) return 0.02
  if (target >= total) return 0.98
  for (let i = 0; i < steps; i++) {
    if (cum[i + 1] >= target) {
      const segLen = cum[i + 1] - cum[i]
      const f = segLen > 1e-9 ? (target - cum[i]) / segLen : 0
      return Math.max(0.02, Math.min(0.98, (i + f) / steps))
    }
  }
  return 0.5
}

function cornerGeometry(part: Part, index: number) {
  const n = part.pts.length
  const spans = segments(part)
  const prevIdx = (index - 1 + n) % n
  const spanIn = spans[prevIdx]
  const spanOut = spans[index]
  const B = vec(part.pts[index])
  const rawIn = spanIn.length === 2 ? vec(spanIn[0]).sub(B) : vec(spanIn[2]).sub(B)
  const d1 = (rawIn.lengthSq() > 1e-12 ? rawIn : vec(spanIn[0]).sub(B)).normalize()
  const rawOut = spanOut.length === 2 ? vec(spanOut[1]).sub(B) : vec(spanOut[1]).sub(B)
  const d2 = (rawOut.lengthSq() > 1e-12 ? rawOut : vec(spanOut.at(-1)!).sub(B)).normalize()
  const alpha = Math.acos(Math.max(-1, Math.min(1, d1.dot(d2))))
  const theta = Math.PI - alpha
  return { n, spans, prevIdx, spanIn, spanOut, B, d1, d2, alpha, theta }
}

function cornerSetup(part: Part, index: number, keepCut = false) {
  if (!part.knots || part.pts.length < 3) return null
  if (!part.closed && (index <= 0 || index >= part.pts.length - 1)) return null
  if (index < 0 || index >= part.pts.length) return null

  let basePart = part
  let resetSmooth = false
  let geom = cornerGeometry(basePart, index)
  const minRad = (1 * Math.PI) / 180
  if (geom.theta < minRad && (part.knots[index].in || part.knots[index].out)) {
    basePart = {
      ...part,
      knots: part.knots.map((k, i) => (i === index ? (keepCut && k.cut ? { cut: { ...k.cut } } : {}) : k)),
    }
    resetSmooth = true
    geom = cornerGeometry(basePart, index)
  }
  if (geom.alpha < minRad || geom.theta < minRad) return null

  const { spanIn, spanOut, B, d1, d2 } = geom
  let rCross: number
  if (basePart.round) {
    rCross = basePart.w / 2
  } else {
    const refTang = index > 0 ? d1.clone().negate() : d2.clone()
    const radialSrc = index > 0 ? d2 : d1
    const perp = radialSrc.clone().addScaledVector(refTang, -radialSrc.dot(refTang))
    if (perp.lengthSq() > 1e-8) {
      const rad = perp.normalize()
      const { u, v } = frameAtNode(basePart, index)
      rCross = Math.abs(rad.dot(u)) * (basePart.w / 2) + Math.abs(rad.dot(v)) * (basePart.h / 2)
    } else {
      rCross = Math.hypot(basePart.w, basePart.h) / 2
    }
  }
  const lIn = spanIn.length === 2 ? vec(spanIn[0]).distanceTo(B) : lengthOf(spanIn)
  const lOut = spanOut.length === 2 ? vec(spanOut.at(-1)!).distanceTo(B) : lengthOf(spanOut)
  const maxDIn = spanIn.length === 2 ? Math.max(0, lIn - Math.max(1, lIn * 0.04)) : lIn * 0.85
  const maxDOut = spanOut.length === 2 ? Math.max(0, lOut - Math.max(1, lOut * 0.04)) : lOut * 0.85

  return { basePart, resetSmooth, geom, rCross, lIn, lOut, maxDIn, maxDOut }
}

function splitCornerLegs(basePart: Part, index: number, d: number) {
  const { n, prevIdx, spanIn, spanOut, B, d1, d2 } = cornerGeometry(basePart, index)
  const nextIdx = (index + 1) % n
  const pts = basePart.pts.slice()
  const knots = basePart.knots!.map((k) => ({ ...k }))

  let T1: Vector3
  let dirIn: Vector3
  let inHandle: Coord | undefined
  if (spanIn.length === 2) {
    T1 = B.clone().addScaledVector(d1, d)
    dirIn = d1.clone().negate()
  } else {
    const uSplit = paramAtArcLength(spanIn, d, true)
    const [left] = splitCubic(spanIn, uSplit)
    T1 = vec(left[3])
    knots[prevIdx] = { ...knots[prevIdx], out: xyz(vec(left[1]).sub(vec(left[0]))), split: true }
    inHandle = xyz(vec(left[2]).sub(T1))
    dirIn = T1.clone().sub(vec(left[2])).normalize()
  }

  let T2: Vector3
  let dirOut: Vector3
  let outHandle: Coord | undefined
  if (spanOut.length === 2) {
    T2 = B.clone().addScaledVector(d2, d)
    dirOut = d2.clone()
  } else {
    const uSplit = paramAtArcLength(spanOut, d, false)
    const [, right] = splitCubic(spanOut, uSplit)
    T2 = vec(right[0])
    outHandle = xyz(vec(right[1]).sub(T2))
    knots[nextIdx] = { ...knots[nextIdx], in: xyz(vec(right[2]).sub(vec(right[3]))), split: true }
    dirOut = vec(right[1]).sub(T2).normalize()
  }

  return { pts, knots, spanIn, spanOut, d1, d2, T1, T2, dirIn, dirOut, inHandle, outHandle }
}

export function cornerFilletInfo(part: Part, index: number): CornerFilletInfo | null {
  const setup = cornerSetup(part, index)
  if (!setup) return null
  const { basePart, resetSmooth, geom, rCross, maxDIn, maxDOut } = setup
  const { alpha, theta } = geom
  const tanHalf = Math.tan(theta / 2)
  const minRadius = Math.max(1, Math.ceil(rCross + 1))
  const maxRadius = Math.floor((Math.min(maxDIn, maxDOut) / tanHalf) * 2) / 2
  const ideal = basePart.route
    ? routeBendLimit(basePart.route, basePart.w)
    : Math.round(Math.max(basePart.w, basePart.h) * 2.5)
  const defaultRadius = Math.max(minRadius, Math.min(maxRadius, ideal))

  return {
    cornerDeg: (alpha * 180) / Math.PI,
    minRadius,
    maxRadius,
    defaultRadius,
    resetSmooth,
  }
}

export function cornerChamferInfo(part: Part, index: number): CornerChamferInfo | null {
  const setup = cornerSetup(part, index)
  if (!setup) return null
  const { basePart, resetSmooth, geom, rCross, maxDIn, maxDOut } = setup
  const { alpha, theta } = geom
  const sinHalfAlpha = Math.max(1e-4, Math.sin(alpha / 2))
  const minBridge = Math.max(2, basePart.t)
  const minByMiter = (2 * rCross * Math.tan(theta / 4) + minBridge) / (2 * sinHalfAlpha)
  const minByLength = 2 / (2 * sinHalfAlpha)
  const minSetback = Math.max(2, Math.ceil(Math.max(minByMiter, minByLength)))
  const maxSetback = Math.floor(Math.min(maxDIn, maxDOut) * 2) / 2
  const ideal = Math.round(Math.max(basePart.w, basePart.h) * 1.5)
  const defaultSetback = Math.max(minSetback, Math.min(maxSetback, ideal))

  return {
    cornerDeg: (alpha * 180) / Math.PI,
    minSetback,
    maxSetback,
    defaultSetback,
    resetSmooth,
  }
}

function cornerMiterBounds(part: Part, index: number, keepCut = false) {
  const setup = cornerSetup(part, index, keepCut)
  if (!setup) return null
  const { basePart, resetSmooth, geom, rCross, lIn, lOut } = setup
  const { prevIdx, B, d1, d2, alpha } = geom
  const outward = d1.clone().add(d2).negate().normalize()
  const outFrame = frameAtNode(basePart, index)
  const tIn = d1.clone().negate()
  if (index > 0) {
    const q = new Quaternion().setFromUnitVectors(tIn, d2)
    outFrame.u.applyQuaternion(q).normalize()
    outFrame.v.applyQuaternion(q).normalize()
  }
  const dot = d2.dot(tIn)
  const cutVec = tIn.clone().addScaledVector(d2, -dot).divideScalar(Math.max(1 + dot, 0.0001))
  const wVec = outward.clone().addScaledVector(cutVec, -outward.dot(d2))
  const sMax = basePart.round
    ? (basePart.w / 2) * Math.hypot(wVec.dot(outFrame.u), wVec.dot(outFrame.v))
    : Math.abs(wVec.dot(outFrame.u)) * (basePart.w / 2) + Math.abs(wVec.dot(outFrame.v)) * (basePart.h / 2)
  const sMin = -sMax
  const minBridge = Math.min(Math.max(basePart.t * 2 + 2, 4), Math.max(0.5, sMax - sMin) * 0.4)
  const spanLimit = -Math.min(lIn, lOut) * Math.cos(alpha / 2) + rCross * Math.sin(alpha / 2) + 2
  const minS = Math.max(sMin + minBridge, spanLimit)
  return { basePart, resetSmooth, prevIdx, B, outward, alpha, sMax, sMin, minS }
}

export function cornerTipCutInfo(part: Part, index: number): CornerTipCutInfo | null {
  const bounds = cornerMiterBounds(part, index, true)
  if (!bounds) return null
  const { resetSmooth, alpha, sMax, minS } = bounds
  const minDepth = 0.5
  const maxDepth = Math.floor((sMax - minS) * 2) / 2
  const ideal = Math.round(sMax * 0.75 * 2) / 2
  const defaultDepth = Math.max(minDepth, Math.min(maxDepth, ideal))
  const curCut = part.knots?.[index]?.cut
  return {
    cornerDeg: (alpha * 180) / Math.PI,
    minDepth,
    maxDepth,
    defaultDepth,
    tipOffset: sMax,
    currentDepth: curCut?.depth,
    currentCap: curCut?.cap,
    resetSmooth,
  }
}

export function cornerCutPlane(part: Part, index: number): CornerCutPlane | null {
  const cut = part.knots?.[index]?.cut
  if (!cut || !(cut.depth > 0)) return null
  const bounds = cornerMiterBounds(part, index, true)
  if (!bounds) return null
  const k = bounds.basePart.knots?.[index]
  if (k && !k.split && (k.in || k.out)) return null
  const { prevIdx, B, outward, sMax, sMin, minS } = bounds
  const maxAllowed = Math.max(0.1, sMax - minS)
  const depth = Math.max(0.1, Math.min(maxAllowed, cut.depth))
  return {
    origin: B,
    normal: outward,
    offset: sMax - depth,
    depth,
    sMax,
    sMin,
    cap: Boolean(cut.cap),
    prevIdx,
    nextIdx: index,
  }
}

function buildCornerRecord(
  part: Part,
  index: number,
  mode: CornerMode,
  value: number,
  count: number,
  cap?: boolean,
  cornerId?: string,
): CornerFeature[] {
  const n = part.pts.length
  const prevIdx = (index - 1 + n) % n
  const nextIdx = (index + 1) % n
  const k = part.knots![index]
  const { cut: _dropCut, ...restKnot } = k
  const prevK = part.knots![prevIdx]
  const nextK = part.knots![nextIdx]
  const addedNodes = count - 1
  const kept = (part.corners ?? [])
    .filter((c) => !(index >= c.start && index < c.start + c.count))
    .map((c) => (c.start > index ? { ...c, start: c.start + addedNodes } : c))
  const rec: CornerFeature = {
    id: cornerId ?? uid(),
    origin: [...part.pts[index]],
    start: index,
    count,
    mode,
    value,
    ...(cap ? { cap: true } : {}),
    ...(Object.keys(restKnot).length ? { origKnot: restKnot } : {}),
    ...(part.closed && index === 0 && !part.round && part.up ? { origUp: [...part.up] } : {}),
    ...(mode !== 'cut' && prevK.out ? { prevOut: [...prevK.out] } : {}),
    ...(mode !== 'cut' && prevK.split ? { prevSplit: true } : {}),
    ...(mode !== 'cut' && nextK.in ? { nextIn: [...nextK.in] } : {}),
    ...(mode !== 'cut' && nextK.split ? { nextSplit: true } : {}),
  }
  return [...kept, rec]
}

export function restoreCornerOnPart(
  part: Part,
  cornerId: string,
): { part: Part; nodeIndex: number; removedNodes: number; corner: CornerFeature } | null {
  if (!part.knots || !part.corners?.length) return null
  const c = part.corners.find((x) => x.id === cornerId)
  if (!c || c.start < 0 || c.start + c.count > part.pts.length) return null

  if (c.mode === 'cut') {
    const knots = part.knots.map((k, i) => {
      if (i !== c.start) return k
      if (c.origKnot) return { ...c.origKnot }
      const { cut: _dropCut, ...rest } = k
      return rest
    })
    const restCorners = part.corners.filter((x) => x.id !== c.id)
    return {
      part: { ...part, knots, corners: restCorners.length ? restCorners : undefined },
      nodeIndex: c.start,
      removedNodes: 0,
      corner: c,
    }
  }

  const n = part.pts.length
  const pts = part.pts.slice()
  const knots = part.knots.map((k) => ({ ...k }))
  const prevIdx = (c.start - 1 + n) % n
  const nextIdx = (c.start + c.count) % n

  const kp = { ...knots[prevIdx] }
  if (c.prevOut) kp.out = [...c.prevOut]
  else delete kp.out
  if (c.prevSplit) kp.split = true
  else delete kp.split
  knots[prevIdx] = kp

  const kn = { ...knots[nextIdx] }
  if (c.nextIn) kn.in = [...c.nextIn]
  else delete kn.in
  if (c.nextSplit) kn.split = true
  else delete kn.split
  knots[nextIdx] = kn

  pts.splice(c.start, c.count, [...c.origin])
  knots.splice(c.start, c.count, c.origKnot ? { ...c.origKnot } : {})
  const removedNodes = c.count - 1
  const restCorners = part.corners
    .filter((x) => x.id !== c.id)
    .map((x) => (x.start > c.start ? { ...x, start: x.start - removedNodes } : x))

  const nextPart: Part = {
    ...part,
    pts,
    knots,
    corners: restCorners.length ? restCorners : undefined,
  }
  if (c.start === 0 && part.closed && !part.round) {
    nextPart.up = c.origUp ? [...c.origUp] : undefined
  }
  return { part: nextPart, nodeIndex: c.start, removedNodes, corner: c }
}

export function shiftCornersOnInsert(corners: CornerFeature[] | undefined, insertAt: number): CornerFeature[] | undefined {
  if (!corners?.length) return undefined
  const next = corners
    .filter((c) => !(insertAt >= c.start && insertAt < c.start + c.count - 1))
    .map((c) => (c.start > insertAt ? { ...c, start: c.start + 1 } : c))
  return next.length ? next : undefined
}

export function shiftCornersOnRemove(corners: CornerFeature[] | undefined, removeAt: number): CornerFeature[] | undefined {
  if (!corners?.length) return undefined
  const next = corners
    .filter((c) => !(removeAt >= c.start && removeAt < c.start + c.count))
    .map((c) => (c.start > removeAt ? { ...c, start: c.start - 1 } : c))
  return next.length ? next : undefined
}

export function filletCorner(
  part: Part,
  index: number,
  radius: number,
  cornerId?: string,
): { path: Path; up?: Coord; addedNodes: number; corners: CornerFeature[] } {
  const info = cornerFilletInfo(part, index)
  if (!info) throw Error('Выберите внутренний угол контура')
  if (info.maxRadius < info.minRadius) throw Error('Стороны угла слишком короткие для скругления')
  if (!Number.isFinite(radius) || radius < info.minRadius - 1e-6 || radius > info.maxRadius + 1e-6)
    throw Error('Радиус скругления вне допустимого диапазона')

  const basePart = info.resetSmooth
    ? { ...part, knots: part.knots!.map((k, i) => (i === index ? {} : k)) }
    : part
  const { B, d1, d2, alpha, theta } = cornerGeometry(basePart, index)
  const d = radius * Math.tan(theta / 2)
  const { pts, knots, spanIn, spanOut, T1, T2, dirIn, dirOut, inHandle, outHandle } = splitCornerLegs(
    basePart,
    index,
    d,
  )

  let newPts: Coord[]
  let newKnots: Knot[]
  if (spanIn.length === 2 && spanOut.length === 2 && theta > (110 * Math.PI) / 180) {
    const bisector = d1.clone().add(d2).normalize()
    const centerPt = B.clone().addScaledVector(bisector, radius / Math.sin(alpha / 2))
    const M = centerPt.clone().addScaledVector(bisector, -radius)
    const tM = dirIn.clone().add(dirOut).normalize()
    const kHalf = (4 / 3) * radius * Math.tan(theta / 8)
    newPts = [xyz(T1), xyz(M), xyz(T2)]
    newKnots = [
      { ...(inHandle ? { in: inHandle } : {}), out: xyz(dirIn.clone().multiplyScalar(kHalf)), split: true },
      { in: xyz(tM.clone().multiplyScalar(-kHalf)), out: xyz(tM.clone().multiplyScalar(kHalf)) },
      { in: xyz(dirOut.clone().multiplyScalar(-kHalf)), ...(outHandle ? { out: outHandle } : {}), split: true },
    ]
  } else {
    let k: number
    if (spanIn.length === 2 && spanOut.length === 2) {
      k = (4 / 3) * radius * Math.tan(theta / 4)
    } else {
      const effTheta = Math.acos(Math.max(-1, Math.min(1, dirIn.dot(dirOut))))
      const cLen = T1.distanceTo(T2)
      k =
        effTheta > 1e-3
          ? Math.min((4 / 3) * (cLen / (2 * Math.sin(effTheta / 2))) * Math.tan(effTheta / 4), cLen * 0.65)
          : cLen / 3
    }
    newPts = [xyz(T1), xyz(T2)]
    newKnots = [
      { ...(inHandle ? { in: inHandle } : {}), out: xyz(dirIn.clone().multiplyScalar(k)), split: true },
      { in: xyz(dirOut.clone().multiplyScalar(-k)), ...(outHandle ? { out: outHandle } : {}), split: true },
    ]
  }

  pts.splice(index, 1, ...newPts)
  knots.splice(index, 1, ...newKnots)
  const up =
    basePart.closed && index === 0 && !basePart.round
      ? xyz(sideAxes(basePart).v.applyQuaternion(new Quaternion().setFromUnitVectors(d2, dirIn)))
      : undefined
  const corners = buildCornerRecord(part, index, 'fillet', radius, newPts.length, undefined, cornerId)

  return {
    path: { pts, knots, closed: basePart.closed },
    up,
    addedNodes: newPts.length - 1,
    corners,
  }
}

export function chamferCorner(
  part: Part,
  index: number,
  setback: number,
  cornerId?: string,
): { path: Path; up?: Coord; addedNodes: number; chamferLength: number; corners: CornerFeature[] } {
  const info = cornerChamferInfo(part, index)
  if (!info) throw Error('Выберите внутренний угол контура')
  if (info.maxSetback < info.minSetback) throw Error('Стороны угла слишком короткие для фаски')
  if (!Number.isFinite(setback) || setback < info.minSetback - 1e-6 || setback > info.maxSetback + 1e-6)
    throw Error('Отступ фаски вне допустимого диапазона')

  const basePart = info.resetSmooth
    ? { ...part, knots: part.knots!.map((k, i) => (i === index ? {} : k)) }
    : part
  const { pts, knots, d2, T1, T2, inHandle, outHandle } = splitCornerLegs(basePart, index, setback)
  const chamferDir = T2.clone().sub(T1).normalize()

  const newPts: Coord[] = [xyz(T1), xyz(T2)]
  const newKnots: Knot[] = [
    inHandle ? { in: inHandle, split: true } : {},
    outHandle ? { out: outHandle, split: true } : {},
  ]

  pts.splice(index, 1, ...newPts)
  knots.splice(index, 1, ...newKnots)
  const up =
    basePart.closed && index === 0 && !basePart.round
      ? xyz(sideAxes(basePart).v.applyQuaternion(new Quaternion().setFromUnitVectors(d2, chamferDir)))
      : undefined
  const corners = buildCornerRecord(part, index, 'chamfer', setback, newPts.length, undefined, cornerId)

  return {
    path: { pts, knots, closed: basePart.closed },
    up,
    addedNodes: 1,
    chamferLength: T1.distanceTo(T2),
    corners,
  }
}

export function cutCornerTip(
  part: Part,
  index: number,
  depth: number,
  cap = false,
  cornerId?: string,
): { path: Path; corners: CornerFeature[] } {
  const info = cornerTipCutInfo(part, index)
  if (!info) throw Error('Выберите внутренний угол контура')
  if (info.maxDepth < info.minDepth) throw Error('Стороны угла слишком короткие для обрезки выступа')
  if (!Number.isFinite(depth) || depth < info.minDepth - 1e-6 || depth > info.maxDepth + 1e-6)
    throw Error('Глубина обрезки вне допустимого диапазона')

  const knots = part.knots!.map((k, i) => {
    if (i !== index) return { ...k }
    const baseKnot: Knot = info.resetSmooth ? {} : { ...k }
    return { ...baseKnot, cut: { depth, ...(cap ? { cap: true } : {}) } }
  })
  const corners = buildCornerRecord(part, index, 'cut', depth, 1, cap, cornerId)
  return {
    path: { pts: part.pts.slice(), knots, closed: part.closed },
    corners,
  }
}

export function prepareCornerJoin(
  a: Part,
  b: Part,
  atPoint?: Coord,
): { joined: Part; nodeIndex: number; info: CornerFilletInfo } | null {
  if (a.closed || b.closed || a.hidden || b.hidden || !sameTubeProfile(a, b)) return null
  const aEnds = [a.pts[0], a.pts.at(-1)!]
  const bEnds = [b.pts[0], b.pts.at(-1)!]
  const matches: Coord[] = []
  for (const ea of aEnds) {
    if (atPoint && !near(ea, atPoint)) continue
    if (bEnds.some((eb) => near(ea, eb))) matches.push(ea)
  }
  if (matches.length !== 1) return null
  const sharedCoord = matches[0]
  try {
    const joinedPath = joinParts([a, b])
    const nodeIndex = joinedPath.pts.findIndex((pt) => near(pt, sharedCoord))
    if (nodeIndex < 0) return null
    const joined: Part = { ...a, ...joinedPath, mirror: undefined }
    const info = cornerFilletInfo(joined, nodeIndex)
    return info ? { joined, nodeIndex, info } : null
  } catch {
    return null
  }
}

export function findEndpointCornerPeer(
  parts: Part[],
  part: Part,
  endpointIndex: number,
): { peer: Part; joined: Part; nodeIndex: number; info: CornerFilletInfo } | null {
  if (part.closed || (endpointIndex !== 0 && endpointIndex !== part.pts.length - 1)) return null
  const pt = part.pts[endpointIndex]
  const matches = parts.filter(
    (other) =>
      other.id !== part.id &&
      !other.closed &&
      !other.hidden &&
      sameTubeProfile(part, other) &&
      (near(other.pts[0], pt) || near(other.pts.at(-1)!, pt)),
  )
  if (matches.length !== 1) return null
  const res = prepareCornerJoin(part, matches[0], pt)
  return res ? { peer: matches[0], ...res } : null
}

function splitSpanAtPlane(span: Coord[], axis: 0 | 1 | 2, plane: number, eps = 1e-4): number[] {
  if (span.length === 2) {
    const sa = span[0][axis] - plane
    const sb = span[1][axis] - plane
    if ((sa < -eps && sb > eps) || (sa > eps && sb < -eps)) {
      return [-sa / (sb - sa)]
    }
    return []
  }
  const [a, b, c, d] = span
  const evalAxis = (t: number) => {
    const u = 1 - t
    return u * u * u * a[axis] + 3 * u * u * t * b[axis] + 3 * u * t * t * c[axis] + t * t * t * d[axis] - plane
  }
  const roots: number[] = []
  const steps = 32
  for (let k = 0; k < steps; k++) {
    let t0 = k / steps
    let t1 = (k + 1) / steps
    let f0 = evalAxis(t0)
    let f1 = evalAxis(t1)
    if (k === 0 && Math.abs(f0) <= eps) continue
    if (k === steps - 1 && Math.abs(f1) <= eps) continue
    if (Math.abs(f0) <= eps && t0 > 1e-4 && t0 < 1 - 1e-4) {
      if (!roots.some((r) => Math.abs(r - t0) < 1e-4)) roots.push(t0)
      continue
    }
    if ((f0 < -eps && f1 > eps) || (f0 > eps && f1 < -eps)) {
      for (let it = 0; it < 48; it++) {
        const tm = (t0 + t1) / 2
        const fm = evalAxis(tm)
        if ((f0 < 0 && fm <= 0) || (f0 > 0 && fm >= 0)) {
          t0 = tm
          f0 = fm
        } else {
          t1 = tm
          f1 = fm
        }
      }
      const root = (t0 + t1) / 2
      if (root > 1e-4 && root < 1 - 1e-4 && !roots.some((r) => Math.abs(r - root) < 1e-4)) {
        roots.push(root)
      }
    }
  }
  return roots
}

/**
 * Splits a part that is already self-symmetric across `(axis, origin)` along the
 * symmetry plane into two linked mirror halves. Returns null if the part lies
 * flat in the plane, is asymmetric, or cannot be cleanly split at 1 (open) or 2
 * (closed) plane crossings.
 */
export function splitPartBySymmetry(
  part: Part,
  axis: 0 | 1 | 2,
  origin: Coord,
): { primary: Part; twin: Part } | null {
  if (part.mirror || part.hidden) return null
  // Only split parts that are already symmetric across this plane.
  if (mirrorPart(part, axis, origin) !== null) return null

  const plane = origin[axis]
  const eps = 1e-4
  const signed = (c: Coord) => c[axis] - plane
  const path = toPath(part)
  if (path.pts.every((pt) => Math.abs(signed(pt)) <= eps)) return null

  const lerpCoord = (p0: Coord, p1: Coord, t: number): Coord => [
    p0[0] + (p1[0] - p0[0]) * t,
    p0[1] + (p1[1] - p0[1]) * t,
    p0[2] + (p1[2] - p0[2]) * t,
  ]
  const deltaCoord = (to: Coord, from: Coord): Coord | undefined => {
    const dx = to[0] - from[0]
    const dy = to[1] - from[1]
    const dz = to[2] - from[2]
    return Math.hypot(dx, dy, dz) > 1e-6 ? [dx, dy, dz] : undefined
  }

  const spans = segments(path)
  const n = path.pts.length
  const outPts: Coord[] = [[...path.pts[0]]]
  const outKnots: Knot[] = [{ ...path.knots[0] }]

  for (let i = 0; i < spans.length; i++) {
    const j = (i + 1) % n
    const span = spans[i]
    const ts = splitSpanAtPlane(span, axis, plane, eps)
    const isClosingSpan = Boolean(path.closed) && i === spans.length - 1
    let endInHandle = path.knots[j].in

    if (ts.length > 0) {
      if (span.length === 2) {
        for (const t of ts) {
          const pt = lerpCoord(span[0], span[1], t)
          pt[axis] = plane
          outPts.push(pt)
          outKnots.push({})
        }
      } else {
        let cur = span
        let tPrev = 0
        for (const t of ts) {
          const u = (t - tPrev) / (1 - tPrev)
          tPrev = t
          const [a, b, c, d] = cur
          const ab = lerpCoord(a, b, u)
          const bc = lerpCoord(b, c, u)
          const cd = lerpCoord(c, d, u)
          const left = lerpCoord(ab, bc, u)
          const right = lerpCoord(bc, cd, u)
          const pt = lerpCoord(left, right, u)
          pt[axis] = plane

          const prevKnot = outKnots[outKnots.length - 1]
          outKnots[outKnots.length - 1] = {
            ...prevKnot,
            out: deltaCoord(ab, a),
            split: true,
          }
          outPts.push(pt)
          outKnots.push({
            in: deltaCoord(left, pt),
            out: deltaCoord(right, pt),
          })
          cur = [pt, right, cd, d]
        }
        endInHandle = deltaCoord(cur[2], cur[3])
        if (isClosingSpan) {
          outKnots[0] = {
            ...outKnots[0],
            in: endInHandle,
            split: true,
          }
        }
      }
    }

    if (!isClosingSpan) {
      const nextKnot: Knot = { ...path.knots[j] }
      if (ts.length > 0 && span.length === 4) {
        nextKnot.in = endInHandle
        nextKnot.split = true
      }
      outPts.push([...path.pts[j]])
      outKnots.push(nextKnot)
    }
  }

  for (const pt of outPts) {
    if (Math.abs(signed(pt)) <= eps) pt[axis] = plane
  }

  const expanded: Part = {
    ...part,
    pts: outPts,
    knots: outKnots,
    corners: undefined,
    mirror: undefined,
  }
  const planeIndices = expanded.pts
    .map((pt, idx) => (Math.abs(signed(pt)) <= eps ? idx : -1))
    .filter((idx) => idx >= 0)

  const sideSign = (pts: Coord[]): -1 | 0 | 1 => {
    let seen: -1 | 0 | 1 = 0
    for (const pt of pts) {
      const d = signed(pt)
      if (Math.abs(d) <= eps) continue
      const sign: -1 | 1 = d < 0 ? -1 : 1
      if (seen !== 0 && seen !== sign) return 0
      seen = sign
    }
    return seen
  }

  let primaryPath: Path | null = null
  if (!expanded.closed) {
    if (planeIndices.length !== 1) return null
    const mid = planeIndices[0]
    if (mid <= 0 || mid >= expanded.pts.length - 1) return null
    const [leftPath, rightPath] = splitPathAt(expanded, mid)
    const sLeft = sideSign(leftPath.pts)
    const sRight = sideSign(rightPath.pts)
    if (sLeft === 0 || sRight === 0 || sLeft !== -sRight) return null
    primaryPath = leftPath
  } else {
    if (planeIndices.length !== 2) return null
    const [c1, c2] = planeIndices
    const opened = openPathAt(expanded, c1)
    const openedPart: Part = { ...expanded, ...opened, closed: false }
    const [arc1, arc2] = splitPathAt(openedPart, c2 - c1)
    const s1 = sideSign(arc1.pts)
    const s2 = sideSign(arc2.pts)
    if (s1 === 0 || s2 === 0 || s1 !== -s2) return null
    primaryPath = s1 > 0 ? arc1 : arc2
  }

  const primary: Part = {
    ...part,
    ...primaryPath,
    closed: false,
    corners: undefined,
    mirror: undefined,
  }
  const twin = mirrorPart(primary, axis, origin)
  if (!twin || !validPart(primary) || !validPart(twin)) return null

  const linkOrigin: Coord = [...origin]
  primary.mirror = { peer: twin.id, axis, origin: linkOrigin }
  twin.mirror = { peer: primary.id, axis, origin: linkOrigin }
  return { primary, twin }
}

export function mirrorOrSplitParts(
  parts: Part[],
  targetIds: Set<string>,
  axis: 0 | 1 | 2,
  origin: Coord,
  refs?: {
    pins?: PinGroup[]
    links?: ObjectLink[]
    objects?: SceneObject[]
    joints?: JointRule[]
  },
): {
  parts: Part[]
  twins: Part[]
  splitPrimaries: Part[]
  splitCount: number
  pins?: PinGroup[]
  links?: ObjectLink[]
  objects?: SceneObject[]
  joints?: JointRule[]
} {
  const twins: Part[] = []
  const splitPrimaries: Part[] = []
  const linkUpdates = new Map<string, Part>()
  const splitMap = new Map<string, { orig: Part; primary: Part; twin: Part }>()

  for (const x of parts) {
    if (!targetIds.has(x.id)) continue
    const twin = mirrorPart(x, axis, origin)
    if (twin) {
      if (!x.mirror) {
        const linkOrigin: Coord = [...origin]
        linkUpdates.set(x.id, { ...x, mirror: { peer: twin.id, axis, origin: linkOrigin } })
        twin.mirror = { peer: x.id, axis, origin: linkOrigin }
      }
      twins.push(twin)
      continue
    }
    const split = splitPartBySymmetry(x, axis, origin)
    if (split) {
      linkUpdates.set(x.id, split.primary)
      splitPrimaries.push(split.primary)
      twins.push(split.twin)
      splitMap.set(x.id, { orig: x, ...split })
    }
  }

  const nextParts = [...parts.map((x) => linkUpdates.get(x.id) ?? x), ...twins]
  if (!splitMap.size) {
    return {
      parts: nextParts,
      twins,
      splitPrimaries,
      splitCount: 0,
      pins: refs?.pins,
      links: refs?.links,
      objects: refs?.objects,
      joints: refs?.joints,
    }
  }

  const matchCoord = (a: Coord, b: Coord) =>
    Math.abs(a[0] - b[0]) < 1e-3 && Math.abs(a[1] - b[1]) < 1e-3 && Math.abs(a[2] - b[2]) < 1e-3

  const mapNodeRefs = (partId: string, oldIndex: number) => {
    const entry = splitMap.get(partId)
    if (!entry) return [{ part: partId, index: oldIndex }]
    const oldCoord = entry.orig.pts[oldIndex]
    if (!oldCoord) return []
    const mapped: { part: string; index: number }[] = []
    entry.primary.pts.forEach((pt, idx) => {
      if (matchCoord(pt, oldCoord)) mapped.push({ part: entry.primary.id, index: idx })
    })
    entry.twin.pts.forEach((pt, idx) => {
      if (matchCoord(pt, oldCoord)) mapped.push({ part: entry.twin.id, index: idx })
    })
    return mapped
  }

  const nextPins = refs?.pins?.map((g) => ({
    ...g,
    nodes: g.nodes.flatMap((n) => mapNodeRefs(n.part, n.index)),
  }))

  const remapLinkNode = (node: ObjectLink['a']): ObjectLink['a'] => {
    if (node.kind !== 'part' || typeof node.node !== 'number') return node
    const mapped = mapNodeRefs(node.id, node.node)
    if (!mapped.length) return node
    return { kind: 'part', id: mapped[0].part, node: mapped[0].index }
  }
  const nextLinks = refs?.links?.map((l) => ({
    ...l,
    a: remapLinkNode(l.a),
    b: remapLinkNode(l.b),
  }))

  const expandPartIds = (ids: string[]) => {
    const out: string[] = []
    const seen = new Set<string>()
    for (const id of ids) {
      const entry = splitMap.get(id)
      const list = entry ? [entry.primary.id, entry.twin.id] : [id]
      for (const nextId of list) {
        if (seen.has(nextId)) continue
        seen.add(nextId)
        out.push(nextId)
      }
    }
    return out
  }

  const nextObjects = refs?.objects?.map((o) =>
    o.sourcePartIds?.some((id) => splitMap.has(id))
      ? { ...o, sourcePartIds: expandPartIds(o.sourcePartIds) }
      : o,
  )
  const nextJoints = refs?.joints?.map((r) =>
    r.ids?.some((id) => splitMap.has(id)) ? { ...r, ids: expandPartIds(r.ids) } : r,
  )

  return {
    parts: nextParts,
    twins,
    splitPrimaries,
    splitCount: splitMap.size,
    pins: nextPins,
    links: nextLinks,
    objects: nextObjects,
    joints: nextJoints,
  }
}
