import * as T from 'three'
import type { ObjectCatalogEntry, PartMeshSpec } from './assemblies'

type Params = Record<string, number>
export const centers = ['Центр 1', 'Центр 2'] as const
export const driveCatalog: ObjectCatalogEntry[] = [
  {
    type: 'chain',
    category: 'object',
    label: 'Цепь',
    defaultName: 'Цепь',
    shortDesc: 'Роликовая цепь между двумя звёздами с регулируемым провисанием',
    defaultColor: '#c4ccd8',
    orientation: {
      front: [1, 0, 0],
      up: [0, 0, 1],
      summary: 'Центры вдоль X, оси звёзд вдоль Y. Щёлкните по двум звёздам для привязки.',
    },
    defaults: {
      centerDistance: 260,
      diameterA: 58,
      diameterB: 178,
      length: 0,
      pitch: 12.7,
      rollerDiameter: 8,
      innerWidth: 8,
      plateHeight: 12,
      thickness: 1.6,
      pinDiameter: 4.2,
    },
    fields: [
      { key: 'centerDistance', label: 'Межосевое', unit: 'мм', min: 10, max: 5000, sliderMax: 850, step: 1 },
      { key: 'diameterA', label: 'Делительный Ø 1', unit: 'мм', min: 10, max: 1200, sliderMax: 350, step: 1 },
      { key: 'diameterB', label: 'Делительный Ø 2', unit: 'мм', min: 10, max: 1200, sliderMax: 350, step: 1 },
      { key: 'length', label: 'Длина (0 — авто)', unit: 'мм', min: 0, max: 15000, sliderMax: 1800, step: 1 },
      { key: 'pitch', label: 'Шаг цепи', unit: 'мм', min: 4, max: 50, step: 0.025 },
      { key: 'innerWidth', label: 'Внутр. ширина', unit: 'мм', min: 2, max: 60, step: 0.1 },
      { key: 'thickness', label: 'Толщина пластины', unit: 'мм', min: 0.4, max: 10, step: 0.1 },
      { key: 'plateHeight', label: 'Высота пластины', unit: 'мм', min: 2, max: 50, step: 0.1 },
      { key: 'rollerDiameter', label: 'Диаметр ролика', unit: 'мм', min: 2, max: 45, step: 0.1 },
      { key: 'pinDiameter', label: 'Диаметр пальца', unit: 'мм', min: 1, max: 30, step: 0.1 },
    ],
  },
  {
    type: 'sprocket',
    category: 'object',
    label: 'Звезда',
    defaultName: 'Звезда',
    shortDesc: 'Цепная звёздочка с посадочным отверстием и ступицей',
    defaultColor: '#d7a348',
    orientation: {
      front: [0, 1, 0],
      up: [0, 0, 1],
      summary: 'Ось вдоль Y. Центр можно совместить с посадкой на выходном валу вариатора.',
    },
    defaults: {
      teeth: 14,
      pitch: 12.7,
      thickness: 6,
      boreDiameter: 20,
      hubDiameter: 32,
      hubWidth: 16,
      holes: 0,
      boltCircle: 38,
      holeDiameter: 5,
      phase: 0,
    },
    fields: [
      { key: 'teeth', label: 'Число зубьев', min: 6, max: 120, integer: true, step: 1 },
      { key: 'pitch', label: 'Шаг цепи', unit: 'мм', min: 4, max: 30, step: 0.025 },
      { key: 'thickness', label: 'Толщина венца', unit: 'мм', min: 1, max: 40, step: 0.1 },
      { key: 'boreDiameter', label: 'Посадочный Ø', unit: 'мм', min: 2, max: 200, step: 0.5 },
      { key: 'hubDiameter', label: 'Ступица Ø', unit: 'мм', min: 4, max: 350, step: 1 },
      { key: 'hubWidth', label: 'Ширина ступицы', unit: 'мм', min: 0, max: 150, step: 1 },
      { key: 'holes', label: 'Отверстий', min: 0, max: 16, integer: true, step: 1 },
      { key: 'boltCircle', label: 'Окружность болтов Ø', unit: 'мм', min: 5, max: 800, step: 1 },
      { key: 'holeDiameter', label: 'Отверстие Ø', unit: 'мм', min: 1, max: 60, step: 0.5 },
      { key: 'phase', label: 'Поворот зубьев', unit: '°', min: -180, max: 180, step: 0.5 },
    ],
  },
]

export const pitchDiameter = (teeth: number, pitch: number) => pitch / Math.sin(Math.PI / teeth)
export const outerFactor = (teeth: number) => 0.55 + 1 / Math.tan(Math.PI / teeth)
export function sprocketProfile(p: Params) {
  const pitchR = pitchDiameter(p.teeth, p.pitch) / 2
  const rootR = pitchR - p.pitch * 0.325
  const outerR = (outerFactor(p.teeth) * p.pitch) / 2
  const step = (2 * Math.PI) / p.teeth
  const outline: [number, number][] = []
  for (let i = 0; i < p.teeth; i++) {
    for (const [t, r] of [
      [0, rootR],
      [0.2, rootR + p.pitch * 0.075],
      [0.31, pitchR],
      [0.43, outerR],
      [0.57, outerR],
      [0.69, pitchR],
      [0.8, rootR + p.pitch * 0.075],
    ]) {
      const a = (i + t) * step + (p.phase * Math.PI) / 180
      outline.push([Math.cos(a) * r, Math.sin(a) * r])
    }
  }
  const holes: [number, number, number][] = [[0, 0, p.boreDiameter / 2]]
  for (let i = 0; i < p.holes; i++) {
    const a = (2 * Math.PI * i) / p.holes + (p.phase * Math.PI) / 180
    holes.push([(Math.cos(a) * p.boltCircle) / 2, (Math.sin(a) * p.boltCircle) / 2, p.holeDiameter / 2])
  }
  return { outline, holes, rootR, outerR, pitchR }
}

// The axle has its own integral sprocket. Keep its existing diameter and
// lightening holes, with the same tooth profile in both WebGL and STEP.
export function axleProfile(p: Params) {
  const teeth = p.sprocketTeeth,
    pitch = p.sprocketDiameter / outerFactor(teeth)
  const shaftR = p.shaftDiameter / 2
  const profile = sprocketProfile({ teeth, pitch, boreDiameter: p.shaftDiameter, phase: 0, holes: 0 })
  const root = Math.max(shaftR + 8, profile.rootR)
  const carrierR = Math.min(root - 4, shaftR + Math.max(16, (root - shaftR) * 0.48))
  if (root > profile.rootR) {
    for (const pt of profile.outline) {
      const r = Math.hypot(...pt)
      if (r < root) {
        pt[0] *= root / r
        pt[1] *= root / r
      }
    }
  }
  if (root - carrierR > 16) {
    const orbit = (root + carrierR) * 0.52
    const radius = Math.min((root - carrierR) * 0.34, (Math.PI * orbit) / 9)
    for (let i = 0; i < 6; i++)
      profile.holes.push([Math.cos((i * Math.PI) / 3) * orbit, Math.sin((i * Math.PI) / 3) * orbit, radius])
  }
  return { ...profile, carrierR }
}

export function driveError(type: string, p: Params) {
  if (type === 'sprocket') {
    const { rootR } = sprocketProfile(p)
    const core = p.hubWidth > p.thickness ? p.hubDiameter : p.boreDiameter
    if (core + 2 >= 2 * rootR || (p.hubWidth > p.thickness && core <= p.boreDiameter + 1))
      return 'Проверьте диаметр посадки и ступицы относительно впадин зубьев'
    if (
      p.holes &&
      (p.boltCircle - p.holeDiameter <= core ||
        p.boltCircle + p.holeDiameter >= 2 * rootR ||
        (p.holes > 1 && p.boltCircle * Math.sin(Math.PI / p.holes) <= p.holeDiameter))
    )
      return 'Отверстия пересекают ступицу, зубья или друг друга'
  }
  if (type === 'chain') {
    if (p.centerDistance <= (p.diameterA + p.diameterB) / 2)
      return 'Разнесите центры, окружности пересекаются'
    if (p.pinDiameter >= Math.min(p.rollerDiameter, p.plateHeight) || p.rollerDiameter >= p.pitch)
      return 'Палец должен быть меньше ролика и пластины, ролик меньше шага'
    if (Math.min(p.diameterA, p.diameterB) <= p.plateHeight)
      return 'Диаметр окружности меньше высоты пластины'
  }
  return null
}

// External common tangents and unequal wrap angles. Add excess length only to
// the return run, keeping both tangent points and the tangent directions fixed.
export function chainPath(p: Params) {
  const a = p.diameterA / 2,
    b = p.diameterB / 2,
    d = p.centerDistance
  const theta = Math.acos(T.MathUtils.clamp((a - b) / d, -1, 1))
  const span = d * Math.sin(theta)
  const wrapB = 2 * theta * b,
    wrapA = 2 * (Math.PI - theta) * a
  const minimum = 2 * span + wrapA + wrapB
  // An automatic closed chain must not round down to a length shorter than its taut contour.
  const evenLinks = Math.max(6, 2 * Math.ceil(minimum / (2 * p.pitch)))
  const target = p.length || evenLinks * p.pitch
  const excess = Math.max(0, target - minimum)
  const bottom = (t: number, sag: number) =>
    new T.Vector3(
      (0.5 - t) * d + (b + (a - b) * t) * Math.cos(theta),
      0,
      -(b + (a - b) * t) * Math.sin(theta) - sag * Math.sin(Math.PI * t) ** 2,
    )
  const n = 64
  function table(h: number) {
    const arc = [0]
    let prev = bottom(0, h)
    for (let i = 1; i <= n; i++) {
      const pt = bottom(i / n, h)
      arc.push(arc[i - 1] + prev.distanceTo(pt))
      prev = pt
    }
    return arc
  }
  let lo = 0,
    hi = span * 0.48
  if (excess > 0)
    for (let j = 0; j < 20; j++) {
      const mid = (lo + hi) / 2
      if (table(mid)[n] < span + excess) lo = mid
      else hi = mid
    }
  const sag = lo
  const arc = table(sag),
    length = span + wrapB + arc[n] + wrapA
  const count = Math.max(6, 2 * Math.round(length / (2 * p.pitch)))
  function sample(s: number) {
    if (s < span) {
      const t = s / span,
        r = a + (b - a) * t
      return new T.Vector3((t - 0.5) * d + r * Math.cos(theta), 0, r * Math.sin(theta))
    }
    s -= span
    if (s < wrapB) {
      const angle = theta - s / b
      return new T.Vector3(d / 2 + b * Math.cos(angle), 0, b * Math.sin(angle))
    }
    s -= wrapB
    if (s < arc[n]) {
      let i = 1
      while (i < n && arc[i] < s) i++
      return bottom((i - 1 + (s - arc[i - 1]) / Math.max(1e-10, arc[i] - arc[i - 1])) / n, sag)
    }
    const angle = -theta - (s - arc[n]) / a
    return new T.Vector3(-d / 2 + a * Math.cos(angle), 0, a * Math.sin(angle))
  }
  return { minimum, length, count, sag, sample, evenLinks, target }
}

function disk(shape: T.Shape, r: number, x = 0, z = 0) {
  const hole = new T.Path()
  hole.absarc(x, z, r, 0, 2 * Math.PI, true)
  shape.holes.push(hole)
}
function extrude(shape: T.Shape, depth: number, segments = 8) {
  return new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: segments })
    .translate(0, 0, -depth / 2)
    .rotateX(Math.PI / 2)
}
export function sprocketDisk({ outline, holes }: ReturnType<typeof sprocketProfile>, thickness: number) {
  const shape = new T.Shape(outline.map(([x, z]) => new T.Vector2(x, z)))
  shape.closePath()
  for (const [x, z, r] of holes) disk(shape, r, x, z)
  return extrude(shape, thickness, 20)
}
export function sprocketMesh(p: Params): PartMeshSpec[] {
  const specs: PartMeshSpec[] = [
    { geometry: sprocketDisk(sprocketProfile(p), p.thickness), color: 'accent', showEdges: true },
  ]
  if (p.hubWidth > p.thickness) {
    const hub = new T.Shape()
    hub.absarc(0, 0, p.hubDiameter / 2, 0, Math.PI * 2, false)
    disk(hub, p.boreDiameter / 2)
    for (const s of [-1, 1])
      specs.push({
        geometry: extrude(hub, (p.hubWidth - p.thickness) / 2, 20),
        position: [0, (s * (p.hubWidth + p.thickness)) / 4, 0],
        color: '#667383',
      })
  }
  return specs
}

// Batch repeated links into four meshes to keep draw calls independent of chain length.
export function chainMesh(p: Params, fine = false): PartMeshSpec[] {
  if (driveError('chain', p)) return []
  const { length, count, sample } = chainPath(p)
  const pts = Array.from({ length: count }, (_, i) => sample((i * length) / count))
  const specs: PartMeshSpec[] = []
  const seg = fine ? 16 : 8
  const batch = (
    geo: T.BufferGeometry,
    color: string,
    copies: number,
    place: (m: T.Matrix4, i: number) => void,
  ) => {
    const g = geo.index ? geo.toNonIndexed() : geo
    const src = g.getAttribute('position')
    const vertices = new Float32Array(src.count * copies * 3)
    const m = new T.Matrix4(),
      v = new T.Vector3()
    for (let i = 0; i < copies; i++) {
      place(m.identity(), i)
      for (let j = 0; j < src.count; j++)
        v.fromBufferAttribute(src, j)
          .applyMatrix4(m)
          .toArray(vertices, (i * src.count + j) * 3)
    }
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.BufferAttribute(vertices, 3))
    geometry.computeVertexNormals()
    g.dispose()
    if (geo !== g) geo.dispose()
    specs.push({ geometry, color, noSelectEdges: true })
  }
  const cyl = (d: number, w: number) => new T.CylinderGeometry(d / 2, d / 2, w, seg)
  batch(cyl(p.rollerDiameter, p.innerWidth), '#6b7686', count, (m, i) => m.setPosition(pts[i]))
  batch(cyl(p.pinDiameter, p.innerWidth + 4 * p.thickness + 1.6), '#d9b677', count, (m, i) =>
    m.setPosition(pts[i]),
  )
  const plate = new T.Shape()
  const r = p.plateHeight / 2,
    h = length / count / 2
  plate.absarc(h, 0, r, -Math.PI / 2, Math.PI / 2, false)
  plate.absarc(-h, 0, r, Math.PI / 2, Math.PI * 1.5, false)
  plate.closePath()
  for (const side of [0, 1])
    batch(extrude(plate, p.thickness, fine ? 6 : 3), side ? 'accent' : '#454e5c', count, (m, i) => {
      const j = 2 * Math.floor(i / 2) + side
      const from = pts[j],
        to = pts[(j + 1) % count],
        delta = to.clone().sub(from)
      const pos = from.clone().lerp(to, 0.5)
      pos.y = (i % 2 ? 1 : -1) * (p.innerWidth / 2 + (side + 0.5) * p.thickness)
      m.makeRotationY(-Math.atan2(delta.z, delta.x)).setPosition(pos)
    })
  return specs
}
