import * as T from 'three'
import type { CutMesh } from './joints'
import { bezier, segments, sideAxes, vec, type Coord, type Part, type SceneObject } from './model'
import { cornerCutPlane, type CornerCutPlane } from './pen'
import { buildSceneObjectMesh } from './sceneObjects'
import { buildRouteFittings, getRoutePreset } from './routes'

export type EndCutSpec = { plane?: Coord; gap?: number }
export type PieceEndCuts = { start?: EndCutSpec; end?: EndCutSpec }

function planeCutParams(axis: T.Vector3, isStart: boolean, spec?: EndCutSpec) {
  if (!spec?.plane) return null
  const nOut = vec(spec.plane).normalize()
  if (isStart ? nOut.dot(axis) > 0 : nOut.dot(axis) < 0) nOut.negate()
  const c = Math.max(0.05, isStart ? -nOut.dot(axis) : nOut.dot(axis))
  const gapHalf = (spec.gap ?? 0) / 2
  const originShift = (isStart ? 1 : -1) * (gapHalf / c)
  const cut = isStart
    ? nOut.clone().addScaledVector(axis, c).divideScalar(-c)
    : nOut.clone().addScaledVector(axis, -c).divideScalar(c)
  return { originShift, cut, nOut }
}

// Parallel-transport the section along each span. Both sides of a sharp
// corner share a cut in the bisector plane, but keep separate face normals.
function stations(p: Part, fine: boolean, endCuts?: PieceEndCuts) {
  const spans = segments(p).map((pts) => ({
    pts,
    curve: pts.length === 4 ? bezier(pts) : null,
    start: vec(pts[1]).sub(vec(pts[0])).normalize(),
    end: vec(pts.at(-1)!)
      .sub(vec(pts.at(-2)!))
      .normalize(),
  }))
  const radius = p.round ? p.w / 2 : Math.hypot(p.w, p.h) / 2
  function miter(axis: T.Vector3, other?: T.Vector3) {
    if (!other) return new T.Vector3()
    const dot = axis.dot(other)
    return other
      .clone()
      .addScaledVector(axis, -dot)
      .divideScalar(Math.max(1 + dot, 0.0001))
  }
  let previous = spans[0].start
  const frame = sideAxes(p, previous)
  let length = 0,
    last: T.Vector3 | undefined
  const rows: {
    origin: T.Vector3
    axis: T.Vector3
    u: T.Vector3
    v: T.Vector3
    cut: T.Vector3
    join: boolean
    length: number
    spanIdx: number
    curved: boolean
  }[] = []
  spans.forEach(({ pts, curve, start, end }, i) => {
    const before = spans[i - 1] ?? (p.closed ? spans.at(-1) : undefined)
    const after = spans[i + 1] ?? (p.closed ? spans[0] : undefined)
    const startOverride = !p.closed && i === 0 ? planeCutParams(start, true, endCuts?.start) : null
    const endOverride = !p.closed && i === spans.length - 1 ? planeCutParams(end, false, endCuts?.end) : null
    const a = startOverride ? startOverride.cut : miter(start, before?.end),
      b = endOverride ? endOverride.cut : miter(end, after?.start)
    const steps = curve ? (fine ? 256 : 48) : 1
    for (let j = 0; j <= steps; j++) {
      const t = j / steps
      let origin = curve ? curve.getPoint(t) : vec(pts[j])
      const axis = j === 0 ? start : j === steps ? end : curve!.getTangent(t)
      if (j === 0 && startOverride && startOverride.originShift !== 0) {
        origin = origin.clone().addScaledVector(axis, startOverride.originShift)
      } else if (j === steps && endOverride && endOverride.originShift !== 0) {
        origin = origin.clone().addScaledVector(axis, endOverride.originShift)
      }
      const q = new T.Quaternion().setFromUnitVectors(previous, axis)
      frame.u.applyQuaternion(q)
      frame.v.applyQuaternion(q)
      previous = axis
      if (last) length += origin.distanceTo(last)
      last = origin
      const padA = radius * a.length() + Math.abs(startOverride?.originShift ?? 0)
      const padB = radius * b.length() + Math.abs(endOverride?.originShift ?? 0)
      if (
        j > 0 &&
        j < steps &&
        (origin.distanceTo(vec(pts[0])) <= padA || origin.distanceTo(vec(pts.at(-1)!)) <= padB)
      )
        continue
      const cut = j === 0 ? a : j === steps ? b : new T.Vector3()
      rows.push({
        origin,
        axis,
        u: frame.u.clone(),
        v: frame.v.clone(),
        cut,
        join: j === 0 && i !== 0,
        length,
        spanIdx: i,
        curved: Boolean(curve),
      })
    }
  })
  if (p.closed) {
    const first = rows[0],
      last = rows.at(-1)!
    const u = last.u.clone().applyQuaternion(new T.Quaternion().setFromUnitVectors(last.axis, first.axis))
    const twist = Math.atan2(u.clone().cross(first.u).dot(first.axis), u.dot(first.u))
    for (const row of rows) {
      row.u.applyAxisAngle(row.axis, (twist * row.length) / length)
      row.v.applyAxisAngle(row.axis, (twist * row.length) / length)
    }
  }
  return rows
}

function sectionOffset(p: Part, u: T.Vector3, v: T.Vector3, i: number, n: number, inset: number) {
  const a = (i * 2 * Math.PI) / n
  return p.round
    ? u
        .clone()
        .multiplyScalar(Math.cos(a))
        .addScaledVector(v, Math.sin(a))
        .multiplyScalar(Math.max(0.1, p.w / 2 - inset))
    : u
        .clone()
        .multiplyScalar((i === 0 || i === 3 ? 1 : -1) * Math.max(0.1, p.w / 2 - inset))
        .addScaledVector(v, (i < 2 ? 1 : -1) * Math.max(0.1, p.h / 2 - inset))
}

type ClipTri = {
  spanIdx: number
  curved: boolean
  p0: T.Vector3
  p1: T.Vector3
  p2: T.Vector3
  n0: T.Vector3
  n1: T.Vector3
  n2: T.Vector3
}

function signedArea2D(pts: T.Vector2[]) {
  let area = 0
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % pts.length]
    area += a.x * b.y - b.x * a.y
  }
  return area * 0.5
}

function pointInPoly2D(pt: T.Vector2, poly: T.Vector2[]) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x,
      yi = poly[i].y
    const xj = poly[j].x,
      yj = poly[j].y
    if (yi > pt.y !== yj > pt.y && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-18) + xi) {
      inside = !inside
    }
  }
  return inside
}

function cleanLoop2D(pts: T.Vector2[]) {
  const out: T.Vector2[] = []
  for (const pt of pts) {
    if (!out.length || out[out.length - 1].distanceToSquared(pt) > 1e-8) out.push(pt)
  }
  if (out.length > 1 && out[0].distanceToSquared(out[out.length - 1]) <= 1e-8) out.pop()
  return out
}

function chainSegments2D(segs: [T.Vector2, T.Vector2][]) {
  const loops: T.Vector2[][] = []
  const used = new Uint8Array(segs.length)
  for (let i = 0; i < segs.length; i++) {
    if (used[i]) continue
    used[i] = 1
    const loop: T.Vector2[] = [segs[i][0].clone(), segs[i][1].clone()]
    while (true) {
      const tail = loop[loop.length - 1]
      if (loop.length >= 3 && tail.distanceToSquared(loop[0]) < 1e-4) {
        loop.pop()
        break
      }
      let bestIdx = -1
      let bestD2 = 1e-2
      for (let j = 0; j < segs.length; j++) {
        if (used[j]) continue
        const d2 = tail.distanceToSquared(segs[j][0])
        if (d2 < bestD2) {
          bestD2 = d2
          bestIdx = j
        }
      }
      if (bestIdx < 0) break
      used[bestIdx] = 1
      loop.push(segs[bestIdx][1].clone())
    }
    const cleaned = cleanLoop2D(loop)
    if (cleaned.length >= 3 && Math.abs(signedArea2D(cleaned)) > 1e-4) loops.push(cleaned)
  }
  return loops
}

function clipTrisAgainstPlane(
  tris: ClipTri[],
  cut: CornerCutPlane,
  offset: number,
  e1: T.Vector3,
  e2: T.Vector3,
  localLimitSq: number,
) {
  const kept: ClipTri[] = []
  const segs: [T.Vector2, T.Vector2][] = []
  const eps = 1e-5
  const to2D = (v: T.Vector3) => {
    const rel = v.clone().sub(cut.origin)
    return new T.Vector2(rel.dot(e1), rel.dot(e2))
  }
  const fVal = (v: T.Vector3) => v.clone().sub(cut.origin).dot(cut.normal) - offset
  const interp = (
    a: { p: T.Vector3; n: T.Vector3; f: number },
    b: { p: T.Vector3; n: T.Vector3; f: number },
  ) => {
    const denom = a.f - b.f
    const t = Math.abs(denom) > 1e-12 ? a.f / denom : 0.5
    return {
      p: a.p.clone().lerp(b.p, t),
      n: a.n.clone().lerp(b.n, t).normalize(),
      f: 0,
    }
  }

  for (const tri of tris) {
    if (tri.spanIdx !== cut.prevIdx && tri.spanIdx !== cut.nextIdx) {
      kept.push(tri)
      continue
    }
    if (tri.curved) {
      const c = tri.p0.clone().add(tri.p1).add(tri.p2).divideScalar(3)
      if (c.distanceToSquared(cut.origin) > localLimitSq) {
        kept.push(tri)
        continue
      }
    }
    const f0 = fVal(tri.p0),
      f1 = fVal(tri.p1),
      f2 = fVal(tri.p2)
    if (f0 <= eps && f1 <= eps && f2 <= eps) {
      kept.push(tri)
      continue
    }
    if (f0 >= -eps && f1 >= -eps && f2 >= -eps) {
      continue
    }
    const verts = [
      { p: tri.p0, n: tri.n0, f: f0 },
      { p: tri.p1, n: tri.n1, f: f1 },
      { p: tri.p2, n: tri.n2, f: f2 },
    ]
    const poly: { p: T.Vector3; n: T.Vector3; f: number }[] = []
    let pEnter: T.Vector3 | undefined
    let pExit: T.Vector3 | undefined
    for (let i = 0; i < 3; i++) {
      const A = verts[i],
        B = verts[(i + 1) % 3]
      const inA = A.f <= 0,
        inB = B.f <= 0
      if (inA && inB) {
        poly.push(B)
      } else if (inA && !inB) {
        const hit = interp(A, B)
        poly.push(hit)
        pExit = hit.p
      } else if (!inA && inB) {
        const hit = interp(A, B)
        poly.push(hit)
        poly.push(B)
        pEnter = hit.p
      }
    }
    if (poly.length >= 3) {
      kept.push({
        spanIdx: tri.spanIdx,
        curved: tri.curved,
        p0: poly[0].p,
        p1: poly[1].p,
        p2: poly[2].p,
        n0: poly[0].n,
        n1: poly[1].n,
        n2: poly[2].n,
      })
      if (poly.length === 4) {
        kept.push({
          spanIdx: tri.spanIdx,
          curved: tri.curved,
          p0: poly[0].p,
          p1: poly[2].p,
          p2: poly[3].p,
          n0: poly[0].n,
          n1: poly[2].n,
          n2: poly[3].n,
        })
      }
    }
    if (pEnter && pExit && pEnter.distanceToSquared(pExit) > 1e-10) {
      segs.push([to2D(pEnter), to2D(pExit)])
    }
  }
  return { kept, segs }
}

function buildClippedTubeGeometry(
  p: Part,
  positions: number[],
  normals: number[],
  outerIdx: { a: number; b: number; c: number; spanIdx: number; curved: boolean }[],
  innerIdx: { a: number; b: number; c: number; spanIdx: number; curved: boolean }[],
  cuts: CornerCutPlane[],
) {
  const toTris = (list: { a: number; b: number; c: number; spanIdx: number; curved: boolean }[]): ClipTri[] =>
    list.map(({ a, b, c, spanIdx, curved }) => ({
      spanIdx,
      curved,
      p0: new T.Vector3().fromArray(positions, a * 3),
      p1: new T.Vector3().fromArray(positions, b * 3),
      p2: new T.Vector3().fromArray(positions, c * 3),
      n0: new T.Vector3().fromArray(normals, a * 3),
      n1: new T.Vector3().fromArray(normals, b * 3),
      n2: new T.Vector3().fromArray(normals, c * 3),
    }))
  let outerTris = toTris(outerIdx)
  let innerTris = toTris(innerIdx)
  const capTris: ClipTri[] = []

  const emit2DLoops = (
    contour: T.Vector2[],
    holes: T.Vector2[][],
    cut: CornerCutPlane,
    planeOffset: number,
    e1: T.Vector3,
    e2: T.Vector3,
    flipNormal: boolean,
  ) => {
    const facePts = [contour, ...holes].flat()
    const tris2D = T.ShapeUtils.triangulateShape(contour, holes)
    const normal = flipNormal ? cut.normal.clone().negate() : cut.normal.clone()
    const to3D = (pt: T.Vector2) =>
      cut.origin.clone().addScaledVector(cut.normal, planeOffset).addScaledVector(e1, pt.x).addScaledVector(e2, pt.y)
    for (const [ia, ib, ic] of tris2D) {
      const va = to3D(facePts[ia]),
        vb = to3D(facePts[ib]),
        vc = to3D(facePts[ic])
      capTris.push({
        spanIdx: -1,
        curved: false,
        p0: va,
        p1: flipNormal ? vc : vb,
        p2: flipNormal ? vb : vc,
        n0: normal,
        n1: normal,
        n2: normal,
      })
    }
  }

  for (const cut of cuts) {
    const ref = Math.abs(cut.normal.z) < 0.9 ? new T.Vector3(0, 0, 1) : new T.Vector3(1, 0, 0)
    const e1 = ref.clone().cross(cut.normal).normalize()
    const e2 = cut.normal.clone().cross(e1).normalize()
    const localLimit = Math.max(cut.sMax - cut.sMin, p.w, p.h) * 3.5
    const localLimitSq = localLimit * localLimit

    const outerRes = clipTrisAgainstPlane(outerTris, cut, cut.offset, e1, e2, localLimitSq)
    outerTris = outerRes.kept
    const outerLoops = chainSegments2D(outerRes.segs).map((l) => (signedArea2D(l) < 0 ? [...l].reverse() : l))

    if (cut.cap) {
      const innerRes = clipTrisAgainstPlane(innerTris, cut, cut.offset - p.t, e1, e2, localLimitSq)
      innerTris = innerRes.kept
      const innerLoops = chainSegments2D(innerRes.segs).map((l) => (signedArea2D(l) < 0 ? [...l].reverse() : l))
      for (const ol of outerLoops) emit2DLoops(ol, [], cut, cut.offset, e1, e2, false)
      for (const il of innerLoops) emit2DLoops(il, [], cut, cut.offset - p.t, e1, e2, true)
    } else {
      const innerRes = clipTrisAgainstPlane(innerTris, cut, cut.offset, e1, e2, localLimitSq)
      innerTris = innerRes.kept
      const holeLoops = chainSegments2D(innerRes.segs).map((l) => (signedArea2D(l) > 0 ? [...l].reverse() : l))
      for (const ol of outerLoops) {
        const holes = holeLoops.filter((h) => pointInPoly2D(h[0], ol))
        emit2DLoops(ol, holes, cut, cut.offset, e1, e2, false)
      }
    }
  }

  const all = [...outerTris, ...innerTris, ...capTris]
  const outPos = new Float32Array(all.length * 9)
  const outNorm = new Float32Array(all.length * 9)
  for (let i = 0; i < all.length; i++) {
    const t = all[i]
    const k = i * 9
    outPos[k] = t.p0.x
    outPos[k + 1] = t.p0.y
    outPos[k + 2] = t.p0.z
    outPos[k + 3] = t.p1.x
    outPos[k + 4] = t.p1.y
    outPos[k + 5] = t.p1.z
    outPos[k + 6] = t.p2.x
    outPos[k + 7] = t.p2.y
    outPos[k + 8] = t.p2.z
    outNorm[k] = t.n0.x
    outNorm[k + 1] = t.n0.y
    outNorm[k + 2] = t.n0.z
    outNorm[k + 3] = t.n1.x
    outNorm[k + 4] = t.n1.y
    outNorm[k + 5] = t.n1.z
    outNorm[k + 6] = t.n2.x
    outNorm[k + 7] = t.n2.y
    outNorm[k + 8] = t.n2.z
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(outPos, 3))
  g.setAttribute('normal', new T.BufferAttribute(outNorm, 3))
  return g
}

// A pair of rings per station with annular end faces. Transport the section
// along the path without introducing extra twist at inflection points.
export function tube(p: Part, fine = false, endCuts?: PieceEndCuts) {
  const cuts: CornerCutPlane[] = []
  if (!endCuts && p.knots) {
    for (let i = 0; i < p.pts.length; i++) {
      const c = cornerCutPlane(p, i)
      if (c) cuts.push(c)
    }
  }
  const positions: number[] = [],
    normals: number[] = [],
    index: number[] = []
  const outerTris: { a: number; b: number; c: number; spanIdx: number; curved: boolean }[] = []
  const innerTris: { a: number; b: number; c: number; spanIdx: number; curved: boolean }[] = []
  const rows = stations(p, fine, endCuts),
    steps = rows.length - 1
  const n = p.round ? (fine ? 128 : 40) : 4
  let { u, v } = rows[0]
  const corner = (i: number, inside: boolean) => sectionOffset(p, u, v, i, n, inside ? p.t : 0)
  function vertex(x: T.Vector3, normal: T.Vector3) {
    positions.push(x.x, x.y, x.z)
    normals.push(normal.x, normal.y, normal.z)
  }
  for (let s = 0; s <= steps; s++) {
    const { origin, axis, cut, join, spanIdx, curved } = rows[s]
    u = rows[s].u
    v = rows[s].v
    const position = (d: T.Vector3, k: number) =>
      join || (p.closed && s === steps)
        ? new T.Vector3().fromArray(positions, 3 * (join ? k - 4 * n : k - s * 4 * n))
        : origin.clone().add(d).addScaledVector(axis, -d.dot(cut))
    for (const inside of [false, true])
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n,
          k = positions.length / 3,
          old = k - 4 * n
        const x = corner(i, inside),
          y = corner(j, inside)
        const normal = y.clone().sub(x).cross(axis).normalize()
        const dir = inside ? -1 : 1
        vertex(position(x, k), (p.round ? x.normalize() : normal.clone()).multiplyScalar(dir))
        vertex(position(y, k + 1), (p.round ? y.normalize() : normal.clone()).multiplyScalar(dir))
        if (s && !join) {
          const quad = inside ? [old, k, old + 1, k, k + 1, old + 1] : [old, old + 1, k, k, old + 1, k + 1]
          if (cuts.length) {
            const list = inside ? innerTris : outerTris
            list.push(
              { a: quad[0], b: quad[1], c: quad[2], spanIdx, curved },
              { a: quad[3], b: quad[4], c: quad[5], spanIdx, curved },
            )
          } else {
            index.push(...quad)
          }
        }
      }
  }
  if (!p.closed)
    for (const end of [0, 1]) {
      const offset = end * steps * n * 4
      const endSpec = end ? endCuts?.end : endCuts?.start
      const override = endSpec ? planeCutParams(rows[end ? steps : 0].axis, !end, endSpec) : null
      const normal = override ? override.nOut : end ? rows[steps].axis : rows[0].axis.clone().negate()
      const endSpan = rows[end ? steps : 0].spanIdx
      const endCurved = rows[end ? steps : 0].curved
      for (let i = 0; i < n; i++) {
        const k = positions.length / 3,
          a = offset + 2 * i
        for (const idx of [a, a + 1, a + n * 2, a + n * 2 + 1])
          vertex(new T.Vector3().fromArray(positions, idx * 3), normal)
        const quad = end ? [k, k + 1, k + 2, k + 2, k + 1, k + 3] : [k, k + 2, k + 1, k + 2, k + 3, k + 1]
        if (cuts.length) {
          outerTris.push(
            { a: quad[0], b: quad[1], c: quad[2], spanIdx: endSpan, curved: endCurved },
            { a: quad[3], b: quad[4], c: quad[5], spanIdx: endSpan, curved: endCurved },
          )
        } else {
          index.push(...quad)
        }
      }
    }
  if (cuts.length) return buildClippedTubeGeometry(p, positions, normals, outerTris, innerTris, cuts)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  g.setIndex(index)
  return g
}

export function buildPieceCutHighlight(
  p: Part,
  endCuts: PieceEndCuts,
  opts: { start?: boolean; end?: boolean; color: string; fine?: boolean },
) {
  const group = new T.Group()
  const rows = stations(p, Boolean(opts.fine), endCuts)
  if (!rows.length) return group
  const n = p.round ? (opts.fine ? 64 : 40) : 4
  const ends = [
    ...(opts.start ? ([0] as const) : []),
    ...(opts.end ? ([1] as const) : []),
  ]
  for (const endIdx of ends) {
    const row = endIdx === 0 ? rows[0] : rows.at(-1)!
    const spec = endIdx === 0 ? endCuts.start : endCuts.end
    const override = planeCutParams(row.axis, endIdx === 0, spec)
    const nOut = override ? override.nOut : row.axis.clone().multiplyScalar(endIdx === 0 ? -1 : 1)
    const nudge = nOut.clone().multiplyScalar(0.14)
    const pointAt = (i: number, inset: number, expand = 0) => {
      const d = sectionOffset(p, row.u, row.v, i, n, inset - expand)
      return row.origin.clone().add(d).addScaledVector(row.axis, -d.dot(row.cut))
    }
    const outer = Array.from({ length: n }, (_, i) => pointAt(i, 0).add(nudge))
    const inner = Array.from({ length: n }, (_, i) => pointAt(i, p.t).add(nudge))
    const outline = Array.from({ length: n }, (_, i) => pointAt(i, 0, 0.35).add(nudge))

    // Solid annular cut face on the tube wall.
    const wallPos: number[] = []
    const wallIdx: number[] = []
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      const k = wallPos.length / 3
      for (const pt of [outer[i], outer[j], inner[j], inner[i]]) wallPos.push(pt.x, pt.y, pt.z)
      wallIdx.push(k, k + 1, k + 2, k, k + 2, k + 3)
    }
    const wallGeo = new T.BufferGeometry()
    wallGeo.setAttribute('position', new T.Float32BufferAttribute(wallPos, 3))
    wallGeo.setIndex(wallIdx)
    wallGeo.computeVertexNormals()
    const wallMesh = new T.Mesh(
      wallGeo,
      new T.MeshPhongMaterial({
        color: opts.color,
        emissive: opts.color,
        emissiveIntensity: 0.45,
        side: T.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    )
    wallMesh.renderOrder = 4
    group.add(wallMesh)

    // Translucent fill across the whole cut plane so slanted cuts remain clear from any view angle.
    const center = outer.reduce((acc, pt) => acc.add(pt), new T.Vector3()).divideScalar(n)
    const fillPos: number[] = [center.x, center.y, center.z]
    for (const pt of outer) fillPos.push(pt.x, pt.y, pt.z)
    const fillIdx: number[] = []
    for (let i = 0; i < n; i++) fillIdx.push(0, i + 1, ((i + 1) % n) + 1)
    const fillGeo = new T.BufferGeometry()
    fillGeo.setAttribute('position', new T.Float32BufferAttribute(fillPos, 3))
    fillGeo.setIndex(fillIdx)
    const fillMesh = new T.Mesh(
      fillGeo,
      new T.MeshBasicMaterial({
        color: opts.color,
        transparent: true,
        opacity: 0.34,
        side: T.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    )
    fillMesh.renderOrder = 5
    group.add(fillMesh)

    // Crisp outer cut-perimeter contour.
    const loopGeo = new T.BufferGeometry().setFromPoints(outline)
    const loop = new T.LineLoop(
      loopGeo,
      new T.LineBasicMaterial({ color: opts.color, transparent: true, opacity: 0.98 }),
    )
    loop.renderOrder = 6
    group.add(loop)
  }
  return group
}

export function buildNotchCutHighlight(
  cutMesh: CutMesh,
  origin: Coord,
  dirInto: T.Vector3,
  part: Part,
  deltaLen: number,
  centerLength: number,
  color: string,
) {
  const group = new T.Group()
  const o = vec(origin)
  const dir = dirInto.clone().normalize()
  const span = Math.max(part.w, part.h)
  const maxAlong = Math.min(centerLength * 0.48, Math.abs(deltaLen) + span * 1.5)
  const minAlong = -span * 0.5
  const maxDist = maxAlong + span

  const pos: number[] = []
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3(),
    centroid = new T.Vector3(),
    ab = new T.Vector3(),
    ac = new T.Vector3(),
    triN = new T.Vector3()
  const verts = cutMesh.vertices
  const tris = cutMesh.triangles

  for (let i = 0; i < tris.length; i += 3) {
    const i0 = tris[i] * 3,
      i1 = tris[i + 1] * 3,
      i2 = tris[i + 2] * 3
    a.set(verts[i0], verts[i0 + 1], verts[i0 + 2])
    b.set(verts[i1], verts[i1 + 1], verts[i1 + 2])
    c.set(verts[i2], verts[i2 + 1], verts[i2 + 2])
    centroid.copy(a).add(b).add(c).divideScalar(3)
    const s = centroid.clone().sub(o).dot(dir)
    if (s < minAlong || s > maxAlong || centroid.distanceTo(o) > maxDist) continue
    ab.subVectors(b, a)
    ac.subVectors(c, a)
    triN.crossVectors(ab, ac)
    if (triN.lengthSq() < 1e-12) continue
    triN.normalize()
    if (Math.abs(triN.dot(dir)) < 0.08) continue
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
  }

  if (!pos.length) return group
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.computeVertexNormals()
  const mesh = new T.Mesh(
    geo,
    new T.MeshPhongMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.45,
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  )
  mesh.renderOrder = 4
  group.add(mesh)

  const edges = new T.LineSegments(
    new T.EdgesGeometry(geo, 35),
    new T.LineBasicMaterial({ color, transparent: true, opacity: 0.98 }),
  )
  edges.renderOrder = 6
  group.add(edges)
  return group
}
export function cutGeometry(data: CutMesh) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(data.vertices, 3))
  g.setIndex(data.triangles)
  if (data.normals.length === data.vertices.length)
    g.setAttribute('normal', new T.Float32BufferAttribute(data.normals, 3))
  else g.computeVertexNormals()
  return g
}
export function member(p: Part, sel = false, cut?: CutMesh) {
  const preset = p.route ? getRoutePreset(p.route) : null
  const mat = preset
    ? new T.MeshStandardMaterial({
        color: p.color,
        roughness: preset.roughness,
        metalness: preset.metalness,
        side: T.DoubleSide,
        emissive: sel ? 0x141820 : 0,
      })
    : new T.MeshPhongMaterial({
        color: p.color,
        shininess: 27,
        specular: 0x555555,
        side: T.DoubleSide,
        emissive: sel ? 0x141820 : 0,
      })
  const m = new T.Mesh(cut ? cutGeometry(cut) : tube(p), mat)
  m.userData.id = p.id
  if (p.route) {
    m.add(buildRouteFittings(p, sel))
  }
  if (sel) {
    const pts = segments(p).flatMap((span) =>
      span.length === 2 ? span.map(vec) : bezier(span).getPoints(80),
    )
    const geometry = new T.BufferGeometry().setFromPoints(pts)
    const axis = new T.Line(
      geometry,
      new T.LineBasicMaterial({ color: 0x68f7ff, transparent: true, depthTest: false }),
    )
    axis.renderOrder = 8
    m.add(axis)
  }
  if (!p.round) {
    const edge = new T.LineSegments(
      new T.EdgesGeometry(m.geometry, 42),
      new T.LineBasicMaterial({
        color: sel ? 0xffffff : 0xfffaff,
        transparent: true,
        opacity: sel ? 0.64 : 0.22,
      }),
    )
    m.add(edge)
  }
  return m
}
export function lighting(scene: T.Scene) {
  const sky = new T.HemisphereLight(0xfffcf8, 0x8991ab, 1.35)
  sky.position.set(0, 0, 1)
  scene.add(sky)
  for (const [x, y, z, i] of [
    [-2, -3, 6, 2.25],
    [1, 4, 2, 2.35],
    [-5, 1, 1, 1.1],
    [2, 1, -2, 0.45],
  ]) {
    const light = new T.DirectionalLight(0xffffff, i)
    light.position.set(x, y, z)
    scene.add(light)
  }
}
export function release(o: T.Object3D) {
  o.traverse((child) => {
    if (child instanceof T.Mesh || child instanceof T.Line || child instanceof T.Points) {
      child.geometry.dispose()
      if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose())
      else child.material.dispose()
    }
  })
  o.clear()
}
export const iso = new T.Vector3(-0.72, -1, 0.58).normalize()
export function fit(camera: T.OrthographicCamera, obj: T.Object3D, margin: number) {
  const box = new T.Box3()
  camera.updateMatrixWorld()
  obj.updateMatrixWorld(true)
  const m = new T.Matrix4()
  obj.traverse((o) => {
    if (!(o instanceof T.Mesh || o instanceof T.Points)) return
    const attr = o.geometry.getAttribute('position'),
      v = new T.Vector3()
    m.multiplyMatrices(camera.matrixWorldInverse, o.matrixWorld)
    for (let i = 0; i < attr.count; i++)
      box.expandByPoint(v.fromBufferAttribute(attr, i).applyMatrix4(m))
  })
  const c = box.getCenter(new T.Vector3()),
    size = box.getSize(new T.Vector3())
  camera.position
    .copy(c.applyMatrix4(camera.matrixWorld))
    .addScaledVector(camera.getWorldDirection(new T.Vector3()), -10000)
  camera.zoom = Math.min((camera.right * 2) / (size.x || 1800), (camera.top * 2) / (size.y || 1000)) * margin
  camera.updateProjectionMatrix()
}
let previewRenderer: T.WebGLRenderer
export function preview(canvas: HTMLCanvasElement, parts: Part[], objects: SceneObject[] = []) {
  const width = canvas.width,
    height = canvas.height
  previewRenderer ??= new T.WebGLRenderer({ antialias: true, alpha: true })
  const r = previewRenderer
  r.setSize(width, height, false)
  const scene = new T.Scene()
  lighting(scene)
  const camera = new T.OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, 0.01, 50000)
  camera.up.set(0, 0, 1)
  camera.position.set(-5900, -10000, 5000)
  camera.lookAt(0, 0, 0)
  parts.filter((p) => !p.hidden).forEach((p) => scene.add(member(p)))
  objects.filter((o) => !o.hidden).forEach((o) => scene.add(buildSceneObjectMesh(o, false, {}, parts)))
  fit(camera, scene, 0.82)
  r.render(scene, camera)
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, width, height)
  ctx.drawImage(r.domElement, 0, 0)
  release(scene)
}
