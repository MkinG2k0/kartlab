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
import { Matrix4, Quaternion, Vector3 } from 'three'
import { type Part, type Coord, type SceneObject, sideAxes, vec, xyz, segments, partLength } from '@/entities/project'
import { cornerCutPlane } from '@/entities/project/geometry'
import { chainPath, sprocketProfile, axleProfile, driveError } from '@/entities/project/catalog'
import { lowerEye, steeringTip, wishboneKnuckleDims, wishboneStaticPose, type MovingGroup } from '@/entities/project/geometry'
import { armMountDepth, pivotBushingMateMetrics, pivotBushingMetrics, rearSwingarmLayout } from '@/entities/project/catalog'
import { normalizeObjectParams } from '@/entities/project/catalog'
import { customObjectJointRules, evaluateCustomObject } from '@/entities/project/catalog'
import { getCustomObjectDef } from '@/entities/project/catalog'
import { buildLongitudinalRibIntervals, resolveSkidPlateFrame } from '@/entities/project/geometry'
import { type Ends, type Trim, type Plan, endDirection, planJoints } from '@/entities/project/geometry'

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
function cutTipBlock(origin: Vector3, n: Vector3, lateral: number, depth: number) {
  const u = n
    .clone()
    .cross(Math.abs(n.z) < 0.9 ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0))
    .normalize()
  const v = n.clone().cross(u)
  const r = lateral / 2
  const face = makePolygon(
    corners.map(([a, b]) => xyz(origin.clone().addScaledVector(u, r * a).addScaledVector(v, r * b))),
  )
  return basicFaceExtrusion(face, new Vector(xyz(n.clone().multiplyScalar(depth))))
}
function trimCornerTips(shape: Shape3D, p: Part, pad: number) {
  if (!p.knots) return shape
  for (let i = 0; i < p.pts.length; i++) {
    const cut = cornerCutPlane(p, i)
    if (!cut) continue
    const planeOffset = pad < 0 && !cut.cap ? cut.offset : cut.offset + pad
    const origin = cut.origin.clone().addScaledVector(cut.normal, planeOffset)
    const lateral = Math.max(cut.sMax - cut.sMin, p.w, p.h) * 2 + Math.abs(pad) * 4 + 20
    const depth = Math.max(20, cut.sMax - planeOffset + Math.max(p.w, p.h) + Math.abs(pad) * 2 + 20)
    shape = shape.cut(cutTipBlock(origin, cut.normal, lateral, depth), { simplify: false })
  }
  return shape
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
  return trimCornerTips(result, p, pad)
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
    const hasCornerCut = Boolean(p.knots?.some((k) => k.cut))
    if (
      !hasCornerCut &&
      ends.every((e) => !e.cap && !e.plane) &&
      !(Math.abs(measureVolume(body) / reference - 1) < 0.001)
    )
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

function toothedDisk({ outline, holes }: ReturnType<typeof sprocketProfile>, thickness: number) {
  let path = draw(outline[0])
  for (const pt of outline.slice(1)) path = path.lineTo(pt)
  let profile = path.close()
  for (const [x, z, r] of holes) profile = profile.cut(drawCircle(r).translate(x, z))
  return profile.sketchOnPlane('XZ', -thickness / 2).extrude(thickness) as Shape3D
}

export function buildSceneObjectCad(obj: SceneObject, parts?: Part[]): Shape3D {
  const p = normalizeObjectParams(obj.type, obj.params)
  const cylBetween = (a: Coord, b: Coord, r: number) => {
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const dz = b[2] - a[2]
    const len = Math.max(1e-3, Math.hypot(dx, dy, dz))
    return makeCylinder(r, len, a, [dx / len, dy / len, dz / len])
  }
  const appendPivotBushingSolids = (
    solids: Shape3D[],
    center: Coord,
    bushingDiameter: number,
    bushingLength: number,
    mountStyle: number,
    mountDepth: number,
    earThickness = 5.5,
    boltDiameter?: number,
    sleeveWall = 0,
    mateStyle = 0,
    mateHeight = 64,
    mateWidth = 50,
    mateThickness = 8,
    mateOffset = 0,
    mateAngle = 0,
  ) => {
    const [cx, cy, cz] = center
    const m = pivotBushingMetrics(bushingDiameter, bushingLength, mountDepth, earThickness, boltDiameter, sleeveWall)
    if (m.sleeveWall > 0) {
      const housingOuter = makeCylinder(m.housingR, m.outerSleeveLen, [cx, cy - m.outerSleeveLen / 2, cz], [0, 1, 0])
      const housingBore = makeCylinder(m.bushR, m.outerSleeveLen + 2, [cx, cy - m.outerSleeveLen / 2 - 1, cz], [0, 1, 0])
      solids.push(
        housingOuter.cut(housingBore, { simplify: false }),
        makeCylinder(m.bushR, bushingLength, [cx, cy - bushingLength / 2, cz], [0, 1, 0]),
      )
    } else {
      solids.push(
        makeCylinder(m.bushR, m.outerSleeveLen, [cx, cy - m.outerSleeveLen / 2, cz], [0, 1, 0]),
        makeCylinder(m.bushR * 0.86, bushingLength, [cx, cy - bushingLength / 2, cz], [0, 1, 0]),
      )
    }
    solids.push(makeCylinder(m.sleeveR, m.innerSpan, [cx, cy - m.innerSpan / 2, cz], [0, 1, 0]))
    for (const side of [-1, 1]) {
      const fy = cy + side * (bushingLength / 2 - m.flangeThick / 2)
      solids.push(makeCylinder(m.flangeR, m.flangeThick, [cx, fy - m.flangeThick / 2, cz], [0, 1, 0]))
    }
    if (mountStyle >= 1) {
      const earLenX = m.earDepth + m.earHalfH
      const earMidX = cx - (m.earDepth - m.earHalfH) * 0.5
      for (const side of [-1, 1]) {
        solids.push(
          makeBaseBox(earLenX, m.earThick, m.earHalfH * 2).translate(earMidX, cy + side * m.earOffY, cz - m.earHalfH),
        )
      }
      if (mountStyle >= 2) {
        solids.push(
          makeBaseBox(m.plateThick, m.innerSpan + m.earThick * 2, m.earHalfH * 2).translate(
            cx - (m.earDepth + m.plateThick / 2),
            cy,
            cz - m.earHalfH,
          ),
        )
      }
      const boltLen = m.innerSpan + m.earThick * 2 + 20
      solids.push(makeCylinder(m.boltR, boltLen, [cx, cy - boltLen / 2, cz], [0, 1, 0]))
    }
    if (mateStyle >= 1) {
      const mm = pivotBushingMateMetrics(m, mateStyle, {
        height: mateHeight,
        width: mateWidth,
        thickness: mateThickness,
        offset: mateOffset,
      })
      if (mateStyle === 1) {
        if (mm.hasRibs) {
          for (const side of [-1, 1]) {
            solids.push(
              makeBaseBox(mm.ribLenX, mm.ribThick, mm.ribHeightZ)
                .translate(mm.ribMidX, side * mm.ribOffY, -mm.ribHeightZ / 2)
                .rotate(-mateAngle, [0, 0, 0], [0, 1, 0])
                .translate(cx, cy, cz),
            )
          }
        }
        solids.push(
          makeBaseBox(mm.thick, mm.widthY, mm.height)
            .translate(mm.padMidX, 0, -mm.height / 2)
            .rotate(-mateAngle, [0, 0, 0], [0, 1, 0])
            .translate(cx, cy, cz),
        )
      } else {
        solids.push(
          makeBaseBox(mm.lenX, mm.widthY, mm.thick)
            .translate(mm.midX, 0, -mm.thick / 2)
            .rotate(-mateAngle, [0, 0, 0], [0, 1, 0])
            .translate(cx, cy, cz),
        )
      }
    }
  }
  let shape: Shape3D
  switch (obj.type) {
    case 'custom': {
      const def = getCustomObjectDef(obj.customId)
      if (!def) throw Error('Шаблон пользовательского объекта не найден')
      const ev = evaluateCustomObject(def, obj.params, obj.color, obj.customMirrorFlip)
      const solids: Shape3D[] = []
      for (const item of ev.items) {
        solids.push(buildSceneObjectCad(item, ev.parts))
      }
      if (ev.parts.length) {
        const subPlan = planJoints(ev.parts, customObjectJointRules(def))
        const buildSubPart = builder(ev.parts, subPlan)
        for (const pt of ev.parts) {
          solids.push(buildSubPart(pt))
        }
      }
      if (!solids.length) throw Error('Пользовательский объект не содержит видимой геометрии')
      shape = (solids.length === 1 ? solids[0] : makeCompound(solids)) as Shape3D
      break
    }
    case 'sprocket': {
      const solids = [toothedDisk(sprocketProfile(p), p.thickness)]
      if (p.hubWidth > p.thickness) {
        const height = (p.hubWidth-p.thickness)/2
        for (const offset of [-p.hubWidth/2,p.thickness/2]) {
          solids.push(drawCircle(p.hubDiameter/2).cut(drawCircle(p.boreDiameter/2))
            .sketchOnPlane('XZ',offset).extrude(height) as Shape3D)
        }
      }
      shape = makeCompound(solids) as Shape3D
      break
    }
    case 'chain': {
      const error = driveError('chain',p)
      if (error) throw Error(error)
      const { length, count, sample } = chainPath(p)
      const solids: Shape3D[] = []
      const pinW = p.innerWidth+4*p.thickness+1.6
      const r = p.plateHeight/2
      const h = length/count/2
      const plate = draw([-h,-r]).lineTo([h,-r]).threePointsArcTo([h,r],[h+r,0])
        .lineTo([-h,r]).threePointsArcTo([-h,-r],[-h-r,0]).close()
        .sketchOnPlane('XZ',-p.thickness/2).extrude(p.thickness) as Shape3D
      const roller = drawCircle(p.rollerDiameter/2).cut(drawCircle(p.pinDiameter/2))
        .sketchOnPlane('XZ',-p.innerWidth/2).extrude(p.innerWidth) as Shape3D
      for (let i=0; i<count; i++) {
        const a = sample(length*i/count)
        const b = sample(length*((i+1)%count)/count)
        const angle = -Math.atan2(b.z-a.z,b.x-a.x)*180/Math.PI
        solids.push(roller.clone().translate(a.x,0,a.z),
          makeCylinder(p.pinDiameter/2,pinW,[a.x,-pinW/2,a.z],[0,1,0]))
        for(const sign of [-1,1]){
          const y = sign*(p.innerWidth/2+(i%2+0.5)*p.thickness)
          solids.push(plate.clone().rotate(angle,[0,0,0],[0,1,0]).translate((a.x+b.x)/2,y,(a.z+b.z)/2))
        }
      }
      shape = makeCompound(solids) as Shape3D
      break
    }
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
      const shockParts: Shape3D[] = [eye1, eye2, body, rod, springEnvelope]
      if (p.mounts >= 1) {
        const addCadClevis = (zEye: number, dirSign: 1 | -1) => {
          const earThick = 5
          const earHalfH = Math.max(12, p.eyeDiameter * 0.58)
          const depth = Math.max(earHalfH + 4, 24)
          const innerGap = p.eyeWidth + 4
          const earOffY = innerGap / 2 + earThick / 2
          const zMid = zEye + dirSign * (depth * 0.5)
          const earH = depth + earHalfH
          for (const sy of [-1, 1]) {
            shockParts.push(
              makeBaseBox(earHalfH * 2, earThick, earH).translate(0, sy * earOffY, zMid - earH / 2),
            )
          }
          shockParts.push(
            makeBaseBox(earHalfH * 2, innerGap + earThick * 2, 5).translate(
              0,
              0,
              zEye + dirSign * (depth + 2.5) - 2.5,
            ),
            makeCylinder(
              Math.max(4, p.eyeDiameter * 0.24),
              innerGap + earThick * 2 + 12,
              [0, -(innerGap / 2 + earThick + 6), zEye],
              [0, 1, 0],
            ),
          )
        }
        if (p.mounts === 1 || p.mounts === 3) addCadClevis(hz, 1)
        if (p.mounts === 2 || p.mounts === 3) addCadClevis(-hz, -1)
      }
      shape = makeCompound(shockParts) as Shape3D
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
            .rotate(-p.angleDeg, [0, 0, 0], [0, 1, 0])
            .translate(p.baseDepth * 0.14, py, 32),
        )
      }
      if (p.masterCyl >= 1) {
        const brakeY = count === 2 ? -p.width * 0.22 : 0
        parts.push(makeCylinder(16, 110, [-p.baseDepth / 2 - 113, brakeY, 52], [1, 0, 0]))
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
      const staticPose = wishboneStaticPose(p)
      const transformCad = (shape: Shape3D, mat: Matrix4): Shape3D => {
        const pos = new Vector3()
        const quat = new Quaternion()
        const scl = new Vector3()
        mat.decompose(pos, quat, scl)
        if (quat.w < 0) quat.set(-quat.x, -quat.y, -quat.z, -quat.w)
        const w = Math.max(-1, Math.min(1, quat.w))
        const angle = 2 * Math.acos(w)
        const s = Math.sqrt(Math.max(0, 1 - w * w))
        let out = shape
        if (s > 1e-7 && angle > 1e-7) {
          out = out.rotate((angle * 180) / Math.PI, [0, 0, 0], [quat.x / s, quat.y / s, quat.z / s])
        }
        if (pos.lengthSq() > 1e-12) out = out.translate(pos.x, pos.y, pos.z)
        return out
      }
      const pushMoving = (group: MovingGroup, shape: Shape3D) => {
        const mat = staticPose?.[group]
        solids.push(mat ? transformCad(shape, mat) : shape)
      }
      const upperBaseY = mode === 2 ? sign * (p.upperMountOffsetY ?? 0) : 0
      const addCadPivotMount = (cy: number, cz: number, sleeveLen: number, sleeveR: number, upper: boolean) => {
        if (p.frameMounts < 1) return
        const tabThick = 5
        const halfH = Math.max(14, sleeveR * 1.12)
        const depth = armMountDepth(p, upper)
        const innerSpan = sleeveLen + 6
        const earOffX = innerSpan / 2 + tabThick / 2
        const earLenY = depth + halfH
        const earMidY = cy - sign * (depth - halfH) * 0.5
        for (const sx of [-1, 1]) {
          solids.push(makeBaseBox(tabThick, earLenY, halfH * 2).translate(sx * earOffX, earMidY, cz - halfH))
        }
        if (p.frameMounts >= 2) {
          solids.push(
            makeBaseBox(innerSpan + tabThick * 2, 6, halfH * 2).translate(0, cy - sign * (depth + 3), cz - halfH),
          )
        }
        solids.push(
          makeCylinder(
            Math.max(4, rTube * 0.42),
            innerSpan + tabThick * 2 + 16,
            [-(innerSpan / 2 + tabThick + 8), cy, cz],
            [1, 0, 0],
          ),
        )
      }

      if (mode === 0 || mode === 2) {
        pushMoving('lower', makeCylinder(pivotR, p.pivotWidth, [-p.pivotWidth / 2, 0, 0], [1, 0, 0]))
        addCadPivotMount(0, 0, p.pivotWidth, pivotR, false)
        for (const sx of [-1, 1]) {
          pushMoving('lower', cylBetween([sx * xAttach, 0, 0], [sx * xOuter, sign * p.reach, 0], rTube))
        }
        pushMoving('lower', makeCylinder(outerR, outerW, [-outerW / 2, sign * p.reach, 0], [1, 0, 0]))
        if (p.shockOffset > 0) {
          const eye = lowerEye(p)
          const syOff = Math.abs(eye.y)
          const t = syOff / p.reach
          const xSpan = xAttach * (1 - t) + xOuter * t
          pushMoving('lower', makeCylinder(rTube * 0.82, xSpan * 2, [-xSpan, sign * syOff, 0], [1, 0, 0]))
          pushMoving('lower', makeBaseBox(36, 28, 4).translate(0, eye.y, eye.z - 18))
          const bolt = makeCylinder(5, 42, [-21, eye.y, eye.z], [1, 0, 0])
          for (const sx of [-1, 1]) {
            pushMoving('lower', makeBaseBox(4, 28, 26).translate(sx * 16, eye.y, eye.z - 18).cut(bolt))
          }
          pushMoving('lower', bolt)
        }
      }

      if (mode === 1 || mode === 2) {
        const zUp = mode === 2 ? p.armSpacing : 0
        const uReach = p.upperReach
        const rUp = rTube * 0.9
        const upOuterW = outerW * 0.92
        pushMoving('upper', makeCylinder(pivotR * 0.92, p.pivotWidth, [-p.pivotWidth / 2, upperBaseY, zUp], [1, 0, 0]))
        addCadPivotMount(upperBaseY, zUp, p.pivotWidth, pivotR * 0.92, true)
        for (const sx of [-1, 1]) {
          const elbow: Coord = [sx * xAttach * 0.72, upperBaseY + sign * (uReach * 0.56), zUp]
          const tip: Coord = [sx * upOuterW * 0.44, upperBaseY + sign * uReach, zUp]
          pushMoving('upper', cylBetween([sx * xAttach, upperBaseY, zUp], elbow, rUp))
          pushMoving('upper', cylBetween(elbow, tip, rUp))
        }
        pushMoving('upper', makeCylinder(outerR * 0.92, upOuterW, [-upOuterW / 2, upperBaseY + sign * uReach, zUp], [1, 0, 0]))
      }

      if (mode === 2 && p.withHub >= 1) {
        const { kH, kDY } = wishboneKnuckleDims(p)
        const lowY = sign * p.reach
        const upY = lowY + sign * kDY
        const zUp = kH
        const spineR = Math.max(10, rTube * 0.58)
        const spineLow: Coord = [0, lowY + sign * (outerR + 4), 0]
        const spineUp: Coord = [0, upY + sign * (outerR + 4), zUp]
        pushMoving('upright', cylBetween(spineLow, spineUp, spineR))

        const armOrigin: Coord = [0, spineLow[1] * 0.64 + spineUp[1] * 0.36, zUp * 0.36]
        const armTip: Coord = steeringTip(p).toArray()
        pushMoving('upright', cylBetween(armOrigin, armTip, 8.5))

        const hubOrigin: Coord = [0, spineLow[1] * 0.55 + spineUp[1] * 0.45, zUp * 0.45]
        const hubZ = hubOrigin[2]
        const spindleLen = p.hubLength
        const hubFaceY = hubOrigin[1] + sign * spindleLen
        pushMoving('upright', makeCylinder(15, spindleLen, hubOrigin, [0, sign, 0]))
        pushMoving('upright', makeCylinder(64, 10, [0, hubFaceY - sign * 5, hubZ], [0, sign, 0]))
      }

      shape = makeCompound(solids) as Shape3D
      break
    }
    case 'rear_axle': {
      const shaftR = p.shaftDiameter / 2
      const solids: Shape3D[] = [
        makeCylinder(shaftR, p.length, [0, -p.length / 2, 0], [0, 1, 0]),
      ]
      // Sprocket + carrier hub
      const profile = axleProfile(p)
      solids.push(
        toothedDisk(profile, p.sprocketThickness).translate(0, p.sprocketPos, 0),
        makeCylinder(
          profile.carrierR,
          p.sprocketThickness + 22,
          [0, p.sprocketPos - (p.sprocketThickness + 22) / 2, 0],
          [0, 1, 0],
        ),
      )
      // Brake disc + hub hat + caliper
      const bRad = p.discDiameter / 2
      const bHubR = Math.min(bRad - 10, Math.max(shaftR + 8, bRad * 0.42))
      solids.push(
        makeCylinder(bRad, p.discThickness, [0, p.brakePos - p.discThickness / 2, 0], [0, 1, 0]),
        makeCylinder(
          bHubR,
          p.discThickness + 14,
          [0, p.brakePos - (p.discThickness + 14) / 2, 0],
          [0, 1, 0],
        ),
      )
      const calRad = (p.caliperAngle * Math.PI) / 180
      const calDist = bRad - p.caliperSize * 0.12
      const calY = Math.max(p.discThickness + 28, p.caliperSize * 0.68)
      solids.push(
        makeBaseBox(p.caliperSize, calY, p.caliperSize * 0.65)
          .translate(0, 0, -(p.caliperSize * 0.65) / 2)
          .rotate(-p.caliperAngle + 90, [0, 0, 0], [0, 1, 0])
          .translate(Math.cos(calRad) * calDist, p.brakePos, Math.sin(calRad) * calDist),
      )
      if (p.bearingSpan > 0) {
        const bOuterR = shaftR + 14
        for (const sy of [-1, 1]) {
          const by = sy * (p.bearingSpan / 2)
          solids.push(
            makeCylinder(bOuterR, 24, [0, by - 12, 0], [0, 1, 0]),
            makeBaseBox(bOuterR * 2.5, 28, 12)
              .translate(0, 0, -(bOuterR + 9))
              .rotate(p.bearingAngle, [0, 0, 0], [0, 1, 0])
              .translate(0, by, 0),
          )
        }
      }
      shape = makeCompound(solids) as Shape3D
      break
    }
    case 'pivot_bushing': {
      const solids: Shape3D[] = []
      appendPivotBushingSolids(
        solids,
        [0, 0, 0],
        p.bushingDiameter,
        p.bushingLength,
        p.mountStyle,
        p.mountDepth,
        p.earThickness,
        p.boltDiameter,
        p.sleeveWall,
        p.mateStyle,
        p.mateHeight,
        p.mateWidth,
        p.mateThickness,
        p.mateOffset,
        p.mateAngle,
      )
      shape = makeCompound(solids) as Shape3D
      break
    }
    case 'kart_pedal': {
      const side = p.mirror >= 1 ? -1 : 1
      const rad = (p.angleDeg * Math.PI) / 180
      const cosA = Math.cos(rad)
      const sinA = Math.sin(rad)
      const tiltPt = (lx: number, ly: number, lz: number): Coord => [
        lx * cosA - lz * sinA,
        ly,
        lx * sinA + lz * cosA,
      ]
      const thick = p.thickness
      const armW = p.armWidth
      const boltR = p.boltDiameter / 2
      const bossR = Math.max(armW * 0.54, boltR + 4.5)
      const bendZ = Math.max(bossR + 28, p.height - p.padHeight * 0.32)
      const padX = armW * 0.42
      const padCenterY = side * (p.offsetY + p.padWidth * 0.5)
      const boltOut = thick * 0.5 + 2
      const boltLen = p.boltLength

      const solids: Shape3D[] = [
        // Horizontal pivot bolt
        makeCylinder(
          boltR,
          boltLen,
          [0, side > 0 ? -boltOut : -(boltLen - boltOut), 0],
          [0, 1, 0],
        ),
        // Arm bar rotated by -angleDeg
        makeBaseBox(armW, thick, bendZ + bossR)
          .translate(0, 0, -bossR)
          .rotate(-p.angleDeg, [0, 0, 0], [0, 1, 0]),
        // Neck strut from top of arm to footpad
        cylBetween(
          tiltPt(0, 0, bendZ - 2),
          tiltPt(padX, side * (p.offsetY + 6), p.height - p.padHeight * 0.12),
          Math.max(4, Math.min(armW, thick * 1.4) * 0.5),
        ),
        // Footpad plate
        makeBaseBox(thick, p.padWidth, p.padHeight)
          .translate(padX, padCenterY, p.height - p.padHeight * 0.5)
          .rotate(-p.angleDeg, [0, 0, 0], [0, 1, 0]),
      ]
      if (p.withSpring >= 1) {
        const springR = boltR + 5.5
        const springStartY = side * (thick * 0.5 + 3)
        const springLen = Math.min(boltLen - boltOut - 14, 14)
        if (springLen > 4) {
          solids.push(
            makeCylinder(
              springR,
              springLen,
              [0, side > 0 ? springStartY : springStartY - springLen, 0],
              [0, 1, 0],
            ),
          )
        }
      }
      shape = makeCompound(solids) as Shape3D
      break
    }
    case 'rear_swingarm': {
      const l = rearSwingarmLayout(p)
      const {
        halfBushing,
        tubeR,
        frontCrossX,
        frontCrossHalfY,
        axleX,
        axlePosX,
        bearR,
        bearingDrop,
        rearClose,
        reinfCrossX,
        hasReinfCross,
        extraCrossX,
        hasExtraCross,
        extraCrossPt,
        sideArmPath,
        bushingBlockPath,
        pitchDeg,
        upX,
        upZ,
        beamAtX,
        axPt,
        axleZ,
      } = l
      const armR = Math.max(7, p.tubeSize * 0.48)
      const fPt = beamAtX(frontCrossX)
      const rcPt = beamAtX(reinfCrossX)
      const beamBox = (length: number, width: number, center: Coord) =>
        makeBaseBox(length, width, p.tubeSize)
          .translate(0, 0, -tubeR)
          .rotate(-pitchDeg, [0, 0, 0], [0, 1, 0])
          .translate(...center)
      const solids: Shape3D[] = [
        bushingBlockPath(1)
          ? beamBox(p.tubeSize, frontCrossHalfY * 2, [frontCrossX, 0, fPt.z])
          : cylBetween([frontCrossX, -frontCrossHalfY, fPt.z], [frontCrossX, frontCrossHalfY, fPt.z], armR),
      ]
      if (hasReinfCross) {
        solids.push(cylBetween([reinfCrossX, -rcPt.y, rcPt.z], [reinfCrossX, rcPt.y, rcPt.z], armR))
      }
      if (hasExtraCross) {
        solids.push(
          cylBetween([extraCrossX, -extraCrossPt.y, extraCrossPt.z], [extraCrossX, extraCrossPt.y, extraCrossPt.z], armR),
        )
      }
      for (const sy of [-1, 1]) {
        appendPivotBushingSolids(
          solids,
          [0, sy * halfBushing, 0],
          p.bushingDiameter,
          p.bushingLength,
          p.frameMounts,
          p.mountDepth,
        )
        const block = bushingBlockPath(sy)
        if (block) {
          const [a, b] = block.map(vec)
          solids.push(beamBox(a.distanceTo(b), p.tubeSize, xyz(a.lerp(b, 0.5))))
        }
        const path = sideArmPath(sy)
        for (let i = 1; i < path.length; i++) {
          solids.push(cylBetween(path[i - 1], path[i], armR))
        }
        const by = sy * axPt.y
        if (bearingDrop > 0) {
          const rPlate = bearR + 7
          const topHalfW = Math.max(rPlate + 8, p.tubeSize * 1.25)
          const plateH = Math.max(rPlate, bearingDrop - tubeR + rPlate)
          const saddle = makeBaseBox(topHalfW * 2 + 4, p.tubeSize + 4, 5)
            .translate(0, 0, -tubeR - 5)
            .rotate(-pitchDeg, [0, 0, 0], [0, 1, 0])
            .translate(axleX, by, axPt.z)
          const hanger = makeBaseBox(rPlate * 2, 8, plateH)
            .translate(0, 0, -rPlate)
            .rotate(-pitchDeg, [0, 0, 0], [0, 1, 0])
            .translate(axlePosX, by, axleZ)
          solids.push(
            saddle,
            hanger,
            makeCylinder(bearR + 4, 15, [axlePosX, by - 7.5, axleZ], [0, 1, 0]),
            makeCylinder(bearR * 0.8, 22, [axlePosX, by - 11, axleZ], [0, 1, 0]),
            makeCylinder(bearR * 0.54, 28, [axlePosX, by - 14, axleZ], [0, 1, 0]),
          )
        } else {
          solids.push(
            makeCylinder(bearR * 0.85, 24, [axleX, by - 12, axPt.z], [0, 1, 0]),
          )
        }
        if (p.trussStyle >= 1) {
          const trussDrop = p.tubeSize * 2.1
          const t0: Coord = [frontCrossX - upX * trussDrop, sy * fPt.y, fPt.z - upZ * trussDrop]
          solids.push(
            cylBetween(t0, [frontCrossX, sy * fPt.y, fPt.z], armR * 0.72),
            cylBetween(t0, [axleX - upX * (tubeR * 0.5), sy * axPt.y, axPt.z - upZ * (tubeR * 0.5)], armR * 0.72),
          )
        }
      }
      if (rearClose >= 1) {
        solids.push(cylBetween(sideArmPath(-1).at(-1)!, sideArmPath(1).at(-1)!, armR))
      }
      if (p.trussStyle >= 1) {
        const gX = hasReinfCross ? reinfCrossX : Math.max(frontCrossX + p.tubeSize * 1.5, axleX * 0.45)
        const gPt = beamAtX(gX)
        solids.push(
          cylBetween([frontCrossX, 0, fPt.z], [gX, gPt.y, gPt.z], armR * 0.65),
          cylBetween([frontCrossX, 0, fPt.z], [gX, -gPt.y, gPt.z], armR * 0.65),
        )
      }
      if (p.shockOffset > 0) {
        const sPt = beamAtX(p.shockOffset)
        const height = p.tubeSize * 1.25
        const boltOff = tubeR + height * 0.45
        for (const sy of [-1, 1]) {
          const y = sy * sPt.y
          const bolt = makeCylinder(
            5,
            44,
            [p.shockOffset + upX * boltOff, y - 22, sPt.z + upZ * boltOff],
            [0, 1, 0],
          )
          for (const side of [-1, 1]) {
            const ear = makeBaseBox(p.tubeSize * 1.05, 5, height)
              .translate(0, side * 16.5, tubeR)
              .rotate(-pitchDeg, [0, 0, 0], [0, 1, 0])
              .translate(p.shockOffset, y, sPt.z)
            solids.push(ear.cut(bolt))
          }
          solids.push(bolt)
        }
      }
      shape = makeCompound(solids) as Shape3D
      break
    }
    case 'skid_plate': {
      const frame = resolveSkidPlateFrame(obj, parts, true)
      const polyClean: [number, number][] = []
      for (const pt of frame.polygon) {
        const prev = polyClean.at(-1)
        if (!prev || Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) > 0.5) {
          polyClean.push([pt[0], pt[1]])
        }
      }
      while (
        polyClean.length > 2 &&
        Math.hypot(polyClean[0][0] - polyClean.at(-1)![0], polyClean[0][1] - polyClean.at(-1)![1]) <= 0.5
      ) {
        polyClean.pop()
      }
      const simplified: [number, number][] = []
      for (let i = 0; i < polyClean.length; i++) {
        const a = polyClean[(i - 1 + polyClean.length) % polyClean.length]
        const b = polyClean[i]
        const c = polyClean[(i + 1) % polyClean.length]
        const dx1 = b[0] - a[0]
        const dy1 = b[1] - a[1]
        const dx2 = c[0] - b[0]
        const dy2 = c[1] - b[1]
        const l1 = Math.hypot(dx1, dy1)
        const l2 = Math.hypot(dx2, dy2)
        if (l1 > 1e-4 && l2 > 1e-4) {
          const cross = Math.abs(dx1 * dy2 - dy1 * dx2) / (l1 * l2)
          const dot = (dx1 * dx2 + dy1 * dy2) / (l1 * l2)
          if (cross < 1e-4 && dot > 0 && polyClean.length - simplified.length > 3) continue
        }
        simplified.push(b)
      }
      const loop = simplified.length >= 3 ? simplified : polyClean
      let pen = draw(loop[0])
      for (let i = 1; i < loop.length; i++) pen = pen.lineTo(loop[i])
      let plateShape = pen.close().sketchOnPlane('XY', -p.thickness / 2).extrude(p.thickness) as Shape3D

      if (p.ribStyle === 2 && p.ribHeight > 0.1) {
        const ribSolids: Shape3D[] = [plateShape]
        const ribW = Math.min(p.ribPitch * 0.28, 12)
        const intervals = buildLongitudinalRibIntervals(frame.polygon, p.ribPitch, 16)
        for (const { y, x0, x1 } of intervals) {
          const len = x1 - x0
          if (len <= 4) continue
          const cx = (x0 + x1) * 0.5
          for (const zDir of [1, -1] as const) {
            ribSolids.push(
              makeBaseBox(len, ribW, p.ribHeight).translate(
                cx,
                y,
                zDir * (p.thickness * 0.5 + p.ribHeight * 0.5) - p.ribHeight * 0.5,
              ),
            )
          }
        }
        plateShape = makeCompound(ribSolids) as Shape3D
      }

      const [frx, fry, frz] = frame.rot
      if (Math.abs(frz) > 1e-9) plateShape = plateShape.rotate(frz, [0, 0, 0], [0, 0, 1])
      if (Math.abs(fry) > 1e-9) plateShape = plateShape.rotate(fry, [0, 0, 0], [0, 1, 0])
      if (Math.abs(frx) > 1e-9) plateShape = plateShape.rotate(frx, [0, 0, 0], [1, 0, 0])
      if (Math.abs(frame.origin[0]) > 1e-9 || Math.abs(frame.origin[1]) > 1e-9 || Math.abs(frame.origin[2]) > 1e-9) {
        plateShape = plateShape.translate(frame.origin[0], frame.origin[1], frame.origin[2])
      }
      return plateShape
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
