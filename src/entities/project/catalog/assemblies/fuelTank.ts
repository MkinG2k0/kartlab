import * as T from 'three'
import { roundedRectShape, cylZ } from './meshPrimitives'
import type { ObjectCatalogEntry, PartMeshSpec } from './contracts'

export const fuelTankCatalogEntry: ObjectCatalogEntry = {
  type: 'fuel_tank',
  category: 'object',
  label: 'Топливный бак',
  shortDesc: 'Скруглённый бак с горловиной и кронштейнами',
  defaultName: 'Топливный бак',
  defaultColor: '#44d0a6',
  orientation: {
    front: [-1, 0, 0],
    up: [0, 0, 1],
    summary: 'Горловина сверху (+Z), краник снизу (−Z), длина по X',
  },
  defaults: {
    length: 260,
    width: 180,
    height: 155,
    cornerRadius: 24,
    capDiameter: 48,
    capHeight: 28,
  },
  fields: [
    { key: 'length', label: 'Длина X', unit: 'мм', min: 80, max: 1200, sliderMin: 100, sliderMax: 650, step: 5 },
    { key: 'width', label: 'Ширина Y', unit: 'мм', min: 60, max: 800, sliderMin: 80, sliderMax: 500, step: 5 },
    { key: 'height', label: 'Высота Z', unit: 'мм', min: 50, max: 600, sliderMin: 60, sliderMax: 400, step: 5 },
    { key: 'cornerRadius', label: 'Скругление', unit: 'мм', min: 0, max: 200, sliderMin: 0, sliderMax: 80, step: 1 },
    { key: 'capDiameter', label: 'Горловина Ø', unit: 'мм', min: 20, max: 120, sliderMin: 24, sliderMax: 90, step: 1 },
    { key: 'capHeight', label: 'Высота горловины', unit: 'мм', min: 8, max: 100, sliderMin: 10, sliderMax: 70, step: 1 },
  ],
}

export function buildFuelTankParts(p: Record<string, number>, seg: number): PartMeshSpec[] {
  const parts: PartMeshSpec[] = []
  const bodyGeo = new T.ExtrudeGeometry(roundedRectShape(p.length, p.width, p.cornerRadius), {
    depth: p.height,
    bevelEnabled: false,
    curveSegments: 16,
  })
  bodyGeo.translate(0, 0, -p.height / 2)
  parts.push({ geometry: bodyGeo, color: 'accent', showEdges: true, edgeAngle: 35 })

  // Horizontal weld seam flange
  const seamGeo = new T.ExtrudeGeometry(roundedRectShape(p.length + 6, p.width + 6, p.cornerRadius + 2), {
    depth: 7,
    bevelEnabled: false,
    curveSegments: 14,
  })
  seamGeo.translate(0, 0, -3.5)
  parts.push({ geometry: seamGeo, color: '#3a404d', showEdges: true, edgeAngle: 35 })

  // Filler neck + ribbed cap
  const neckH = p.capHeight * 0.45
  const capH = p.capHeight * 0.55
  parts.push({
    geometry: cylZ(p.capDiameter * 0.39, p.capDiameter * 0.39, neckH, seg),
    color: '#959fae',
    position: [0, 0, p.height / 2 + neckH / 2],
  })
  parts.push({
    geometry: cylZ(p.capDiameter / 2, p.capDiameter / 2, capH, 16),
    color: '#23272f',
    position: [0, 0, p.height / 2 + neckH + capH / 2],
  })
  parts.push({
    geometry: new T.BoxGeometry(p.capDiameter * 0.9, 6, 5),
    color: '#3c4350',
    position: [0, 0, p.height / 2 + p.capHeight + 2],
  })

  // Bottom brass fuel petcock valve
  parts.push({
    geometry: cylZ(7, 7, 22, 16),
    color: '#d8aa4c',
    position: [0, 0, -p.height / 2 - 11],
  })
  parts.push({
    geometry: new T.BoxGeometry(16, 6, 6),
    color: '#e53935',
    position: [6, 0, -p.height / 2 - 13],
  })

  // Side mounting tabs + bolts
  for (const sy of [-1, 1]) {
    parts.push({
      geometry: new T.BoxGeometry(p.length * 0.48, 20, 6),
      color: '#525966',
      position: [0, sy * (p.width / 2 + 10), -p.height * 0.34],
      showEdges: true,
      edgeAngle: 35,
    })
    for (const sx of [-1, 1]) {
      parts.push({
        geometry: cylZ(4, 4, 10, 6),
        color: '#dce2ec',
        position: [sx * (p.length * 0.16), sy * (p.width / 2 + 12), -p.height * 0.34 + 3],
      })
    }
  }
  return parts
}
