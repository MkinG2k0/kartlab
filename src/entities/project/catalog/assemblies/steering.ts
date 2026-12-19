import * as T from 'three'
import { DEG, cylZ } from './meshPrimitives'
import type { ObjectCatalogEntry, PartMeshSpec } from './contracts'

export const steeringCatalogEntry: ObjectCatalogEntry = {
  type: 'steering',
  category: 'object',
  label: 'Рулевая',
  shortDesc: 'Рейка, кардан, вал и рулевое колесо',
  defaultName: 'Рулевая',
  defaultColor: '#ffbe18',
  orientation: {
    front: [-1, 0, 0],
    up: [0, 0, 1],
    summary: 'Рейка вдоль Y, рулевой вал и руль уходят назад-вверх (+X, +Z) к пилоту',
  },
  defaults: {
    rackWidth: 320,
    shaftLength: 520,
    wheelDiameter: 270,
    columnAngle: 30,
    shaftDiameter: 18,
  },
  fields: [
    { key: 'rackWidth', label: 'Ширина рейки', unit: 'мм', min: 120, max: 1200, sliderMin: 160, sliderMax: 650, step: 5 },
    { key: 'shaftLength', label: 'Длина вала', unit: 'мм', min: 150, max: 1200, sliderMin: 200, sliderMax: 900, step: 5 },
    { key: 'wheelDiameter', label: 'Диаметр руля', unit: 'мм', min: 160, max: 450, sliderMin: 180, sliderMax: 420, step: 5 },
    { key: 'columnAngle', label: 'Угол колонки', unit: '°', min: 0, max: 80, sliderMin: 0, sliderMax: 75, step: 1 },
    { key: 'shaftDiameter', label: 'Диаметр вала', unit: 'мм', min: 10, max: 40, sliderMin: 10, sliderMax: 36, step: 1 },
  ],
}

export function buildSteeringParts(p: Record<string, number>, seg: number): PartMeshSpec[] {
  const parts: PartMeshSpec[] = []
  const tubeLen = p.rackWidth * 0.56
  parts.push({
    geometry: new T.CylinderGeometry(14, 14, tubeLen, seg),
    color: '#4e5563',
  })
  parts.push({
    geometry: cylZ(22, 22, 46, seg),
    color: 'accent',
  })

  const bootLen = Math.max(24, p.rackWidth * 0.14)
  const rodLen = Math.max(16, (p.rackWidth - tubeLen) / 2)
  for (const sy of [-1, 1]) {
    // Convoluted rack boot ribs
    for (let r = 0; r < 3; r++) {
      parts.push({
        geometry: new T.CylinderGeometry(16 - r * 1.8, 13 - r * 1.5, bootLen / 3, seg),
        color: '#232730',
        position: [0, sy * (tubeLen / 2 + (r + 0.5) * (bootLen / 3)), 0],
        rotation: [sy > 0 ? 0 : 180, 0, 0],
      })
    }
    parts.push({
      geometry: new T.CylinderGeometry(6, 6, rodLen, 14),
      color: '#c5ccd8',
      position: [0, sy * (tubeLen / 2 + rodLen / 2), 0],
    })
    parts.push({
      geometry: new T.CylinderGeometry(11, 11, 16, 16),
      color: '#5f6775',
      position: [0, sy * (p.rackWidth / 2), 0],
      rotation: [0, 0, 90],
    })
  }

  // Steering column U-joint + shaft along (+cos(a), 0, +sin(a))
  const rad = p.columnAngle * DEG
  const dx = Math.cos(rad)
  const dz = Math.sin(rad)
  const rotY = 90 - p.columnAngle
  parts.push({
    geometry: cylZ(p.shaftDiameter * 0.85, p.shaftDiameter * 0.85, 38, 14),
    color: '#5b6373',
    position: [dx * 19, 0, dz * 19],
    rotation: [0, rotY, 0],
  })
  parts.push({
    geometry: cylZ(p.shaftDiameter / 2, p.shaftDiameter / 2, p.shaftLength, seg),
    color: '#dce2ec',
    position: [dx * (p.shaftLength / 2), 0, dz * (p.shaftLength / 2)],
    rotation: [0, rotY, 0],
  })

  // Steering wheel at top of column + center horn pad + red top marker stripe
  const topX = dx * p.shaftLength
  const topZ = dz * p.shaftLength
  const gripTube = 26
  const majorR = Math.max(20, (p.wheelDiameter - gripTube) / 2)
  parts.push({
    geometry: new T.TorusGeometry(majorR, gripTube / 2, 16, seg),
    color: '#23262e',
    position: [topX, 0, topZ],
    rotation: [0, rotY, 0],
  })
  parts.push({
    geometry: cylZ(28, 28, 24, seg),
    color: '#343944',
    position: [topX, 0, topZ],
    rotation: [0, rotY, 0],
  })
  parts.push({
    geometry: cylZ(16, 16, 28, seg),
    color: 'accent',
    position: [topX, 0, topZ],
    rotation: [0, rotY, 0],
  })
  // 3 spokes
  for (const aDeg of [0, 120, 240]) {
    const a = aDeg * DEG
    const lx = Math.cos(a) * (majorR * 0.5)
    const ly = Math.sin(a) * (majorR * 0.5)
    const wx = topX + lx * Math.cos(rotY * DEG)
    const wz = topZ - lx * Math.sin(rotY * DEG)
    parts.push({
      geometry: new T.BoxGeometry(majorR, 18, 6),
      color: 'accent',
      position: [wx, ly, wz],
      rotation: [0, rotY, aDeg],
    })
  }
  return parts
}
