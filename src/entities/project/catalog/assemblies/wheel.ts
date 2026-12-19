import * as T from 'three'
import { ringGeometryY } from './meshPrimitives'
import type { ObjectCatalogEntry, PartMeshSpec } from './contracts'

export const wheelCatalogEntry: ObjectCatalogEntry = {
  type: 'wheel',
  category: 'object',
  label: 'Колесо',
  shortDesc: 'Шина + диск + ступица с болтами',
  defaultName: 'Колесо',
  defaultColor: '#ffbe18',
  orientation: {
    front: [-1, 0, 0],
    up: [0, 0, 1],
    summary: 'Ось вращения вдоль Y; ступица и болты смотрят в +Y (наружу для правой стороны)',
  },
  defaults: {
    diameter: 410,
    width: 200,
    rimDiameter: 180,
    hubDiameter: 90,
    offset: 0,
    bolts: 4,
  },
  fields: [
    { key: 'diameter', label: 'Диаметр шины', unit: 'мм', min: 100, max: 1200, sliderMin: 150, sliderMax: 750, step: 5 },
    { key: 'width', label: 'Ширина', unit: 'мм', min: 30, max: 500, sliderMin: 60, sliderMax: 360, step: 5 },
    { key: 'rimDiameter', label: 'Диаметр диска', unit: 'мм', min: 50, max: 900, sliderMin: 80, sliderMax: 450, step: 5 },
    { key: 'hubDiameter', label: 'Диаметр ступицы', unit: 'мм', min: 20, max: 400, sliderMin: 30, sliderMax: 220, step: 2 },
    { key: 'offset', label: 'Вылет ET', unit: 'мм', min: -200, max: 200, sliderMin: -120, sliderMax: 120, step: 2 },
    { key: 'bolts', label: 'Болтов', min: 3, max: 8, integer: true, step: 1 },
  ],
}

export function buildWheelParts(p: Record<string, number>, seg: number): PartMeshSpec[] {
  const parts: PartMeshSpec[] = []
  const rIn = p.rimDiameter / 2
  const rOut = p.diameter / 2
  const hw = p.width / 2
  const profile: T.Vector2[] = [
    new T.Vector2(rIn, -hw * 0.84),
    new T.Vector2(rIn + (rOut - rIn) * 0.35, -hw),
    new T.Vector2(rOut - Math.min(12, (rOut - rIn) * 0.2), -hw * 0.96),
    new T.Vector2(rOut, -hw * 0.78),
    new T.Vector2(rOut, hw * 0.78),
    new T.Vector2(rOut - Math.min(12, (rOut - rIn) * 0.2), hw * 0.96),
    new T.Vector2(rIn + (rOut - rIn) * 0.35, hw),
    new T.Vector2(rIn, hw * 0.84),
    new T.Vector2(rIn, -hw * 0.84),
  ]
  parts.push({ geometry: new T.LatheGeometry(profile, seg), color: '#272a30' })

  // Rim barrel + inner/outer lip beads
  parts.push({
    geometry: ringGeometryY(p.rimDiameter + 6, Math.max(10, p.rimDiameter - 16), p.width * 0.78, seg),
    color: 'accent',
  })
  for (const sy of [-1, 1]) {
    const bead = new T.TorusGeometry(p.rimDiameter / 2 + 1, 3.5, 10, seg)
    bead.rotateX(Math.PI / 2)
    parts.push({
      geometry: bead,
      color: 'accent',
      position: [0, sy * (p.width * 0.39), 0],
    })
  }

  // Rim dish & spokes shifted by ET offset
  const dishW = Math.min(p.width * 0.12, 18)
  const spokeCount = Math.max(3, Math.round(p.bolts))
  parts.push({
    geometry: ringGeometryY(p.rimDiameter - 6, p.rimDiameter * 0.72, dishW, seg),
    color: 'accent',
    position: [0, p.offset, 0],
  })
  const spokeSpan = Math.max(12, p.rimDiameter * 0.38 - p.hubDiameter * 0.35)
  for (let i = 0; i < spokeCount; i++) {
    const a = (i * 2 * Math.PI) / spokeCount
    const midR = p.hubDiameter * 0.36 + spokeSpan * 0.45
    parts.push({
      geometry: new T.BoxGeometry(spokeSpan, dishW + 4, Math.max(12, p.rimDiameter * 0.1)),
      color: 'accent',
      position: [midR * Math.cos(a), p.offset, midR * Math.sin(a)],
      rotation: [0, - (a * 180) / Math.PI, 0],
      showEdges: true,
      edgeAngle: 35,
    })
  }

  // Hub + center dust cap + valve stem
  const hubLen = Math.max(24, p.width * 0.42)
  parts.push({
    geometry: new T.CylinderGeometry(p.hubDiameter / 2, p.hubDiameter / 2, hubLen, seg),
    color: '#5f6775',
    position: [0, p.offset, 0],
  })
  parts.push({
    geometry: new T.CylinderGeometry(p.hubDiameter * 0.24, p.hubDiameter * 0.27, 14, seg),
    color: '#2c323d',
    position: [0, p.offset + hubLen * 0.5 + 4, 0],
  })
  parts.push({
    geometry: new T.CylinderGeometry(3.2, 4, 18, 10),
    color: '#d4a64a',
    position: [p.rimDiameter * 0.42, p.offset + 12, 0],
    rotation: [0, 0, -25],
  })

  // Lug bolts & hex nuts
  const bolts = spokeCount
  const pcdR = p.hubDiameter * 0.36
  const boltR = Math.max(3, Math.min(8, p.hubDiameter * 0.08))
  const boltY = p.offset + hubLen * 0.5 + 3
  for (let i = 0; i < bolts; i++) {
    const a = (i * 2 * Math.PI) / bolts
    parts.push({
      geometry: new T.CylinderGeometry(boltR, boltR, 13, 6),
      color: '#dce2ec',
      position: [pcdR * Math.cos(a), boltY, pcdR * Math.sin(a)],
    })
  }
  return parts
}
