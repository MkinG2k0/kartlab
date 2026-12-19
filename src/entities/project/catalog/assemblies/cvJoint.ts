import * as T from 'three'
import { DEG } from './meshPrimitives'
import type { ObjectCatalogEntry, PartMeshSpec } from './contracts'

export const cvJointCatalogEntry: ObjectCatalogEntry = {
  type: 'cv_joint',
  category: 'object',
  label: 'Граната (ШРУС)',
  shortDesc: 'ШРУС или приводной вал с двумя гранатами',
  defaultName: 'Граната',
  defaultColor: '#a68afc',
  orientation: {
    front: [-1, 0, 0],
    up: [0, 0, 1],
    summary: 'Вал ориентирован вдоль оси Y, шарнир изгибается в плоскости XY',
  },
  defaults: {
    jointDiameter: 78,
    jointLength: 80,
    shaftDiameter: 24,
    shaftLength: 320,
    articulationDeg: 0,
  },
  fields: [
    { key: 'jointDiameter', label: 'Диаметр гранаты', unit: 'мм', min: 30, max: 200, sliderMin: 40, sliderMax: 150, step: 1 },
    { key: 'jointLength', label: 'Длина корпуса', unit: 'мм', min: 30, max: 250, sliderMin: 35, sliderMax: 160, step: 1 },
    { key: 'shaftDiameter', label: 'Диаметр вала', unit: 'мм', min: 10, max: 80, sliderMin: 12, sliderMax: 55, step: 1 },
    {
      key: 'shaftLength',
      label: 'Длина привода',
      unit: 'мм',
      min: 0,
      max: 1200,
      sliderMin: 0,
      sliderMax: 750,
      step: 5,
      hint: '0 = одиночная граната, >0 = полуось с 2 гранатами',
    },
    { key: 'articulationDeg', label: 'Угол излома', unit: '°', min: -35, max: 35, sliderMin: -35, sliderMax: 35, step: 1 },
  ],
}

export function buildCvJointParts(p: Record<string, number>, seg: number): PartMeshSpec[] {
  const parts: PartMeshSpec[] = []
  const bellLen = p.jointLength * 0.58
  const bootLen = p.jointLength * 0.42

  const makeBootGeo = (rBig: number, rSmall: number, len: number) => {
    const pts: T.Vector2[] = [new T.Vector2(rBig * 0.96, -len / 2)]
    const ribs = 4
    for (let i = 0; i < ribs; i++) {
      const t0 = i / ribs
      const tMid = (i + 0.5) / ribs
      const rBase = rBig + (rSmall - rBig) * t0
      const rPeak = rBig + (rSmall - rBig) * tMid + (rBig - rSmall) * 0.14
      pts.push(new T.Vector2(rPeak, -len / 2 + tMid * len))
      pts.push(new T.Vector2(rBase * 0.92, -len / 2 + ((i + 1) / ribs) * len))
    }
    return new T.LatheGeometry(pts, seg)
  }

  if (p.shaftLength <= 0) {
    parts.push({
      geometry: new T.CylinderGeometry(p.jointDiameter / 2, p.jointDiameter * 0.42, bellLen, seg),
      color: 'accent',
      position: [0, -p.jointLength * 0.21, 0],
    })
    parts.push({
      geometry: makeBootGeo(p.jointDiameter * 0.46, p.shaftDiameter * 0.65, bootLen),
      color: '#252932',
      position: [0, p.jointLength * 0.21, 0],
    })
    parts.push({
      geometry: new T.CylinderGeometry(p.jointDiameter * 0.48, p.jointDiameter * 0.48, 5, seg),
      color: '#cfd6e2',
      position: [0, 0, 0],
    })
    parts.push({
      geometry: new T.CylinderGeometry(p.shaftDiameter / 2, p.shaftDiameter / 2, p.jointLength * 0.55, seg),
      color: '#dce2ec',
      position: [0, p.jointLength * 0.35, 0],
    })
    return parts
  }

  const half = p.shaftLength / 2
  const innerY = -half + bellLen / 2
  const outerY = half - bellLen / 2
  const centerBarLen = Math.max(20, p.shaftLength - bellLen * 2 - bootLen * 0.8)

  parts.push({
    geometry: new T.CylinderGeometry(p.shaftDiameter / 2, p.shaftDiameter / 2, centerBarLen, seg),
    color: '#7f8898',
  })
  // Inner bell + ribbed boot + clamp
  parts.push({
    geometry: new T.CylinderGeometry(p.jointDiameter * 0.44, p.jointDiameter / 2, bellLen, seg),
    color: 'accent',
    position: [0, innerY, 0],
  })
  parts.push({
    geometry: makeBootGeo(p.jointDiameter * 0.45, p.shaftDiameter * 0.65, bootLen),
    color: '#252932',
    position: [0, innerY + bellLen / 2 + bootLen / 2, 0],
  })
  parts.push({
    geometry: new T.CylinderGeometry(p.jointDiameter * 0.47, p.jointDiameter * 0.47, 5, seg),
    color: '#cfd6e2',
    position: [0, innerY + bellLen / 2 + 2, 0],
  })
  // Outer bell + ribbed boot + clamp (articulated around Z)
  const artRad = p.articulationDeg * DEG
  const jointPivotY = outerY - bellLen / 2
  const stubShift = bellLen / 2
  parts.push({
    geometry: new T.CylinderGeometry(p.jointDiameter / 2, p.jointDiameter * 0.44, bellLen, seg),
    color: 'accent',
    position: [Math.sin(artRad) * stubShift, jointPivotY + Math.cos(artRad) * stubShift, 0],
    rotation: [0, 0, -p.articulationDeg],
  })
  parts.push({
    geometry: makeBootGeo(p.jointDiameter * 0.45, p.shaftDiameter * 0.65, bootLen),
    color: '#252932',
    position: [0, jointPivotY - bootLen / 2, 0],
    rotation: [180, 0, 0],
  })
  parts.push({
    geometry: new T.CylinderGeometry(p.jointDiameter * 0.47, p.jointDiameter * 0.47, 5, seg),
    color: '#cfd6e2',
    position: [0, jointPivotY - 2, 0],
  })
  // End splined stubs
  parts.push({
    geometry: new T.CylinderGeometry(p.shaftDiameter * 0.45, p.shaftDiameter * 0.45, 24, 14),
    color: '#dce2ec',
    position: [0, -half - 8, 0],
  })
  parts.push({
    geometry: new T.CylinderGeometry(p.shaftDiameter * 0.45, p.shaftDiameter * 0.45, 24, 14),
    color: '#dce2ec',
    position: [
      Math.sin(artRad) * (bellLen + 8),
      jointPivotY + Math.cos(artRad) * (bellLen + 8),
      0,
    ],
    rotation: [0, 0, -p.articulationDeg],
  })
  return parts
}
