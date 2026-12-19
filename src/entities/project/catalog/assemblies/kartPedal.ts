import * as T from 'three'
import type { Coord } from '../../model/model'
import { DEG, roundedRectShape } from './meshPrimitives'
import type { ObjectCatalogEntry, PartMeshSpec } from './contracts'

export const kartPedalCatalogEntry: ObjectCatalogEntry = {
  type: 'kart_pedal',
  category: 'object',
  label: 'Педаль (картинг)',
  shortDesc: 'Одиночная педаль газа/тормоза с болтом, пружиной и перфорированной накладкой',
  defaultName: 'Педаль',
  defaultColor: '#c7d0de',
  orientation: {
    front: [-1, 0, 0],
    up: [0, 0, 1],
    summary: 'Ось шарнира в (0,0,0), болт вдоль ±Y (mirror=0/1), рычаг с отверстиями вверх (+Z) с наклоном вперёд (−X), перфорированная накладка смотрит на водителя (+X)',
  },
  defaults: {
    mirror: 0,
    height: 175,
    padWidth: 56,
    padHeight: 78,
    armWidth: 22,
    thickness: 5,
    angleDeg: 18,
    offsetY: 24,
    boltDiameter: 10,
    boltLength: 52,
    withSpring: 1,
  },
  fields: [
    {
      key: 'mirror',
      label: 'Отзеркалить (0/1)',
      min: 0,
      max: 1,
      integer: true,
      step: 1,
      hint: '0 = правая (газ), 1 = левая (тормоз, зеркально по Y)',
    },
    {
      key: 'height',
      label: 'Высота рычага Z',
      unit: 'мм',
      min: 100,
      max: 320,
      sliderMin: 120,
      sliderMax: 260,
      step: 5,
      hint: 'Длина рычага от оси болта до центра накладки',
    },
    {
      key: 'padWidth',
      label: 'Ширина накладки Y',
      unit: 'мм',
      min: 32,
      max: 110,
      sliderMin: 38,
      sliderMax: 90,
      step: 2,
    },
    {
      key: 'padHeight',
      label: 'Высота накладки Z',
      unit: 'мм',
      min: 40,
      max: 140,
      sliderMin: 50,
      sliderMax: 115,
      step: 2,
    },
    {
      key: 'armWidth',
      label: 'Ширина рычага',
      unit: 'мм',
      min: 12,
      max: 40,
      sliderMin: 16,
      sliderMax: 34,
      step: 2,
    },
    {
      key: 'thickness',
      label: 'Толщина металла',
      unit: 'мм',
      min: 3,
      max: 10,
      sliderMin: 3,
      sliderMax: 8,
      step: 0.5,
    },
    {
      key: 'angleDeg',
      label: 'Наклон вперёд',
      unit: '°',
      min: -35,
      max: 50,
      sliderMin: -20,
      sliderMax: 40,
      step: 2,
      hint: 'Угол наклона рычага вперёд (−X)',
    },
    {
      key: 'offsetY',
      label: 'Смещение накладки Y',
      unit: 'мм',
      min: 0,
      max: 80,
      sliderMin: 0,
      sliderMax: 60,
      step: 2,
      hint: 'Боковой вынос накладки относительно рычага',
    },
    {
      key: 'boltDiameter',
      label: 'Диаметр болта Ø',
      unit: 'мм',
      min: 6,
      max: 16,
      sliderMin: 6,
      sliderMax: 14,
      step: 1,
    },
    {
      key: 'boltLength',
      label: 'Длина болта',
      unit: 'мм',
      min: 24,
      max: 100,
      sliderMin: 30,
      sliderMax: 80,
      step: 2,
    },
    {
      key: 'withSpring',
      label: 'Возвратная пружина (0/1)',
      min: 0,
      max: 1,
      integer: true,
      step: 1,
      hint: '0 = без пружины, 1 = пружина кручения на оси',
    },
  ],
}

export function buildKartPedalParts(p: Record<string, number>, seg: number): PartMeshSpec[] {
  const parts: PartMeshSpec[] = []
  const side = p.mirror >= 1 ? -1 : 1
  const rad = p.angleDeg * DEG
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

  // 1. Horizontal pivot bolt + hex head + washer + locknut along ±Y
  const boltOut = thick * 0.5 + 2
  const boltLen = p.boltLength
  const boltMidY = side * (boltLen * 0.5 - boltOut)
  parts.push({
    geometry: new T.CylinderGeometry(boltR, boltR, boltLen, seg),
    color: '#2c313d',
    position: [0, boltMidY, 0],
    showEdges: true,
    edgeAngle: 35,
  })
  parts.push({
    geometry: new T.CylinderGeometry(boltR * 1.65, boltR * 1.65, Math.max(5, boltR * 0.9), 6),
    color: '#232730',
    position: [0, -side * (boltOut + boltR * 0.45), 0],
    showEdges: true,
    edgeAngle: 35,
  })
  const nutY = side * (boltLen - boltOut - Math.max(5, boltR * 0.95) * 0.5)
  parts.push({
    geometry: new T.CylinderGeometry(boltR * 1.65, boltR * 1.65, Math.max(5, boltR * 0.95), 6),
    color: '#dde3ed',
    position: [0, nutY, 0],
    showEdges: true,
    edgeAngle: 35,
  })
  parts.push({
    geometry: new T.CylinderGeometry(boltR * 1.9, boltR * 1.9, 2, seg),
    color: '#c7d0de',
    position: [0, nutY - side * (Math.max(5, boltR * 0.95) * 0.5 + 1.1), 0],
  })

  // 2. Optional torsion return spring wrapped around pivot bolt
  if (p.withSpring >= 1) {
    const springR = boltR + 5.5
    const wireR = Math.max(1.1, Math.min(2.2, boltR * 0.25))
    const coils = 3.5
    const springStartY = side * (thick * 0.5 + 3)
    const springSpanY = Math.min(boltLen - boltOut - 14, Math.max(10, coils * wireR * 2.5))
    if (springSpanY > 6) {
      const sPts: T.Vector3[] = []
      const steps = 48
      for (let i = 0; i <= steps; i++) {
        const t = i / steps
        const a = t * coils * Math.PI * 2
        const y = springStartY + side * springSpanY * t
        sPts.push(new T.Vector3(Math.cos(a) * springR, y, Math.sin(a) * springR))
      }
      const coilCurve = new T.CatmullRomCurve3(sPts)
      parts.push({
        geometry: new T.TubeGeometry(coilCurve, 44, wireR, 8, false),
        color: '#d8dfe9',
      })
      // Two hooked spring legs
      const leg1 = new T.CatmullRomCurve3([
        sPts[0].clone(),
        new T.Vector3(...tiltPt(springR * 0.6, springStartY, 26)),
        new T.Vector3(...tiltPt(springR * 0.3, springStartY - side * 5, 30)),
      ])
      const leg2 = new T.CatmullRomCurve3([
        sPts.at(-1)!.clone(),
        new T.Vector3(springR + 18, springStartY + side * springSpanY, -10),
        new T.Vector3(springR + 22, springStartY + side * springSpanY, -18),
      ])
      parts.push(
        { geometry: new T.TubeGeometry(leg1, 14, wireR, 8, false), color: '#d8dfe9' },
        { geometry: new T.TubeGeometry(leg2, 14, wireR, 8, false), color: '#d8dfe9' },
      )
    }
  }

  // 3. Lower flat steel arm with rounded pivot boss and 4 punched adjustment holes
  const armShape = new T.Shape()
  const halfArm = armW / 2
  armShape.absarc(0, 0, bossR, Math.PI, Math.PI * 2, false)
  armShape.lineTo(halfArm, bendZ)
  armShape.lineTo(-halfArm, bendZ)
  armShape.closePath()
  const pivotHole = new T.Path()
  pivotHole.absarc(0, 0, boltR + 0.5, 0, Math.PI * 2, true)
  armShape.holes.push(pivotHole)
  const holeStart = bossR + 14
  const holeEnd = bendZ - 12
  const holeCount = holeEnd - holeStart >= 48 ? 4 : holeEnd - holeStart >= 28 ? 3 : 2
  const holeR = Math.max(2.2, Math.min(armW * 0.2, 3.6))
  for (let i = 0; i < holeCount; i++) {
    const hz = holeStart + ((holeEnd - holeStart) * i) / (holeCount - 1)
    const h = new T.Path()
    h.absarc(0, hz, holeR, 0, Math.PI * 2, true)
    armShape.holes.push(h)
  }
  const armGeo = new T.ExtrudeGeometry(armShape, { depth: thick, bevelEnabled: false, curveSegments: Math.max(16, seg) })
  armGeo.translate(0, 0, -thick / 2)
  armGeo.rotateX(Math.PI / 2)
  parts.push({
    geometry: armGeo,
    color: 'accent',
    rotation: [0, -p.angleDeg, 0],
    showEdges: true,
    edgeAngle: 35,
  })

  // 4. Curved stamped steel neck connecting top of arm to inner edge of perforated footpad
  const neckPts: T.Vector3[] = []
  const neckSegs = 12
  const neckZ0 = bendZ - 2
  const neckZ1 = p.height - p.padHeight * 0.12
  const neckY1 = side * (p.offsetY + 6)
  for (let i = 0; i <= neckSegs; i++) {
    const t = i / neckSegs
    const s = t * t * (3 - 2 * t)
    const lx = padX * s
    const ly = neckY1 * s
    const lz = neckZ0 + (neckZ1 - neckZ0) * t
    neckPts.push(new T.Vector3(...tiltPt(lx, ly, lz)))
  }
  for (let i = 0; i < neckSegs; i++) {
    const a = neckPts[i]
    const b = neckPts[i + 1]
    const dir = b.clone().sub(a)
    const len = Math.max(1, dir.length())
    const t = (i + 0.5) / neckSegs
    const wSeg = thick * (1 - t) + armW * 0.9 * t
    const hSeg = armW * (1 - t) + thick * t
    const mid = a.clone().add(b).multiplyScalar(0.5)
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), dir.normalize())
    const e = new T.Euler().setFromQuaternion(q, 'XYZ')
    parts.push({
      geometry: new T.BoxGeometry(hSeg, wSeg, len + 2.5),
      color: 'accent',
      position: [mid.x, mid.y, mid.z],
      rotation: [(e.x * 180) / Math.PI, (e.y * 180) / Math.PI, (e.z * 180) / Math.PI],
      showEdges: true,
      edgeAngle: 40,
    })
  }

  // 5. Perforated rounded-rectangle footpad (3x3 holes) facing driver (+X)
  const padCR = Math.min(9, p.padWidth * 0.18, p.padHeight * 0.14)
  const padShape = roundedRectShape(p.padWidth, p.padHeight, padCR)
  const padHoleR = Math.max(2.6, Math.min(6.2, Math.min(p.padWidth, p.padHeight) * 0.088))
  for (const gx of [-0.27, 0, 0.27]) {
    for (const gy of [-0.27, 0, 0.27]) {
      const ph = new T.Path()
      ph.absarc(gx * p.padWidth, gy * p.padHeight, padHoleR, 0, Math.PI * 2, true)
      padShape.holes.push(ph)
    }
  }
  const padGeo = new T.ExtrudeGeometry(padShape, { depth: thick, bevelEnabled: false, curveSegments: Math.max(14, seg) })
  padGeo.translate(0, 0, -thick / 2)
  // Rotate from XY (width=X, height=Y, thick=Z) to YZ (thick=X, width=Y, height=Z)
  padGeo.rotateX(Math.PI / 2)
  padGeo.rotateZ(Math.PI / 2)
  parts.push({
    geometry: padGeo,
    color: 'accent',
    position: tiltPt(padX, padCenterY, p.height),
    rotation: [0, -p.angleDeg, 0],
    showEdges: true,
    edgeAngle: 35,
  })

  return parts
}
