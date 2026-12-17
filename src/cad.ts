import {
  makeBaseBox,
  makeCompound,
  makeCylinder,
  makeSphere,
  makePolygon,
  makeSolid,
  Vector,
  basicFaceExtrusion,
  draw,
  drawCircle,
  drawPolysides,
  drawRectangle,
  drawRoundedRectangle,
  makeCircle,
  makeThreePointArc,
  makeLine,
  makeBezierCurve,
  assembleWire,
  genericSweep,
  measureVolume,
  type Shape3D,
} from 'replicad'
import { Vector3 } from 'three'
import { type Part, type Coord, type SceneObject, sideAxes, vec, xyz, segments, partLength } from './model'
import { normalizeObjectParams } from './sceneObjects'
import { type Ends, type Trim, type Plan, endDirection } from './joints'

const empty: Ends = [{}, {}]
const sides = [0, 1] as const
const corners = [
  [1, 1],
  [-1, 1],
  [-1, -1],
  [1, -1],
]
function halfBlock(origin: Vector3, n: Vector3, size: number) {
  const u = n
    .clone()
    .cross(Math.abs(n.z) < 0.9 ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0))
    .normalize()
  const v = n.clone().cross(u)
  const face = makePolygon(
    corners.map(([a, b]) =>
      xyz(
        origin
          .clone()
          .addScaledVector(u, size * a)
          .addScaledVector(v, size * b),
      ),
    ),
  )
  return basicFaceExtrusion(face, new Vector(xyz(n.clone().multiplyScalar(-size))))
}
function extension(p: Part, trim: Trim, dir: Vector3, pad: number) {
  if (!trim.plane) return 0
  const c = vec(trim.plane).dot(dir)
  if (c < 0.001) throw Error('Слишком острый угол')
  const radius = (p.round ? p.w : Math.hypot(p.w, p.h)) / 2 + Math.abs(pad) * 2
  return (
    (radius * Math.sqrt(Math.max(0, 1 - c * c)) + Math.max(0, pad) + Math.max(0, -(trim.gap ?? 0) / 2)) / c +
    1
  )
}
function trimPlane(shape: Shape3D, p: Part, spans: Coord[][], ends: Ends, pad: number) {
  for (const i of sides) {
    const trim = ends[i]
    if (!trim.plane) continue
    const n = vec(trim.plane),
      o = vec(i ? p.pts.at(-1)! : p.pts[0])
    o.addScaledVector(n, (trim.gap ?? 0) / 2 - Math.max(0, pad))
    const size =
      extension(p, trim, endDirection(spans, i), pad) + Math.max(p.w, p.h, Math.abs(pad), trim.gap ?? 0) * 4
    shape = shape.cut(halfBlock(o, n, size), { simplify: false })
  }
  return shape
}
// Intersect each longitudinal edge with the end planes analytically.
// The six planar faces form a solid cutting envelope, without an inner bore.
function square(p: Part, ends: Ends, pad: number) {
  const { u, v } = sideAxes(p),
    d = vec(p.pts.at(-1)!).sub(vec(p.pts[0])).normalize()
  const rings = sides.map((i) => {
    const trim = ends[i],
      o = vec(i ? p.pts.at(-1)! : p.pts[0])
    const dir = i ? d.clone().negate() : d
    const n = trim.plane ? vec(trim.plane) : dir
    const shift = trim.plane
      ? (trim.gap ?? 0) / 2 - Math.max(0, pad)
      : pad < 0 && trim.cap
        ? p.t
        : -Math.max(0, pad)
    return corners.map(([x, y]) => {
      const r = u
        .clone()
        .multiplyScalar(x * (p.w / 2 + pad))
        .addScaledVector(v, y * (p.h / 2 + pad))
      return xyz(
        o
          .clone()
          .add(r)
          .addScaledVector(dir, (shift - r.dot(n)) / dir.dot(n)),
      )
    })
  })
  const [a, b] = rings
  const faces = [makePolygon([...a].reverse()), makePolygon(b)]
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    if (vec(b[i]).sub(vec(a[i])).dot(d) < 1e-5) throw Error('Труба слишком короткая')
    faces.push(makePolygon([a[i], a[j], b[j], b[i]]))
  }
  return makeSolid(faces)
}
function envelope(p: Part, ends: Ends, pad: number): Shape3D {
  const spans = segments(p)
  const straight = spans.length === 1 && spans[0].length === 2
  if (straight && !p.round) return square(p, ends, pad)
  const dirs = sides.map((i) => endDirection(spans, i))
  const extra = sides.map((i) =>
    ends[i].plane ? extension(p, ends[i], dirs[i], pad) : pad < 0 && ends[i].cap ? -p.t : Math.max(0, pad),
  )
  const o = vec(p.pts[0]).addScaledVector(dirs[0], -extra[0])
  if (straight) {
    const len = partLength(p) + extra[0] + extra[1]
    if (len <= 0) throw Error('Труба слишком короткая')
    const cylinder = makeCylinder(p.w / 2 + pad, len, xyz(o), xyz(dirs[0]))
    return trimPlane(cylinder, p, spans, ends, pad)
  }
  // On a curved end use a tangent runout before trimming the extended sweep.
  const pathPoints = spans.slice()
  if (p.closed) {
    extra[0] = extra[1] = 0
    o.copy(vec(p.pts[0]))
  }
  if (extra[0] > 0) pathPoints.unshift([xyz(o), p.pts[0]])
  if (extra[0] < 0) o.copy(vec(p.pts[0]))
  if (extra[1] > 0)
    pathPoints.push([p.pts.at(-1)!, xyz(vec(p.pts.at(-1)!).addScaledVector(dirs[1], -extra[1]))])
  const path = assembleWire(
    pathPoints.map((pts) => (pts.length === 2 ? makeLine(pts[0], pts[1]) : makeBezierCurve(pts))),
  )
  const { u, v } = sideAxes(p)
  const x = p.w / 2 + pad,
    y = p.h / 2 + pad
  const points = corners.map(([i, j]) =>
    xyz(
      o
        .clone()
        .addScaledVector(u, i * x)
        .addScaledVector(v, j * y),
    ),
  )
  const polar = (a: number) =>
    xyz(
      o
        .clone()
        .addScaledVector(u, x * Math.cos(a))
        .addScaledVector(v, x * Math.sin(a)),
    )
  const wire = assembleWire(
    p.round
      ? p.knots
        ? [0, Math.PI].map((a) => makeThreePointArc(polar(a), polar(a + Math.PI / 2), polar(a + Math.PI)))
        : [makeCircle(x, xyz(o), xyz(dirs[0]))]
      : points.map((a, i) => makeLine(a, points[(i + 1) % 4])),
  )
  let result = genericSweep(wire, path, p.knots ? { transitionMode: 'right' } : {})
  result = trimPlane(result, p, spans, ends, pad)
  for (const i of sides)
    if (extra[i] < 0) {
      const center = vec(i ? p.pts.at(-1)! : p.pts[0]).addScaledVector(dirs[i], -extra[i])
      result = result.cut(halfBlock(center, dirs[i], Math.max(p.w, p.h) * 2))
    }
  return result
}
function area(p: Part) {
  return p.round ? Math.PI * p.t * (p.w - p.t) : 2 * p.t * (p.w + p.h - 2 * p.t)
}
function largest(body: Shape3D) {
  const solids = body.solids
  if (!solids.length) throw Error('Подрезка удаляет деталь')
  if (solids.length === 1) return solids[0]
  // A corner cut can leave tiny detached chips. A larger split needs review.
  const sorted = solids
    .map((solid) => ({ solid, volume: measureVolume(solid) }))
    .sort((a, b) => b.volume - a.volume)
  if (sorted.slice(1).reduce((sum, s) => sum + s.volume, 0) > sorted[0].volume * 0.15)
    throw Error('Подрезка разделяет трубу на части. Проверьте угол и порядок деталей')
  return sorted[0].solid
}
export function builder(parts: Part[], plan: Plan) {
  const byId = new Map(parts.map((p) => [p.id, p]))
  const cache = new Map<string, Shape3D>()
  function outer(p: Part, pad: number) {
    const key = p.id + '|' + pad
    if (!cache.has(key)) cache.set(key, envelope(p, plan.ends.get(p.id) ?? empty, pad))
    return cache.get(key)!
  }
  return (p: Part) => {
    const ends = plan.ends.get(p.id) ?? empty
    const bore = envelope(p, ends, -p.t)
    let body: Shape3D = largest(outer(p, 0).cut(bore, { simplify: false }))
    const reference = area(p) * partLength(p)
    if (ends.every((e) => !e.cap && !e.plane) && !(Math.abs(measureVolume(body) / reference - 1) < 0.001))
      throw Error('Проверьте радиус изгиба')
    const done = new Set<string>()
    for (const end of ends)
      for (const id of end.cutters ?? []) {
        if (done.has(id)) continue
        done.add(id)
        const tool = outer(byId.get(id)!, end.gap ?? 0)
        const result = body.cut(tool, { simplify: false })
        body = largest(result)
      }
    if (!(measureVolume(body) > 1e-6)) throw Error('Некорректный объём')
    return body
  }
}

export function buildSceneObjectCad(obj: SceneObject): Shape3D {
  const p = normalizeObjectParams(obj.type, obj.params)
  let shape: Shape3D
  switch (obj.type) {
    case 'box': {
      shape = makeBaseBox(p.w, p.d, p.h).translate(0, 0, -p.h / 2)
      break
    }
    case 'cylinder': {
      const outer = makeCylinder(p.diameter / 2, p.height, [0, 0, -p.height / 2], [0, 0, 1])
      if (p.innerDiameter > 0) {
        const inner = makeCylinder(p.innerDiameter / 2, p.height + 2, [0, 0, -p.height / 2 - 1], [0, 0, 1])
        shape = outer.cut(inner, { simplify: false })
      } else {
        shape = outer
      }
      break
    }
    case 'torus': {
      const majorR = Math.max(0.5, (p.outerDiameter - p.tubeDiameter) / 2)
      shape = drawCircle(p.tubeDiameter / 2)
        .translate(majorR, 0)
        .sketchOnPlane('XZ')
        .revolve([0, 0, 1]) as Shape3D
      break
    }
    case 'sphere': {
      shape = makeSphere(p.diameter / 2)
      break
    }
    case 'cone': {
      const rBot = p.bottomDiameter / 2
      const rTop = p.topDiameter / 2
      const hz = p.height / 2
      let pen = draw([0, -hz])
      if (rBot > 0) pen = pen.lineTo([rBot, -hz])
      if (rTop > 0) pen = pen.lineTo([rTop, hz])
      shape = pen.lineTo([0, hz]).close().sketchOnPlane('XZ').revolve([0, 0, 1]) as Shape3D
      break
    }
    case 'capsule': {
      const r = p.diameter / 2
      const mid = Math.max(0, p.length - p.diameter)
      if (mid <= 1e-4) {
        shape = makeSphere(r)
      } else {
        const cyl = makeCylinder(r, mid, [0, 0, -mid / 2], [0, 0, 1])
        const top = makeSphere(r).translate(0, 0, mid / 2)
        const bot = makeSphere(r).translate(0, 0, -mid / 2)
        shape = cyl.fuse(top).fuse(bot)
      }
      break
    }
    case 'prism': {
      let d2 = drawPolysides(p.diameter / 2, Math.max(3, Math.round(p.sides)))
      if (p.innerDiameter > 0) d2 = d2.cut(drawCircle(p.innerDiameter / 2))
      shape = d2.sketchOnPlane('XY', -p.height / 2).extrude(p.height) as Shape3D
      break
    }
    case 'plate': {
      let d2 = p.cornerRadius > 0 ? drawRoundedRectangle(p.w, p.d, p.cornerRadius) : drawRectangle(p.w, p.d)
      if (p.holeDiameter > 0) d2 = d2.cut(drawCircle(p.holeDiameter / 2))
      shape = d2.sketchOnPlane('XY', -p.thickness / 2).extrude(p.thickness) as Shape3D
      break
    }
    case 'wheel': {
      const tire = makeCylinder(p.diameter / 2, p.width, [0, -p.width / 2, 0], [0, 1, 0]).cut(
        makeCylinder(p.rimDiameter / 2, p.width + 2, [0, -p.width / 2 - 1, 0], [0, 1, 0]),
        { simplify: false },
      )
      const rim = makeCylinder(p.rimDiameter / 2, p.width * 0.78, [0, -p.width * 0.39, 0], [0, 1, 0])
      const hubLen = Math.max(24, p.width * 0.42)
      const hub = makeCylinder(
        p.hubDiameter / 2,
        hubLen,
        [0, p.offset - hubLen / 2, 0],
        [0, 1, 0],
      )
      shape = makeCompound([tire, rim, hub]) as Shape3D
      break
    }
    case 'shock': {
      const hz = p.length / 2
      const eye1 = makeCylinder(p.eyeDiameter / 2, p.eyeWidth, [0, -p.eyeWidth / 2, hz], [0, 1, 0])
      const eye2 = makeCylinder(p.eyeDiameter / 2, p.eyeWidth, [0, -p.eyeWidth / 2, -hz], [0, 1, 0])
      const bodyLen = Math.max(20, p.length * 0.48)
      const body = makeCylinder(
        p.bodyDiameter / 2,
        bodyLen,
        [0, 0, hz - p.eyeDiameter * 0.42 - bodyLen],
        [0, 0, 1],
      )
      const rodLen = Math.max(20, p.length * 0.6)
      const rod = makeCylinder(
        p.rodDiameter / 2,
        rodLen,
        [0, 0, -hz + p.eyeDiameter * 0.42],
        [0, 0, 1],
      )
      const springLen = Math.max(12, p.length - Math.max(p.eyeDiameter * 1.8, p.length * 0.28))
      const springEnvelope = drawCircle((p.springDiameter + p.wireDiameter) / 2)
        .cut(drawCircle(Math.max(2, (p.springDiameter - p.wireDiameter) / 2)))
        .sketchOnPlane('XY', -springLen / 2)
        .extrude(springLen) as Shape3D
      shape = makeCompound([eye1, eye2, body, rod, springEnvelope]) as Shape3D
      break
    }
    case 'engine': {
      const baseH = Math.max(10, p.height * 0.05)
      const caseW = p.width * 0.66
      const caseL = p.length * 0.62
      const caseH = p.height * 0.42
      const caseZ = -p.height / 2 + baseH + caseH / 2
      const basePlate = makeBaseBox(p.length * 0.78, p.width * 0.74, baseH).translate(
        0,
        0,
        -p.height / 2,
      )
      const crankcase = makeBaseBox(caseL, caseW, caseH).translate(0, 0, caseZ - caseH / 2)
      const cylLen = p.height * 0.38
      const cylR = Math.min(p.length, p.width) * 0.22
      const cyl = makeCylinder(cylR, cylLen, [0, 0, 0], [0, 0, 1])
        .rotate(p.cylinderTilt, [0, 0, 0], [0, 1, 0])
        .translate(
          Math.sin((p.cylinderTilt * Math.PI) / 180) * (caseH * 0.4),
          0,
          caseZ + Math.cos((p.cylinderTilt * Math.PI) / 180) * (caseH * 0.4),
        )
      const shaft = makeCylinder(p.shaftDiameter / 2, p.shaftLength, [0, caseW / 2, caseZ], [0, 1, 0])
      shape = makeCompound([basePlate, crankcase, cyl, shaft]) as Shape3D
      break
    }
    case 'gearbox': {
      const caseW = p.width * 0.85
      if (p.centerDistance > 0) {
        const endD = Math.min(p.height, p.length - p.centerDistance)
        const hx = p.centerDistance / 2
        const bridge = makeBaseBox(p.centerDistance, caseW * 0.88, endD * 0.78).translate(
          0,
          0,
          -(endD * 0.78) / 2,
        )
        const d1 = makeCylinder(endD / 2, caseW, [-hx, -caseW / 2, 0], [0, 1, 0])
        const d2 = makeCylinder(endD / 2, caseW, [hx, -caseW / 2, 0], [0, 1, 0])
        const shaft = makeCylinder(p.shaftDiameter / 2, p.shaftLength, [hx, caseW / 2, 0], [0, 1, 0])
        shape = makeCompound([bridge, d1, d2, shaft]) as Shape3D
      } else {
        const box = makeBaseBox(p.length, caseW, p.height).translate(0, 0, -p.height / 2)
        const shaft = makeCylinder(p.shaftDiameter / 2, p.shaftLength, [0, caseW / 2, 0], [0, 1, 0])
        shape = makeCompound([box, shaft]) as Shape3D
      }
      break
    }
    case 'fuel_tank': {
      const tank = (
        p.cornerRadius > 0
          ? drawRoundedRectangle(p.length, p.width, p.cornerRadius)
          : drawRectangle(p.length, p.width)
      )
        .sketchOnPlane('XY', -p.height / 2)
        .extrude(p.height) as Shape3D
      const cap = makeCylinder(p.capDiameter / 2, p.capHeight, [0, 0, p.height / 2], [0, 0, 1])
      shape = makeCompound([tank, cap]) as Shape3D
      break
    }
    case 'steering': {
      const rack = makeCylinder(14, p.rackWidth, [0, -p.rackWidth / 2, 0], [0, 1, 0])
      const rad = (p.columnAngle * Math.PI) / 180
      const dx = Math.cos(rad),
        dz = Math.sin(rad)
      const col = makeCylinder(p.shaftDiameter / 2, p.shaftLength, [0, 0, 0], [dx, 0, dz])
      const wheelRim = drawCircle(13)
        .translate(Math.max(20, (p.wheelDiameter - 26) / 2), 0)
        .sketchOnPlane('XZ')
        .revolve([0, 0, 1])
        .rotate(90 - p.columnAngle, [0, 0, 0], [0, 1, 0])
        .translate(dx * p.shaftLength, 0, dz * p.shaftLength) as Shape3D
      shape = makeCompound([rack, col, wheelRim]) as Shape3D
      break
    }
    case 'cv_joint': {
      if (p.shaftLength <= 0) {
        const bell = makeCylinder(
          p.jointDiameter / 2,
          p.jointLength * 0.58,
          [0, -p.jointLength / 2, 0],
          [0, 1, 0],
        )
        const stub = makeCylinder(
          p.shaftDiameter / 2,
          p.jointLength * 0.55,
          [0, 0, 0],
          [0, 1, 0],
        )
        shape = makeCompound([bell, stub]) as Shape3D
      } else {
        const half = p.shaftLength / 2
        const bellLen = p.jointLength * 0.58
        const bar = makeCylinder(
          p.shaftDiameter / 2,
          p.shaftLength,
          [0, -half, 0],
          [0, 1, 0],
        )
        const inner = makeCylinder(p.jointDiameter / 2, bellLen, [0, -half, 0], [0, 1, 0])
        const outer = makeCylinder(p.jointDiameter / 2, bellLen, [0, half - bellLen, 0], [0, 1, 0])
        shape = makeCompound([bar, inner, outer]) as Shape3D
      }
      break
    }
    case 'seat': {
      const baseZ = -p.backHeight * 0.28
      const cushionL = p.depth * 0.92
      const cushion = makeBaseBox(cushionL, p.width, p.thickness).translate(0, 0, baseZ)
      const back = makeBaseBox(p.thickness, p.width * 0.76, p.backHeight)
        .translate(0, 0, 0)
        .rotate(p.reclineDeg, [0, 0, 0], [0, 1, 0])
        .translate(cushionL / 2 - p.thickness * 0.4, 0, baseZ + p.thickness * 0.6)
      shape = makeCompound([cushion, back]) as Shape3D
      break
    }
    case 'pedals': {
      const parts: Shape3D[] = [makeBaseBox(p.baseDepth, p.width, 6)]
      const count = Math.max(2, Math.min(3, Math.round(p.pedalsCount)))
      const ys = count === 2 ? [-p.width * 0.22, p.width * 0.24] : [-p.width * 0.3, 0, p.width * 0.3]
      for (const py of ys) {
        parts.push(
          makeBaseBox(16, 10, p.pedalHeight)
            .rotate(p.angleDeg, [0, 0, 0], [0, 1, 0])
            .translate(-p.baseDepth * 0.28, py, 32),
        )
      }
      if (p.masterCyl >= 1) {
        const brakeY = count === 2 ? -p.width * 0.22 : 0
        parts.push(makeCylinder(16, 110, [-p.baseDepth / 2 - 110, brakeY, 52], [1, 0, 0]))
      }
      shape = makeCompound(parts) as Shape3D
      break
    }
    case 'brake': {
      const r = p.discDiameter / 2
      const disc = drawCircle(r)
        .cut(drawCircle(p.boreDiameter / 2))
        .sketchOnPlane('XZ', -p.discThickness / 2)
        .extrude(p.discThickness) as Shape3D
      const calRad = (p.caliperAngle * Math.PI) / 180
      const calDist = r - p.caliperSize * 0.12
      const calY = Math.max(p.discThickness + 28, p.caliperSize * 0.68)
      const cal = makeBaseBox(p.caliperSize, calY, p.caliperSize * 0.65)
        .translate(0, 0, -(p.caliperSize * 0.65) / 2)
        .rotate(-p.caliperAngle + 90, [0, 0, 0], [0, 1, 0])
        .translate(Math.cos(calRad) * calDist, 0, Math.sin(calRad) * calDist)
      shape = makeCompound([disc, cal]) as Shape3D
      break
    }
    case 'battery': {
      const body = makeBaseBox(p.length, p.width, p.height)
      const posTerm = makeCylinder(10, p.terminalHeight, [-p.length * 0.34, p.width * 0.28, p.height], [0, 0, 1])
      const negTerm = makeCylinder(10, p.terminalHeight, [p.length * 0.34, p.width * 0.28, p.height], [0, 0, 1])
      shape = makeCompound([body, posTerm, negTerm]) as Shape3D
      break
    }
    case 'light': {
      const bodyW = p.style === 0 ? p.height : p.width
      const body =
        p.style === 0
          ? makeCylinder(p.height / 2, p.depth, [-p.depth / 2, 0, p.mountHeight + p.height / 2], [1, 0, 0])
          : makeBaseBox(p.depth, bodyW, p.height).translate(0, 0, p.mountHeight)
      const base = makeBaseBox(Math.min(34, p.depth * 0.65), Math.min(bodyW * 0.72, 90), Math.max(8, p.mountHeight))
      shape = makeCompound([body, base]) as Shape3D
      break
    }
    case 'bracket': {
      const hw = p.width / 2
      const boltZ = Math.max(p.height * 0.45, p.height - hw * 0.78)
      const plateSketch = () =>
        draw([-hw, 0])
          .lineTo([hw, 0])
          .lineTo([hw, boltZ])
          .threePointsArcTo([-hw, boltZ], [0, boltZ + hw])
          .close()
          .cut(drawCircle(p.holeDiameter / 2).translate(0, boltZ))
      if (p.gap <= 0.5) {
        shape = plateSketch().sketchOnPlane('XZ', -p.thickness / 2).extrude(p.thickness) as Shape3D
      } else {
        const totalW = p.gap + p.thickness * 2
        const basePlate = makeBaseBox(p.width, totalW, p.thickness)
        const ear1 = plateSketch()
          .sketchOnPlane('XZ', -(p.gap / 2 + p.thickness))
          .extrude(p.thickness)
          .translate(0, 0, p.thickness * 0.4) as Shape3D
        const ear2 = plateSketch()
          .sketchOnPlane('XZ', p.gap / 2)
          .extrude(p.thickness)
          .translate(0, 0, p.thickness * 0.4) as Shape3D
        shape = makeCompound([basePlate, ear1, ear2]) as Shape3D
      }
      break
    }
    case 'a_arm': {
      const sign = p.side === 1 ? -1 : 1
      const mode = Math.round(p.mode)
      const rTube = p.tubeDiameter / 2
      const pivotR = rTube * 1.28
      const outerW = Math.min(46, Math.max(28, p.pivotWidth * 0.24))
      const outerR = rTube * 1.18
      const xAttach = p.pivotWidth * 0.41
      const xOuter = outerW * 0.36
      const solids: Shape3D[] = []

      const cylBetween = (a: Coord, b: Coord, r: number) => {
        const dx = b[0] - a[0]
        const dy = b[1] - a[1]
        const dz = b[2] - a[2]
        const len = Math.max(1e-3, Math.hypot(dx, dy, dz))
        return makeCylinder(r, len, a, [dx / len, dy / len, dz / len])
      }

      if (mode === 0 || mode === 2) {
        solids.push(makeCylinder(pivotR, p.pivotWidth, [-p.pivotWidth / 2, 0, 0], [1, 0, 0]))
        for (const sx of [-1, 1]) {
          solids.push(cylBetween([sx * xAttach, 0, 0], [sx * xOuter, sign * p.reach, 0], rTube))
        }
        solids.push(makeCylinder(outerR, outerW, [-outerW / 2, sign * p.reach, 0], [1, 0, 0]))
        if (p.shockOffset > 0) {
          const syOff = Math.min(Math.max(p.shockOffset, rTube * 1.8), p.reach - outerR * 1.4)
          const t = syOff / p.reach
          const xSpan = xAttach * (1 - t) + xOuter * t
          solids.push(makeCylinder(rTube * 0.82, xSpan * 2, [-xSpan, sign * syOff, 0], [1, 0, 0]))
          solids.push(makeBaseBox(30, 28, 26).translate(0, sign * syOff, rTube * 0.85))
        }
      }

      if (mode === 1 || mode === 2) {
        const zUp = mode === 2 ? p.armSpacing : 0
        const uReach = p.upperReach
        const rUp = rTube * 0.9
        const upOuterW = outerW * 0.92
        solids.push(makeCylinder(pivotR * 0.92, p.pivotWidth, [-p.pivotWidth / 2, 0, zUp], [1, 0, 0]))
        for (const sx of [-1, 1]) {
          const elbow: Coord = [sx * xAttach * 0.72, sign * (uReach * 0.56), zUp]
          const tip: Coord = [sx * upOuterW * 0.44, sign * uReach, zUp]
          solids.push(cylBetween([sx * xAttach, 0, zUp], elbow, rUp))
          solids.push(cylBetween(elbow, tip, rUp))
        }
        solids.push(makeCylinder(outerR * 0.92, upOuterW, [-upOuterW / 2, sign * uReach, zUp], [1, 0, 0]))
      }

      if (mode === 2 && p.withHub >= 1) {
        const lowY = sign * p.reach
        const upY = sign * p.upperReach
        const zUp = p.armSpacing
        const spineR = Math.max(10, rTube * 0.58)
        const spineLow: Coord = [0, lowY + sign * (outerR + 4), 0]
        const spineUp: Coord = [0, upY + sign * (outerR + 4), zUp]
        solids.push(cylBetween(spineLow, spineUp, spineR))

        const armOrigin: Coord = [0, spineLow[1] * 0.64 + spineUp[1] * 0.36, zUp * 0.36]
        const armTip: Coord = [68, armOrigin[1] - sign * 16, armOrigin[2]]
        solids.push(cylBetween(armOrigin, armTip, 8.5))

        const hubOrigin: Coord = [0, spineLow[1] * 0.55 + spineUp[1] * 0.45, zUp * 0.45]
        const hubZ = hubOrigin[2]
        const spindleLen = Math.max(44, Math.abs(lowY - upY) * 0.55 + 34)
        const hubFaceY = hubOrigin[1] + sign * spindleLen
        solids.push(makeCylinder(15, spindleLen, hubOrigin, [0, sign, 0]))
        solids.push(makeCylinder(64, 10, [0, hubFaceY - sign * 5, hubZ], [0, sign, 0]))
      }

      shape = makeCompound(solids) as Shape3D
      break
    }
  }
  const [rx, ry, rz] = obj.rot
  if (Math.abs(rz) > 1e-9) shape = shape.rotate(rz, [0, 0, 0], [0, 0, 1])
  if (Math.abs(ry) > 1e-9) shape = shape.rotate(ry, [0, 0, 0], [0, 1, 0])
  if (Math.abs(rx) > 1e-9) shape = shape.rotate(rx, [0, 0, 0], [1, 0, 0])
  if (Math.abs(obj.pos[0]) > 1e-9 || Math.abs(obj.pos[1]) > 1e-9 || Math.abs(obj.pos[2]) > 1e-9) {
    shape = shape.translate(obj.pos[0], obj.pos[1], obj.pos[2])
  }
  return shape
}
