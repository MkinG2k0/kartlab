import * as T from 'three'
import {
  segments,
  uid,
  vec,
  type Coord,
  type Part,
  type Profile,
  type RouteKind,
} from '../model/model'

export type FittingStyle = 'banjo' | 'lug' | 'connector' | 'clamp' | 'barrel'

export type RoutePreset = {
  kind: RouteKind
  label: string
  defaultName: string
  shortDesc: string
  defaultDiameter: number
  min: number
  max: number
  step: number
  defaultColor: string
  minBendFactor: number
  fitting: FittingStyle
  fittingLabel: string
  roughness: number
  metalness: number
}

export const ROUTE_CATALOG: RoutePreset[] = [
  {
    kind: 'brake_hose',
    label: 'Тормозной шланг',
    defaultName: 'Тормозной шланг',
    shortDesc: 'Армированный шланг ВД с банджо-фитингами',
    defaultDiameter: 10,
    min: 4,
    max: 24,
    step: 0.5,
    defaultColor: '#c7d0de',
    minBendFactor: 4.5,
    fitting: 'banjo',
    fittingLabel: 'банджо-фитинг',
    roughness: 0.34,
    metalness: 0.48,
  },
  {
    kind: 'wire',
    label: 'Провод',
    defaultName: 'Провод',
    shortDesc: 'Силовой или сигнальный провод с наконечниками',
    defaultDiameter: 5,
    min: 2,
    max: 20,
    step: 0.5,
    defaultColor: '#f2543e',
    minBendFactor: 3,
    fitting: 'lug',
    fittingLabel: 'наконечник',
    roughness: 0.52,
    metalness: 0.06,
  },
  {
    kind: 'harness',
    label: 'Жгут проводки',
    defaultName: 'Жгут',
    shortDesc: 'Пучок проводов в гофре с разъёмами',
    defaultDiameter: 14,
    min: 6,
    max: 40,
    step: 1,
    defaultColor: '#57627a',
    minBendFactor: 3.5,
    fitting: 'connector',
    fittingLabel: 'разъём',
    roughness: 0.68,
    metalness: 0.05,
  },
  {
    kind: 'fuel_hose',
    label: 'Топливный шланг',
    defaultName: 'Топливный шланг',
    shortDesc: 'Бензостойкий шланг с хомутами',
    defaultDiameter: 12,
    min: 5,
    max: 30,
    step: 0.5,
    defaultColor: '#ffbe18',
    minBendFactor: 4,
    fitting: 'clamp',
    fittingLabel: 'хомут + штуцер',
    roughness: 0.65,
    metalness: 0.08,
  },
  {
    kind: 'coolant_hose',
    label: 'Патрубок ОЖ',
    defaultName: 'Патрубок ОЖ',
    shortDesc: 'Шланг системы охлаждения с хомутами',
    defaultDiameter: 28,
    min: 12,
    max: 65,
    step: 1,
    defaultColor: '#78b9fa',
    minBendFactor: 3.5,
    fitting: 'clamp',
    fittingLabel: 'хомут',
    roughness: 0.7,
    metalness: 0.06,
  },
  {
    kind: 'cable',
    label: 'Трос управления',
    defaultName: 'Трос',
    shortDesc: 'Трос газа, сцепления или ручника в оплётке',
    defaultDiameter: 7,
    min: 3,
    max: 16,
    step: 0.5,
    defaultColor: '#44d0a6',
    minBendFactor: 5,
    fitting: 'barrel',
    fittingLabel: 'регулировочный упор',
    roughness: 0.42,
    metalness: 0.35,
  },
]

export function getRoutePreset(kind: RouteKind): RoutePreset {
  return ROUTE_CATALOG.find((r) => r.kind === kind) ?? ROUTE_CATALOG[0]
}

export function routeProfile(kind: RouteKind, diameter: number, color?: string): Profile {
  const preset = getRoutePreset(kind)
  const d = Math.max(1, diameter)
  return {
    round: true,
    w: d,
    h: d,
    t: Math.max(0.2, Math.min(d * 0.25, 1.5)),
    color: color ?? preset.defaultColor,
  }
}

export function routeBendLimit(kind: RouteKind, diameter: number): number {
  return Math.round(Math.max(15, diameter * getRoutePreset(kind).minBendFactor))
}

export function routeMinBendRadius(p: Part): number | null {
  let minR = Infinity
  const p0 = new T.Vector3()
  const p1 = new T.Vector3()
  const p2 = new T.Vector3()
  const p3 = new T.Vector3()
  const d1 = new T.Vector3()
  const d2 = new T.Vector3()
  const cross = new T.Vector3()

  for (const span of segments(p)) {
    if (span.length !== 4) continue
    p0.set(...span[0])
    p1.set(...span[1])
    p2.set(...span[2])
    p3.set(...span[3])

    const steps = 32
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const mt = 1 - t
      // r'(t) = 3(1-t)^2(p1-p0) + 6(1-t)t(p2-p1) + 3t^2(p3-p2)
      d1.set(0, 0, 0)
        .addScaledVector(p1, 3 * mt * mt)
        .addScaledVector(p0, -3 * mt * mt)
        .addScaledVector(p2, 6 * mt * t)
        .addScaledVector(p1, -6 * mt * t)
        .addScaledVector(p3, 3 * t * t)
        .addScaledVector(p2, -3 * t * t)
      // r''(t) = 6(1-t)(p2 - 2p1 + p0) + 6t(p3 - 2p2 + p1)
      d2.set(0, 0, 0)
        .addScaledVector(p2, 6 * mt)
        .addScaledVector(p1, -12 * mt)
        .addScaledVector(p0, 6 * mt)
        .addScaledVector(p3, 6 * t)
        .addScaledVector(p2, -12 * t)
        .addScaledVector(p1, 6 * t)

      const vLen = d1.length()
      if (vLen < 1e-4) continue
      const num = cross.crossVectors(d1, d2).length()
      const kappa = num / (vLen * vLen * vLen)
      if (kappa > 1e-5) {
        const radius = 1 / kappa
        if (radius < minR) minR = radius
      }
    }
  }
  return Number.isFinite(minR) ? minR : null
}

export function makeSampleRoutePart(
  kind: RouteKind,
  diameter: number,
  color?: string,
  origin: Coord = [0, 0, 0],
  name?: string,
): Part {
  const preset = getRoutePreset(kind)
  const [ox, oy, oz] = origin
  const prof = routeProfile(kind, diameter, color ?? preset.defaultColor)
  return {
    id: uid(),
    name: name?.trim() || preset.defaultName,
    route: kind,
    ...prof,
    pts: [
      [ox - 170, oy - 55, oz],
      [ox, oy + 45, oz + 45],
      [ox + 170, oy + 15, oz + 20],
    ],
    knots: [
      { out: [75, 10, 40] },
      { in: [-60, -25, -10], out: [60, 25, 10] },
      { in: [-75, 20, -20] },
    ],
  }
}

function makeEndFitting(style: FittingStyle, diameter: number, sel: boolean): T.Group {
  const g = new T.Group()
  const emissive = sel ? 0x10141a : 0
  const steelMat = new T.MeshStandardMaterial({
    color: '#c9d2e0',
    roughness: 0.3,
    metalness: 0.78,
    emissive,
  })
  const brassMat = new T.MeshStandardMaterial({
    color: '#d8aa4c',
    roughness: 0.34,
    metalness: 0.76,
    emissive,
  })
  const darkMat = new T.MeshStandardMaterial({
    color: '#262b35',
    roughness: 0.65,
    metalness: 0.15,
    emissive,
  })

  const d = Math.max(2, diameter)
  if (style === 'banjo') {
    const sleeveH = Math.max(10, d * 1.3)
    const sleeve = new T.Mesh(new T.CylinderGeometry(d * 0.66, d * 0.66, sleeveH, 16), steelMat)
    sleeve.position.y = -sleeveH * 0.35
    g.add(sleeve)

    const hexH = Math.max(6, d * 0.75)
    const hex = new T.Mesh(new T.CylinderGeometry(d * 0.85, d * 0.85, hexH, 6), brassMat)
    hex.position.y = sleeveH * 0.25 + hexH * 0.4
    g.add(hex)

    const eyeR = Math.max(7, d * 0.82)
    const eyeT = Math.max(3.5, d * 0.45)
    const eyeY = sleeveH * 0.25 + hexH + eyeR * 0.75
    const eye = new T.Mesh(new T.CylinderGeometry(eyeR, eyeR, eyeT, 20), steelMat)
    eye.rotation.z = Math.PI / 2
    eye.position.y = eyeY
    g.add(eye)

    const bolt = new T.Mesh(new T.CylinderGeometry(eyeR * 0.55, eyeR * 0.55, eyeT * 1.6, 6), brassMat)
    bolt.rotation.z = Math.PI / 2
    bolt.position.y = eyeY
    g.add(bolt)
  } else if (style === 'clamp') {
    const bandW = Math.max(7, d * 0.45)
    const band = new T.Mesh(new T.CylinderGeometry(d * 0.59, d * 0.59, bandW, 20), steelMat)
    band.position.y = -bandW * 0.6
    g.add(band)

    const worm = new T.Mesh(new T.BoxGeometry(d * 0.35, bandW * 0.85, d * 0.32), brassMat)
    worm.position.set(d * 0.62, -bandW * 0.6, 0)
    g.add(worm)

    const nipple = new T.Mesh(new T.CylinderGeometry(d * 0.38, d * 0.42, Math.max(8, d * 0.7), 16), steelMat)
    nipple.position.y = Math.max(3, d * 0.25)
    g.add(nipple)
  } else if (style === 'lug') {
    const bootH = Math.max(8, d * 1.6)
    const boot = new T.Mesh(new T.CylinderGeometry(d * 0.65, d * 0.65, bootH, 14), darkMat)
    boot.position.y = -bootH * 0.35
    g.add(boot)

    const ringR = Math.max(5.5, d * 1.05)
    const pad = new T.Mesh(new T.CylinderGeometry(ringR, ringR, Math.max(2, d * 0.32), 18), brassMat)
    pad.rotation.z = Math.PI / 2
    pad.position.y = bootH * 0.2 + ringR * 0.8
    g.add(pad)
  } else if (style === 'connector') {
    const plugW = Math.max(12, d * 1.4)
    const plugL = Math.max(16, d * 1.6)
    const plug = new T.Mesh(new T.BoxGeometry(plugW, plugL, plugW * 0.9), darkMat)
    plug.position.y = plugL * 0.35
    g.add(plug)

    const latch = new T.Mesh(new T.BoxGeometry(plugW * 0.48, plugL * 0.55, plugW * 0.24), brassMat)
    latch.position.set(0, plugL * 0.32, plugW * 0.52)
    g.add(latch)
  } else {
    // barrel
    const sleeveH = Math.max(10, d * 1.6)
    const sleeve = new T.Mesh(new T.CylinderGeometry(d * 0.72, d * 0.72, sleeveH, 12), steelMat)
    sleeve.position.y = -sleeveH * 0.2
    g.add(sleeve)

    const nut = new T.Mesh(new T.CylinderGeometry(d * 0.9, d * 0.9, Math.max(4, d * 0.55), 6), brassMat)
    nut.position.y = sleeveH * 0.25
    g.add(nut)

    const core = new T.Mesh(new T.CylinderGeometry(d * 0.26, d * 0.26, Math.max(8, d * 1.2), 10), steelMat)
    core.position.y = sleeveH * 0.4 + Math.max(4, d * 0.55)
    g.add(core)
  }

  return g
}

export function buildRouteFittings(p: Part, sel = false): T.Group {
  const root = new T.Group()
  if (!p.route || p.closed) return root
  const spans = segments(p)
  if (!spans.length) return root

  const preset = getRoutePreset(p.route)
  const first = spans[0]
  const last = spans.at(-1)!
  const upY = new T.Vector3(0, 1, 0)

  const startPos = vec(first[0])
  const startDir = vec(first[0]).sub(vec(first[1]))
  if (startDir.lengthSq() > 1e-8) {
    startDir.normalize()
    const gStart = makeEndFitting(preset.fitting, p.w, sel)
    gStart.position.copy(startPos)
    gStart.quaternion.setFromUnitVectors(upY, startDir)
    root.add(gStart)
  }

  const endPos = vec(last.at(-1)!)
  const endDir = vec(last.at(-1)!).sub(vec(last.at(-2)!))
  if (endDir.lengthSq() > 1e-8) {
    endDir.normalize()
    const gEnd = makeEndFitting(preset.fitting, p.w, sel)
    gEnd.position.copy(endPos)
    gEnd.quaternion.setFromUnitVectors(upY, endDir)
    root.add(gEnd)
  }

  return root
}
