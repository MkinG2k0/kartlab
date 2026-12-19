import * as T from 'three'
import { axleProfile, sprocketDisk } from '../drive'
import { DEG } from './meshPrimitives'
import type { ObjectCatalogEntry, PartMeshSpec } from './contracts'

export const rearAxleCatalogEntry: ObjectCatalogEntry = {
  type: 'rear_axle',
  category: 'object',
  label: 'Задний вал',
  shortDesc: 'Ось со звездой, тормозным диском и суппортом',
  defaultName: 'Задний вал',
  defaultColor: '#f2543e',
  orientation: {
    front: [-1, 0, 0],
    up: [0, 0, 1],
    summary: 'Вал вдоль Y (лево −Y, право +Y); звезда в sprocketPos, тормозной диск и суппорт в brakePos (угол caliperAngle° в XZ)',
  },
  defaults: {
    length: 960,
    shaftDiameter: 30,
    sprocketPos: 160,
    sprocketDiameter: 180,
    sprocketTeeth: 42,
    sprocketThickness: 6,
    brakePos: -180,
    discDiameter: 180,
    discThickness: 6,
    caliperSize: 64,
    caliperAngle: 45,
    bearingSpan: 480,
    bearingAngle: 0,
  },
  fields: [
    { key: 'length', label: 'Длина вала Y', unit: 'мм', min: 300, max: 2000, sliderMin: 500, sliderMax: 1500, step: 10 },
    { key: 'shaftDiameter', label: 'Диаметр вала', unit: 'мм', min: 16, max: 60, sliderMin: 20, sliderMax: 50, step: 1 },
    {
      key: 'sprocketPos',
      label: 'Положение звезды Y',
      unit: 'мм',
      min: -950,
      max: 950,
      sliderMin: -420,
      sliderMax: 420,
      step: 5,
      hint: 'Сдвиг звезды вдоль вала (−Y влево / +Y вправо)',
    },
    { key: 'sprocketDiameter', label: 'Диаметр звезды', unit: 'мм', min: 70, max: 360, sliderMin: 80, sliderMax: 320, step: 5 },
    { key: 'sprocketTeeth', label: 'Зубьев звезды', min: 16, max: 72, sliderMin: 18, sliderMax: 64, integer: true, step: 2 },
    { key: 'sprocketThickness', label: 'Толщина звезды', unit: 'мм', min: 3, max: 16, sliderMin: 4, sliderMax: 12, step: 1 },
    {
      key: 'brakePos',
      label: 'Положение тормоза Y',
      unit: 'мм',
      min: -950,
      max: 950,
      sliderMin: -420,
      sliderMax: 420,
      step: 5,
      hint: 'Сдвиг тормозного диска и суппорта вдоль вала',
    },
    { key: 'discDiameter', label: 'Диаметр торм. диска', unit: 'мм', min: 100, max: 340, sliderMin: 110, sliderMax: 300, step: 5 },
    { key: 'discThickness', label: 'Толщина диска', unit: 'мм', min: 3, max: 16, sliderMin: 3, sliderMax: 12, step: 0.5 },
    { key: 'caliperSize', label: 'Размер суппорта', unit: 'мм', min: 40, max: 140, sliderMin: 42, sliderMax: 120, step: 2 },
    {
      key: 'caliperAngle',
      label: 'Угол суппорта',
      unit: '°',
      min: -180,
      max: 180,
      sliderMin: -180,
      sliderMax: 180,
      step: 5,
      hint: 'Поворот суппорта вокруг диска в плоскости XZ',
    },
    {
      key: 'bearingSpan',
      label: 'Разнос подшипников',
      unit: 'мм',
      min: 0,
      max: 1800,
      sliderMin: 0,
      sliderMax: 1000,
      step: 10,
      hint: '0 = без подшипников, >0 = пара корпусов на ±разнос/2',
    },
    {
      key: 'bearingAngle',
      label: 'Угол подшипников',
      unit: '°',
      min: -180,
      max: 180,
      sliderMin: -180,
      sliderMax: 180,
      step: 15,
      hint: '0° = опора снизу, 180° = вверх ногами (под рамой), ±90° = сбоку',
    },
  ],
}

export function buildRearAxleParts(p: Record<string, number>, seg: number): PartMeshSpec[] {
  const parts: PartMeshSpec[] = []
  const shaftR = p.shaftDiameter / 2

  // Main brushed-steel axle shaft along Y
  parts.push({
    geometry: new T.CylinderGeometry(shaftR, shaftR, p.length, seg),
    color: '#c7d0de',
    showEdges: true,
    edgeAngle: 40,
  })

  // Keyway strip along +Z
  parts.push({
    geometry: new T.BoxGeometry(Math.min(6, shaftR * 0.45), p.length * 0.72, 3),
    color: '#323844',
    position: [0, 0, shaftR - 0.8],
  })

  // Axle end shoulder collars & hex locknuts
  for (const sy of [-1, 1]) {
    parts.push({
      geometry: new T.CylinderGeometry(shaftR + 4, shaftR + 4, 8, seg),
      color: '#8e98aa',
      position: [0, sy * (p.length / 2 - 22), 0],
      showEdges: true,
      edgeAngle: 40,
    })
    parts.push({
      geometry: new T.CylinderGeometry(shaftR * 0.85, shaftR * 0.85, 14, 6),
      color: '#dde3ed',
      position: [0, sy * (p.length / 2 - 9), 0],
      showEdges: true,
      edgeAngle: 35,
    })
  }

  // Toothed chain sprocket at y = p.sprocketPos
  const profile = axleProfile(p)
  const { carrierR } = profile
  const spGeo = sprocketDisk(profile, p.sprocketThickness)
  parts.push({
    geometry: spGeo,
    color: '#c8d0dc',
    position: [0, p.sprocketPos, 0],
    showEdges: true,
    edgeAngle: 35,
  })

  // Sprocket carrier hub & hex bolts
  parts.push({
    geometry: new T.CylinderGeometry(carrierR, carrierR, p.sprocketThickness + 22, seg),
    color: '#2c313d',
    position: [0, p.sprocketPos, 0],
    showEdges: true,
    edgeAngle: 35,
  })
  const spBoltR = (carrierR + shaftR) * 0.55
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6
    parts.push({
      geometry: new T.CylinderGeometry(3.4, 3.4, p.sprocketThickness + 26, 6),
      color: '#dde3ed',
      position: [Math.cos(a) * spBoltR, p.sprocketPos, Math.sin(a) * spBoltR],
    })
  }

  // Brake disc + caliper at y = p.brakePos
  const dR = p.discDiameter / 2
  const dIr = Math.min(dR - 12, Math.max(shaftR + 8, dR * 0.42))
  const discShape = new T.Shape()
  discShape.absarc(0, 0, dR, 0, Math.PI * 2, false)
  const discHole = new T.Path()
  discHole.absarc(0, 0, dIr, 0, Math.PI * 2, true)
  discShape.holes.push(discHole)
  if (dR - dIr > 20) {
    const ventOrbit = (dR + dIr) * 0.52
    const ventR = Math.min(3.5, (dR - dIr) * 0.14)
    if (ventR >= 1.5) {
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI * 2) / 12
        const vh = new T.Path()
        vh.absarc(Math.cos(a) * ventOrbit, Math.sin(a) * ventOrbit, ventR, 0, Math.PI * 2, true)
        discShape.holes.push(vh)
      }
    }
  }
  const discGeo = new T.ExtrudeGeometry(discShape, {
    depth: p.discThickness,
    bevelEnabled: false,
    curveSegments: seg,
  })
  discGeo.translate(0, 0, -p.discThickness / 2)
  discGeo.rotateX(Math.PI / 2)
  parts.push({
    geometry: discGeo,
    color: '#cfd6e2',
    position: [0, p.brakePos, 0],
    showEdges: true,
    edgeAngle: 35,
  })

  // Brake hub hat
  const hatShape = new T.Shape()
  hatShape.absarc(0, 0, dIr + 4, 0, Math.PI * 2, false)
  const hatBore = new T.Path()
  hatBore.absarc(0, 0, shaftR, 0, Math.PI * 2, true)
  hatShape.holes.push(hatBore)
  const hatGeo = new T.ExtrudeGeometry(hatShape, {
    depth: p.discThickness + 16,
    bevelEnabled: false,
    curveSegments: seg,
  })
  hatGeo.translate(0, 0, -(p.discThickness + 16) / 2)
  hatGeo.rotateX(Math.PI / 2)
  parts.push({
    geometry: hatGeo,
    color: '#2c313d',
    position: [0, p.brakePos, 0],
    showEdges: true,
    edgeAngle: 35,
  })
  const brBoltR = (dIr + shaftR) * 0.52
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6
    parts.push({
      geometry: new T.CylinderGeometry(3.2, 3.2, p.discThickness + 19, 6),
      color: '#dde3ed',
      position: [Math.cos(a) * brBoltR, p.brakePos, Math.sin(a) * brBoltR],
    })
  }

  // Caliper body + piston bosses + brass banjo port
  const calRad = p.caliperAngle * DEG
  const calDist = dR - p.caliperSize * 0.12
  const calW = p.caliperSize
  const calH = p.caliperSize * 0.65
  const calY = Math.max(p.discThickness + 28, p.caliperSize * 0.68)
  parts.push({
    geometry: new T.BoxGeometry(calW, calY, calH),
    color: 'accent',
    position: [Math.cos(calRad) * calDist, p.brakePos, Math.sin(calRad) * calDist],
    rotation: [0, -p.caliperAngle + 90, 0],
    showEdges: true,
    edgeAngle: 35,
  })
  for (const sy of [-1, 1]) {
    parts.push({
      geometry: new T.CylinderGeometry(p.caliperSize * 0.2, p.caliperSize * 0.2, 8, 16),
      color: '#b7c0cf',
      position: [Math.cos(calRad) * (calDist - 6), p.brakePos + sy * (calY / 2 + 2), Math.sin(calRad) * (calDist - 6)],
    })
  }
  const banjoR = p.discDiameter * 0.45 + p.caliperSize * 0.25
  parts.push({
    geometry: new T.CylinderGeometry(4.5, 4.5, 10, 10),
    color: '#e5b84b',
    position: [Math.cos(calRad) * banjoR, p.brakePos, Math.sin(calRad) * banjoR],
    rotation: [0, -p.caliperAngle + 90, 0],
  })

  // Pillow-block bearings
  if (p.bearingSpan > 0) {
    const bOutR = shaftR + 14
    const ringShape = new T.Shape()
    ringShape.absarc(0, 0, bOutR, 0, Math.PI * 2, false)
    const ringBore = new T.Path()
    ringBore.absarc(0, 0, shaftR + 3, 0, Math.PI * 2, true)
    ringShape.holes.push(ringBore)
    const housingBase = new T.ExtrudeGeometry(ringShape, {
      depth: 26,
      bevelEnabled: false,
      curveSegments: seg,
    })
    housingBase.translate(0, 0, -13)
    housingBase.rotateX(Math.PI / 2)

    const bRad = p.bearingAngle * DEG
    const cb = Math.cos(bRad)
    const sb = Math.sin(bRad)
    const rotY = (lx: number, lz: number): [number, number] => [lx * cb + lz * sb, -lx * sb + lz * cb]
    const [footX, footZ] = rotY(0, -(bOutR + 3))

    for (const sy of [-1, 1]) {
      const by = sy * (p.bearingSpan / 2)
      parts.push({
        geometry: housingBase.clone(),
        color: '#383f4d',
        position: [0, by, 0],
        showEdges: true,
        edgeAngle: 35,
      })
      parts.push({
        geometry: new T.CylinderGeometry(shaftR + 3.5, shaftR + 3.5, 32, seg),
        color: '#9aa4b5',
        position: [0, by, 0],
      })
      parts.push({
        geometry: new T.BoxGeometry(bOutR * 2.5, 28, 12),
        color: '#383f4d',
        position: [footX, by, footZ],
        rotation: [0, p.bearingAngle, 0],
        showEdges: true,
        edgeAngle: 35,
      })
      for (const sx of [-1, 1]) {
        const boltGeo = new T.CylinderGeometry(3.5, 3.5, 16, 6)
        boltGeo.rotateX(Math.PI / 2)
        const [bx, bz] = rotY(sx * (bOutR * 0.9), -(bOutR - 1))
        parts.push({
          geometry: boltGeo,
          color: '#dde3ed',
          position: [bx, by, bz],
          rotation: [0, p.bearingAngle, 0],
        })
      }
    }
    housingBase.dispose()
  }

  return parts
}
