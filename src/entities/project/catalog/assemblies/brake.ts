import * as T from 'three'
import { DEG } from './meshPrimitives'
import type { ObjectCatalogEntry, PartMeshSpec } from './contracts'

export const brakeCatalogEntry: ObjectCatalogEntry = {
  type: 'brake',
  category: 'object',
  label: 'Тормозной диск + суппорт',
  shortDesc: 'Тормозной ротор и суппорт под обод колеса',
  defaultName: 'Тормоз',
  defaultColor: '#f2543e',
  orientation: {
    front: [-1, 0, 0],
    up: [0, 0, 1],
    summary: 'Диск в плоскости XZ (ось вдоль Y), суппорт в плоскости XZ под углом caliperAngle',
  },
  defaults: {
    discDiameter: 220,
    discThickness: 6,
    boreDiameter: 58,
    caliperSize: 62,
    caliperAngle: 45,
  },
  fields: [
    { key: 'discDiameter', label: 'Диаметр диска', unit: 'мм', min: 100, max: 420, sliderMin: 140, sliderMax: 360, step: 2 },
    { key: 'discThickness', label: 'Толщина диска', unit: 'мм', min: 3, max: 36, sliderMin: 4, sliderMax: 28, step: 0.5 },
    { key: 'boreDiameter', label: 'ЦО ступицы', unit: 'мм', min: 15, max: 200, sliderMin: 25, sliderMax: 120, step: 1 },
    { key: 'caliperSize', label: 'Размер суппорта', unit: 'мм', min: 30, max: 140, sliderMin: 40, sliderMax: 110, step: 2 },
    { key: 'caliperAngle', label: 'Угол суппорта', unit: '°', min: 0, max: 360, sliderMin: 0, sliderMax: 360, step: 5 },
  ],
}

export function buildBrakeParts(p: Record<string, number>, seg: number): PartMeshSpec[] {
  const parts: PartMeshSpec[] = []
  const r = p.discDiameter / 2
  const ir = Math.min(r - 12, Math.max(p.boreDiameter / 2 + 8, r * 0.42))
  const ring = new T.Shape()
  ring.absarc(0, 0, r, 0, Math.PI * 2, false)
  const hole = new T.Path()
  hole.absarc(0, 0, ir, 0, Math.PI * 2, true)
  ring.holes.push(hole)
  const discGeo = new T.ExtrudeGeometry(ring, {
    depth: p.discThickness,
    bevelEnabled: false,
    curveSegments: seg,
  })
  discGeo.translate(0, 0, -p.discThickness / 2)
  discGeo.rotateX(Math.PI / 2)
  parts.push({
    geometry: discGeo,
    color: '#cfd6e2',
    showEdges: true,
    edgeAngle: 35,
  })

  // Inner hub hat
  const hatShape = new T.Shape()
  hatShape.absarc(0, 0, ir + 4, 0, Math.PI * 2, false)
  const boreHole = new T.Path()
  boreHole.absarc(0, 0, p.boreDiameter / 2, 0, Math.PI * 2, true)
  hatShape.holes.push(boreHole)
  const hatGeo = new T.ExtrudeGeometry(hatShape, {
    depth: p.discThickness + 12,
    bevelEnabled: false,
    curveSegments: seg,
  })
  hatGeo.translate(0, 0, -(p.discThickness + 12) / 2)
  hatGeo.rotateX(Math.PI / 2)
  parts.push({
    geometry: hatGeo,
    color: '#2c313d',
    showEdges: true,
    edgeAngle: 35,
  })

  // Rotor mounting bolts
  const boltR = (ir + p.boreDiameter / 2) / 2
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6
    parts.push({
      geometry: new T.CylinderGeometry(3.2, 3.2, p.discThickness + 15, 6),
      color: '#dde3ed',
      position: [Math.cos(a) * boltR, 0, Math.sin(a) * boltR],
    })
  }

  // Caliper body straddling disc edge
  const calRad = p.caliperAngle * DEG
  const calDist = r - p.caliperSize * 0.12
  const calW = p.caliperSize
  const calH = p.caliperSize * 0.65
  const calY = Math.max(p.discThickness + 28, p.caliperSize * 0.68)
  parts.push({
    geometry: new T.BoxGeometry(calW, calY, calH),
    color: 'accent',
    position: [Math.cos(calRad) * calDist, 0, Math.sin(calRad) * calDist],
    rotation: [0, -p.caliperAngle + 90, 0],
    showEdges: true,
    edgeAngle: 35,
  })
  // Caliper piston bosses
  for (const sy of [-1, 1]) {
    parts.push({
      geometry: new T.CylinderGeometry(p.caliperSize * 0.2, p.caliperSize * 0.2, 8, 16),
      color: '#b7c0cf',
      position: [Math.cos(calRad) * (calDist - 6), sy * (calY / 2 + 2), Math.sin(calRad) * (calDist - 6)],
    })
  }
  return parts
}
