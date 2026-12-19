import { Vector3 } from 'three'
import {
  fmt,
  partLength,
  spec,
  vec,
  xyz,
  type Coord,
  type MeasurementPin,
  type MeasurementPlane,
  type Part,
  type SceneObject,
} from '@/entities/project'

export type MeasurementMode = 'navigate' | 'item' | 'points'
export type { MeasurementPlane }
export type MeasurementBounds = { min: Coord; max: Coord }
export type MeasurementOverlay = {
  id: string
  label: string
  anchor: Coord
  bounds?: MeasurementBounds
  points?: [Coord, Coord]
  qPoints?: [Coord, Coord]
  planeUsed?: MeasurementPlane
  planeCoord?: number
}
export type MeasurementReading = {
  id: string
  name: string
  plane?: MeasurementPlane
  planeCoord?: number
  oppositeCoord?: number
  summary: string
  dimensions: { label: string; value: string }[]
  overlay?: MeasurementOverlay
}

export type PointDimensionLayout = {
  p1: Coord
  p2: Coord
  q1: Coord
  q2: Coord
  anchor: Coord
  planeUsed: MeasurementPlane
  planeCoord: number
  oppositeCoord: number
  planeAxis?: 0 | 1 | 2
  distance3D: number
  planeDistance: number
}

const mm = (value: number) => fmt(value, 1) + ' мм'

const PLANE_AXIS: Record<Exclude<MeasurementPlane, 'auto'>, 0 | 1 | 2> = {
  YZ: 0,
  XZ: 1,
  XY: 2,
}

function rayBoxExitT(origin: Vector3, dir: Vector3, box: MeasurementBounds, pad = 6): number {
  let tMin = -Infinity
  let tMax = Infinity
  for (let i = 0; i < 3; i++) {
    const o = origin.getComponent(i)
    const d = dir.getComponent(i)
    const bMin = box.min[i] - pad
    const bMax = box.max[i] + pad
    if (Math.abs(d) < 1e-8) {
      if (o < bMin || o > bMax) return 0
    } else {
      let t1 = (bMin - o) / d
      let t2 = (bMax - o) / d
      if (t1 > t2) [t1, t2] = [t2, t1]
      tMin = Math.max(tMin, t1)
      tMax = Math.min(tMax, t2)
      if (tMin > tMax) return 0
    }
  }
  return tMax > 0 ? tMax : 0
}

function segmentClearDistance(p1: Vector3, p2: Vector3, dir: Vector3, boxes: MeasurementBounds[]): number {
  if (!boxes.length) return 0
  let maxT = 0
  for (let k = 0; k <= 8; k++) {
    const pt = p1.clone().lerp(p2, k / 8)
    for (const box of boxes) {
      const t = rayBoxExitT(pt, dir, box)
      if (t > maxT) maxT = t
    }
  }
  return maxT
}

export function layoutPointDimension(
  a: Coord,
  b: Coord,
  plane: MeasurementPlane = 'auto',
  manualOffset?: number,
  sceneBoxes: MeasurementBounds[] = [],
  viewDir?: Coord,
): PointDimensionLayout {
  const p1 = vec(a)
  const p2 = vec(b)
  const d = p2.clone().sub(p1)
  const len3 = d.length()
  const gap = Math.max(34, Math.min(85, Math.max(20, len3) * 0.2))

  if (len3 < 1e-5) {
    return {
      p1: a,
      p2: b,
      q1: a,
      q2: b,
      anchor: a,
      planeUsed: plane === 'auto' ? 'XY' : plane,
      planeCoord: a[2],
      oppositeCoord: a[2],
      distance3D: 0,
      planeDistance: 0,
    }
  }

  if (plane !== 'auto') {
    const axis = PLANE_AXIS[plane]
    const other = ([0, 1, 2] as const).filter((i) => i !== axis)
    const uIdx = other[0]
    const vIdx = other[1]
    const uMin = Math.min(a[uIdx], b[uIdx]) - 10
    const uMax = Math.max(a[uIdx], b[uIdx]) + 10
    const vMin = Math.min(a[vIdx], b[vIdx]) - 10
    const vMax = Math.max(a[vIdx], b[vIdx]) + 10

    let clearMin = Math.min(a[axis], b[axis])
    let clearMax = Math.max(a[axis], b[axis])
    for (const box of sceneBoxes) {
      if (box.max[uIdx] >= uMin && box.min[uIdx] <= uMax && box.max[vIdx] >= vMin && box.min[vIdx] <= vMax) {
        clearMin = Math.min(clearMin, box.min[axis])
        clearMax = Math.max(clearMax, box.max[axis])
      }
    }

    const posCoord = Math.round((clearMax + gap) * 10) / 10
    const negCoord = Math.round((clearMin - gap) * 10) / 10
    let preferPos = true
    if (viewDir && Math.abs(viewDir[axis]) > 0.12) {
      preferPos = axis === 2 ? viewDir[2] <= 0.28 : viewDir[axis] <= 0
    } else if (axis !== 2) {
      preferPos =
        Math.abs(clearMax - Math.max(a[axis], b[axis])) <= Math.abs(Math.min(a[axis], b[axis]) - clearMin)
    }

    const defaultCoord = preferPos ? posCoord : negCoord
    const coord = manualOffset !== undefined ? manualOffset : defaultCoord
    const oppositeCoord = Math.abs(coord - posCoord) < Math.abs(coord - negCoord) ? negCoord : posCoord
    const q1v = p1.clone().setComponent(axis, coord)
    const q2v = p2.clone().setComponent(axis, coord)
    return {
      p1: a,
      p2: b,
      q1: xyz(q1v),
      q2: xyz(q2v),
      anchor: xyz(q1v.clone().lerp(q2v, 0.5)),
      planeUsed: plane,
      planeCoord: coord,
      planeAxis: axis,
      oppositeCoord,
      distance3D: len3,
      planeDistance: q1v.distanceTo(q2v),
    }
  }

  // 'auto': offset perpendicularly to (p2 - p1) so true 3D distance is preserved and clear of solids.
  const dNorm = d.clone().normalize()
  const cam = viewDir ? new Vector3(...viewDir).normalize() : undefined
  const candidates: { dir: Vector3; clearDist: number; score: number }[] = []

  for (let i = 0; i < 3; i++) {
    const axisVec = new Vector3().setComponent(i, 1)
    const perp = axisVec.addScaledVector(dNorm, -axisVec.dot(dNorm))
    if (perp.length() < 0.2) continue
    perp.normalize()
    for (const sign of [1, -1] as const) {
      const dir = perp.clone().multiplyScalar(sign)
      const clearDist = segmentClearDistance(p1, p2, dir, sceneBoxes)
      const screenVis = cam ? cam.clone().cross(dir).length() : 1
      const camFacing = cam ? -cam.dot(dir) : 0
      const upBonus = dir.z > 0.45 ? 18 : 0
      const visPenalty = screenVis < 0.28 ? (0.28 - screenVis) * 600 : 0
      const score = clearDist + visPenalty - camFacing * 18 - upBonus
      candidates.push({ dir, clearDist, score })
    }
  }

  candidates.sort((c1, c2) => c1.score - c2.score)
  const best = candidates[0] ?? { dir: new Vector3(0, 0, 1), clearDist: 0, score: 0 }
  const defaultDist = Math.round((best.clearDist + gap) * 10) / 10
  const dist = manualOffset !== undefined ? manualOffset : defaultDist
  const oppClear = segmentClearDistance(p1, p2, best.dir.clone().negate(), sceneBoxes)
  const oppositeCoord = Math.round(-(oppClear + gap) * 10) / 10
  const q1v = p1.clone().addScaledVector(best.dir, dist)
  const q2v = p2.clone().addScaledVector(best.dir, dist)

  return {
    p1: a,
    p2: b,
    q1: xyz(q1v),
    q2: xyz(q2v),
    anchor: xyz(q1v.clone().lerp(q2v, 0.5)),
    planeUsed: 'auto',
    planeCoord: dist,
    oppositeCoord: dist >= 0 ? oppositeCoord : defaultDist,
    distance3D: len3,
    planeDistance: len3,
  }
}

export function readMeasurement(
  pin: MeasurementPin,
  bounds: Map<string, MeasurementBounds>,
  parts: Part[],
  objects: SceneObject[],
  sceneBoxes: MeasurementBounds[] = [],
  viewDir?: Coord,
): MeasurementReading | undefined {
  const { id } = pin
  if (pin.kind === 'points') {
    const [a, b] = pin.points.map(vec)
    const delta = b.clone().sub(a)
    const plane = pin.plane ?? 'auto'
    const layout = layoutPointDimension(pin.points[0], pin.points[1], plane, pin.offset, sceneBoxes, viewDir)
    const dist3D = mm(delta.length())
    const planeDist = mm(layout.planeDistance)
    const isPlanar = plane !== 'auto'
    const labelText = isPlanar ? `${planeDist} (${plane})` : dist3D
    const dimensions = isPlanar
      ? [
          { label: `На плоскости ${plane}`, value: planeDist },
          { label: 'Расстояние 3D', value: dist3D },
          ...['ΔX', 'ΔY', 'ΔZ'].map((label, axis) => ({ label, value: mm(delta.getComponent(axis)) })),
        ]
      : [
          { label: 'Расстояние', value: dist3D },
          ...['ΔX', 'ΔY', 'ΔZ'].map((label, axis) => ({ label, value: mm(delta.getComponent(axis)) })),
        ]
    return {
      id,
      name: pin.name?.trim() || 'Между точками',
      plane,
      planeCoord: layout.planeCoord,
      oppositeCoord: layout.oppositeCoord,
      summary: isPlanar ? planeDist : dist3D,
      dimensions,
      overlay: {
        id,
        label: labelText,
        anchor: layout.anchor,
        points: pin.points,
        qPoints: [layout.q1, layout.q2],
        planeUsed: layout.planeUsed,
        planeCoord: layout.planeCoord,
      },
    }
  }
  const part = parts.find((item) => item.id === pin.itemId)
  const item = part ?? objects.find((object) => object.id === pin.itemId)
  if (!item) return
  const box = bounds.get(pin.itemId)
  const dimensions = part
    ? [
        { label: 'Длина по оси', value: mm(partLength(part)) },
        { label: part.route ? 'Диаметр' : 'Профиль', value: part.route ? 'Ø' + mm(part.w) : spec(part) + ' мм' },
      ]
    : []
  let overlay: MeasurementOverlay | undefined
  let summary = ''
  if (box) {
    const size = vec(box.max).sub(vec(box.min))
    dimensions.push(...['X', 'Y', 'Z'].map((label, axis) => ({ label, value: mm(size.getComponent(axis)) })))
    const anchor = vec(box.min).lerp(vec(box.max), 0.5).setZ(box.max[2])
    summary = part ? mm(partLength(part)) : xyz(size).map((value) => fmt(value, 1)).join(' × ') + ' мм'
    overlay = {
      id,
      label: `${item.name} · ${summary}`,
      anchor: xyz(anchor),
      bounds: box,
    }
  }
  return { id, name: item.name, summary, dimensions, overlay }
}
