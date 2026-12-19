import * as T from 'three'
import { cylZ } from './meshPrimitives'
import type { ObjectCatalogEntry, PartMeshSpec } from './contracts'

export const gearboxCatalogEntry: ObjectCatalogEntry = {
  type: 'gearbox',
  category: 'object',
  label: 'Коробка / Вариатор',
  shortDesc: 'Редуктор или вариатор с входным/выходным валом',
  defaultName: 'Коробка',
  defaultColor: '#78b9fa',
  orientation: {
    front: [-1, 0, 0],
    up: [0, 0, 1],
    summary: 'Входной вал со стороны −Y, выходной вал выходит в +Y',
  },
  defaults: {
    length: 260,
    width: 140,
    height: 170,
    centerDistance: 150,
    shaftDiameter: 20,
    shaftLength: 55,
  },
  fields: [
    { key: 'length', label: 'Длина X', unit: 'мм', min: 60, max: 900, sliderMin: 100, sliderMax: 550, step: 5 },
    { key: 'width', label: 'Ширина Y', unit: 'мм', min: 40, max: 600, sliderMin: 60, sliderMax: 350, step: 5 },
    { key: 'height', label: 'Высота Z', unit: 'мм', min: 50, max: 600, sliderMin: 70, sliderMax: 380, step: 5 },
    {
      key: 'centerDistance',
      label: 'Межцентровое',
      unit: 'мм',
      min: 0,
      max: 600,
      sliderMin: 0,
      sliderMax: 350,
      step: 5,
      hint: '0 = корпус КПП, >0 = шкивы вариатора',
    },
    { key: 'shaftDiameter', label: 'Диаметр вала', unit: 'мм', min: 8, max: 80, sliderMin: 10, sliderMax: 50, step: 1 },
    { key: 'shaftLength', label: 'Вылет вала', unit: 'мм', min: 10, max: 250, sliderMin: 15, sliderMax: 150, step: 2 },
  ],
}

export function buildGearboxParts(p: Record<string, number>, seg: number): PartMeshSpec[] {
  const parts: PartMeshSpec[] = []
  const caseW = p.width * 0.85
  if (p.centerDistance > 0) {
    const endD = Math.min(p.height, p.length - p.centerDistance)
    const hx = p.centerDistance / 2
    parts.push({
      geometry: new T.BoxGeometry(p.centerDistance, caseW * 0.88, endD * 0.78),
      color: 'accent',
      showEdges: true,
      edgeAngle: 35,
    })
    for (const sx of [-1, 1]) {
      parts.push({
        geometry: new T.CylinderGeometry(endD / 2, endD / 2, caseW, seg),
        color: 'accent',
        position: [sx * hx, 0, 0],
      })
      // Sheave pulley flanges + V-belt ribs
      parts.push({
        geometry: new T.CylinderGeometry(endD * 0.44, endD * 0.34, caseW + 10, seg),
        color: '#6e7787',
        position: [sx * hx, 0, 0],
      })
      parts.push({
        geometry: new T.CylinderGeometry(endD * 0.22, endD * 0.22, caseW + 16, 16),
        color: '#252932',
        position: [sx * hx, 0, 0],
      })
    }
    // Visible V-belt top/bottom runs inside housing
    for (const sz of [-1, 1]) {
      parts.push({
        geometry: new T.BoxGeometry(p.centerDistance, Math.max(12, caseW * 0.26), 10),
        color: '#232730',
        position: [0, 0, sz * (endD * 0.36)],
      })
    }
    // Input collar & keyed output shaft
    parts.push({
      geometry: new T.CylinderGeometry(p.shaftDiameter * 0.85, p.shaftDiameter * 0.85, 22, seg),
      color: '#4e5563',
      position: [-hx, -(caseW / 2 + 11), 0],
    })
    parts.push({
      geometry: new T.CylinderGeometry(p.shaftDiameter / 2, p.shaftDiameter / 2, p.shaftLength, seg),
      color: '#dce2ec',
      position: [hx, caseW / 2 + p.shaftLength / 2, 0],
    })
    parts.push({
      geometry: new T.BoxGeometry(4, Math.max(10, p.shaftLength * 0.7), 3),
      color: '#464d5a',
      position: [hx, caseW / 2 + p.shaftLength * 0.55, p.shaftDiameter * 0.44],
    })
  } else {
    parts.push({
      geometry: new T.BoxGeometry(p.length, caseW, p.height),
      color: 'accent',
      showEdges: true,
      edgeAngle: 35,
    })
    // Cooling fins along gearbox side
    for (let i = -2; i <= 2; i++) {
      parts.push({
        geometry: new T.BoxGeometry(p.length * 0.76, caseW + 12, 4),
        color: '#6e7787',
        position: [0, 0, i * (p.height * 0.14)],
        showEdges: true,
        edgeAngle: 35,
      })
    }
    // Oil fill plug on top
    parts.push({
      geometry: cylZ(10, 10, 14, 6),
      color: '#d8aa4c',
      position: [p.length * 0.25, 0, p.height / 2 + 7],
    })
    parts.push({
      geometry: new T.CylinderGeometry(p.shaftDiameter * 0.85, p.shaftDiameter * 0.85, 20, seg),
      color: '#4e5563',
      position: [0, -(caseW / 2 + 10), 0],
    })
    parts.push({
      geometry: new T.CylinderGeometry(p.shaftDiameter / 2, p.shaftDiameter / 2, p.shaftLength, seg),
      color: '#dce2ec',
      position: [0, caseW / 2 + p.shaftLength / 2, 0],
    })
  }
  return parts
}
