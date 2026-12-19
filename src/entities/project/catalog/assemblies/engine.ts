import * as T from 'three'
import { DEG, roundedRectShape, cylZ } from './meshPrimitives'
import type { ObjectCatalogEntry, PartMeshSpec } from './contracts'

export const engineCatalogEntry: ObjectCatalogEntry = {
  type: 'engine',
  category: 'object',
  label: 'Двигатель',
  shortDesc: 'Картер, цилиндр с рёбрами и вал отбора',
  defaultName: 'Двигатель',
  defaultColor: '#f2543e',
  orientation: {
    front: [-1, 0, 0],
    up: [0, 0, 1],
    summary: 'Вал отбора (PTO) выходит в +Y, ручной стартер в −Y, цилиндр наклонён к +X, опора снизу (−Z)',
  },
  defaults: {
    length: 320,
    width: 300,
    height: 320,
    shaftDiameter: 20,
    shaftLength: 65,
    cylinderTilt: 25,
  },
  fields: [
    { key: 'length', label: 'Длина X', unit: 'мм', min: 100, max: 1200, sliderMin: 150, sliderMax: 700, step: 5 },
    { key: 'width', label: 'Ширина Y', unit: 'мм', min: 100, max: 1000, sliderMin: 140, sliderMax: 650, step: 5 },
    { key: 'height', label: 'Высота Z', unit: 'мм', min: 100, max: 1200, sliderMin: 150, sliderMax: 700, step: 5 },
    { key: 'shaftDiameter', label: 'Диаметр вала', unit: 'мм', min: 8, max: 80, sliderMin: 10, sliderMax: 50, step: 1 },
    { key: 'shaftLength', label: 'Вылет вала', unit: 'мм', min: 10, max: 250, sliderMin: 15, sliderMax: 150, step: 2 },
    { key: 'cylinderTilt', label: 'Наклон цилиндра', unit: '°', min: -45, max: 90, sliderMin: -45, sliderMax: 90, step: 1 },
  ],
}

export function buildEngineParts(p: Record<string, number>, seg: number): PartMeshSpec[] {
  const parts: PartMeshSpec[] = []
  const baseH = Math.max(10, p.height * 0.05)
  const caseW = p.width * 0.66
  const caseL = p.length * 0.58
  const caseH = p.height * 0.38
  const caseZ = -p.height * 0.22

  // Mounting base rails + 4 corner bolt lugs
  parts.push({
    geometry: new T.BoxGeometry(p.length * 0.78, p.width * 0.72, baseH),
    color: '#464d5a',
    position: [0, 0, -p.height / 2 + baseH / 2],
    showEdges: true,
    edgeAngle: 35,
  })
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      parts.push({
        geometry: cylZ(8, 8, baseH + 5, 6),
        color: '#dce2ec',
        position: [sx * (p.length * 0.33), sy * (p.width * 0.28), -p.height / 2 + baseH / 2 + 2.5],
      })
    }
  }

  // Cast aluminum crankcase + bevelled side cover on PTO (+Y)
  parts.push({
    geometry: new T.BoxGeometry(caseL, caseW, caseH),
    color: '#9ca6b6',
    position: [0, 0, caseZ],
    showEdges: true,
    edgeAngle: 35,
  })
  const coverGeo = new T.ExtrudeGeometry(roundedRectShape(caseL * 0.88, caseH * 0.88, Math.min(18, caseH * 0.2)), {
    depth: 12,
    bevelEnabled: false,
    curveSegments: 12,
  })
  coverGeo.translate(0, 0, -6)
  coverGeo.rotateX(Math.PI / 2)
  parts.push({
    geometry: coverGeo,
    color: '#adb7c7',
    position: [0, caseW / 2 - 2, caseZ],
    showEdges: true,
    edgeAngle: 35,
  })
  // PTO side cover perimeter bolts & angled oil filler plugs (front & rear)
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6
    parts.push({
      geometry: new T.CylinderGeometry(4, 4, 8, 6),
      color: '#dce2ec',
      position: [Math.cos(a) * (caseL * 0.34), caseW / 2 + 5, caseZ + Math.sin(a) * (caseH * 0.34)],
    })
  }
  for (const sx of [-1, 1]) {
    parts.push({
      geometry: new T.CylinderGeometry(9, 10, 18, 12),
      color: '#20242c',
      position: [sx * (caseL * 0.38), caseW * 0.42, caseZ - caseH * 0.24],
      rotation: [0, sx * 35, -sx * 25],
    })
  }

  // Recoil / blower fan shroud on -Y with radial louver slots, T-handle & red kill switch
  const shroudD = Math.min(caseL, caseH) * 0.96
  const shroudW = p.width * 0.16
  const shroudY = -(caseW / 2 + shroudW / 2)
  parts.push({
    geometry: new T.BoxGeometry(caseL * 0.9, shroudW * 0.82, caseH * 0.98),
    color: '#20232a',
    position: [0, shroudY + shroudW * 0.08, caseZ + caseH * 0.12],
    showEdges: true,
    edgeAngle: 35,
  })
  parts.push({
    geometry: new T.CylinderGeometry(shroudD / 2, shroudD * 0.54, shroudW, seg),
    color: '#1b1e24',
    position: [0, shroudY - 3, caseZ],
  })
  // Center recoil emblem in accent color
  parts.push({
    geometry: new T.CylinderGeometry(shroudD * 0.24, shroudD * 0.24, 5, seg),
    color: 'accent',
    position: [0, shroudY - shroudW / 2 - 4, caseZ],
  })
  // Radial cooling louver ribs around recoil face
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI * 2) / 12
    const lr = shroudD * 0.36
    parts.push({
      geometry: new T.BoxGeometry(shroudD * 0.16, 4, 3.5),
      color: '#343a46',
      position: [Math.cos(a) * lr, shroudY - shroudW / 2 - 2, caseZ + Math.sin(a) * lr],
      rotation: [0, -(a * 180) / Math.PI, 0],
    })
  }
  // Pull-starter T-handle grip
  const gripX = -shroudD * 0.32
  const gripZ = caseZ + shroudD * 0.34
  parts.push({
    geometry: new T.CylinderGeometry(4, 4, 18, 10),
    color: '#2b303a',
    position: [gripX, shroudY - 12, gripZ],
    rotation: [0, 35, 0],
  })
  parts.push({
    geometry: new T.BoxGeometry(46, 14, 16),
    color: '#1b1e24',
    position: [gripX - 6, shroudY - 22, gripZ + 6],
    rotation: [0, 35, 0],
    showEdges: true,
    edgeAngle: 35,
  })
  // Red engine stop switch knob on front edge
  parts.push({
    geometry: new T.CylinderGeometry(9, 10, 12, 12),
    color: '#e53935',
    position: [caseL * 0.44, shroudY - 8, caseZ + caseH * 0.18],
    rotation: [0, 0, -90],
  })

  // Tilted OHV cylinder barrel + fin stack + head + valve cover + spark plug
  const tiltRad = p.cylinderTilt * DEG
  const cylDist = caseH * 0.38
  const cylLen = p.height * 0.32
  const cylR = Math.min(p.length, p.width) * 0.175
  const finCount = 7
  const pushTilted = (
    geo: T.BufferGeometry,
    localX: number,
    localY: number,
    localZ: number,
    color: string,
    edges = false,
  ) => {
    const rx = Math.cos(tiltRad) * localX + Math.sin(tiltRad) * localZ
    const rz = -Math.sin(tiltRad) * localX + Math.cos(tiltRad) * localZ
    parts.push({
      geometry: geo,
      color,
      position: [rx, localY, caseZ + rz],
      rotation: [0, p.cylinderTilt, 0],
      showEdges: edges,
      edgeAngle: 35,
    })
  }

  pushTilted(cylZ(cylR, cylR, cylLen, seg), 0, 0, cylDist + cylLen * 0.3, '#7b8596')
  for (let i = 0; i < finCount; i++) {
    const fz = cylDist + (i / (finCount - 1)) * (cylLen * 0.72)
    pushTilted(new T.BoxGeometry(cylR * 2.55, cylR * 2.45, 3.8), 0, 0, fz, '#949eae', true)
  }
  const headZ = cylDist + cylLen * 0.88
  pushTilted(new T.BoxGeometry(cylR * 2.75, cylR * 2.55, p.height * 0.15), 0, 0, headZ, '#7e8899', true)
  // Stamped OHV rocker cover + 4 corner bolts
  const valveZ = headZ + p.height * 0.115
  pushTilted(new T.BoxGeometry(cylR * 2.2, cylR * 2.05, p.height * 0.085), 0, 0, valveZ, '#c4cddc', true)
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      pushTilted(cylZ(3.2, 3.2, 5, 6), sx * cylR * 0.78, sy * cylR * 0.72, valveZ + p.height * 0.045, '#5b6373')
    }
  }
  // Spark plug + boot sticking out from head front side
  pushTilted(cylZ(5, 5, 16, 8), cylR * 1.45, -cylR * 0.35, headZ, '#ffffff')
  pushTilted(cylZ(6.5, 6.5, 16, 12), cylR * 1.72, -cylR * 0.35, headZ + 6, '#e53935')

  // On-engine Fuel Tank (top-rear over crankcase/recoil) with weld seam lip + filler cap
  const tankL = p.length * 0.5
  const tankW = p.width * 0.5
  const tankH = p.height * 0.25
  const tankX = -p.length * 0.18
  const tankZ = caseZ + caseH * 0.5 + tankH * 0.62
  const tankBodyGeo = new T.ExtrudeGeometry(roundedRectShape(tankL, tankW, Math.min(20, tankW * 0.22)), {
    depth: tankH,
    bevelEnabled: false,
    curveSegments: 14,
  })
  tankBodyGeo.translate(0, 0, -tankH / 2)
  parts.push({
    geometry: tankBodyGeo,
    color: '#20232a',
    position: [tankX, 0, tankZ],
    showEdges: true,
    edgeAngle: 35,
  })
  const tankRimGeo = new T.ExtrudeGeometry(roundedRectShape(tankL + 10, tankW + 10, Math.min(22, tankW * 0.24)), {
    depth: 5,
    bevelEnabled: false,
    curveSegments: 12,
  })
  tankRimGeo.translate(0, 0, -2.5)
  parts.push({
    geometry: tankRimGeo,
    color: '#343a46',
    position: [tankX, 0, tankZ - tankH * 0.1],
  })
  parts.push({
    geometry: cylZ(22, 24, 15, seg),
    color: '#171a20',
    position: [tankX + tankL * 0.14, tankW * 0.12, tankZ + tankH / 2 + 7],
  })

  // Exhaust Muffler box with slotted heat shield (above tilted cylinder)
  const mufL = p.length * 0.34
  const mufW = p.width * 0.32
  const mufH = p.height * 0.24
  const mufX = Math.sin(tiltRad) * (headZ + 22) + mufL * 0.28
  const mufY = mufW * 0.28
  const mufZ = caseZ + Math.cos(tiltRad) * (headZ + 22) + mufH * 0.42
  parts.push({
    geometry: new T.BoxGeometry(mufL, mufW, mufH),
    color: '#1d2027',
    position: [mufX, mufY, mufZ],
    showEdges: true,
    edgeAngle: 35,
  })
  // Louver cooling slots across heat shield
  for (let i = -2; i <= 2; i++) {
    parts.push({
      geometry: new T.BoxGeometry(mufL * 0.72, mufW + 3, 4),
      color: '#363c48',
      position: [mufX, mufY, mufZ + i * (mufH * 0.16)],
    })
  }
  // Exhaust pipe stub connecting head to muffler
  parts.push({
    geometry: cylZ(11, 11, 34, 14),
    color: '#768091',
    position: [mufX - mufL * 0.28, mufY * 0.6, mufZ - mufH * 0.55],
    rotation: [0, p.cylinderTilt * 0.6, 0],
  })

  // Air Filter Box + Carburetor with brass float bowl (-Y/+X side behind fuel tank)
  const afX = Math.sin(tiltRad) * (cylDist + cylLen * 0.5) - p.length * 0.04
  const afY = -caseW * 0.36
  const afZ = caseZ + caseH * 0.55 + p.height * 0.15
  parts.push({
    geometry: new T.BoxGeometry(p.length * 0.26, p.width * 0.26, p.height * 0.22),
    color: '#20242c',
    position: [afX, afY, afZ],
    showEdges: true,
    edgeAngle: 35,
  })
  // Wing-nut on air filter top
  parts.push({
    geometry: cylZ(7, 7, 10, 8),
    color: '#15181d',
    position: [afX, afY, afZ + p.height * 0.11 + 5],
  })
  // Carburetor throat & brass float bowl underneath
  parts.push({
    geometry: new T.BoxGeometry(28, 28, 28),
    color: '#aeb8c9',
    position: [afX, afY, afZ - p.height * 0.15],
    showEdges: true,
    edgeAngle: 35,
  })
  parts.push({
    geometry: cylZ(13, 10, 18, 16),
    color: '#d8aa4c',
    position: [afX, afY, afZ - p.height * 0.21],
  })

  // PTO Flange Boss (4-bolt pattern) + Keyed Output Shaft along +Y
  const flangeR = Math.max(p.shaftDiameter * 1.1, 34)
  parts.push({
    geometry: new T.CylinderGeometry(flangeR, flangeR, 14, seg),
    color: '#8f99aa',
    position: [0, caseW / 2 + 7, caseZ],
  })
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      parts.push({
        geometry: new T.CylinderGeometry(3.2, 3.2, 8, 6),
        color: '#dce2ec',
        position: [sx * flangeR * 0.62, caseW / 2 + 12, caseZ + sz * flangeR * 0.62],
      })
    }
  }
  parts.push({
    geometry: new T.CylinderGeometry(p.shaftDiameter / 2, p.shaftDiameter / 2, p.shaftLength, seg),
    color: '#dce2ec',
    position: [0, caseW / 2 + p.shaftLength / 2, caseZ],
  })
  // Machined keyway slot on top of PTO shaft
  parts.push({
    geometry: new T.BoxGeometry(Math.max(4, p.shaftDiameter * 0.24), Math.max(10, p.shaftLength * 0.72), 3),
    color: '#464d5a',
    position: [0, caseW / 2 + p.shaftLength * 0.56, caseZ + p.shaftDiameter * 0.45],
  })
  return parts
}
