import * as T from 'three'
import { DEG } from './meshPrimitives'
import type { ObjectCatalogEntry, PartMeshSpec } from './contracts'

export const pedalsCatalogEntry: ObjectCatalogEntry = {
  type: 'pedals',
  category: 'object',
  label: 'Педальный узел',
  shortDesc: 'Газ, тормоз, (сцепление) и ГТЦ с бачком',
  defaultName: 'Педальный узел',
  defaultColor: '#ffbe18',
  orientation: {
    front: [-1, 0, 0],
    up: [0, 0, 1],
    summary: 'Накладки педалей смотрят к водителю (+X), рычаги наклонены вперёд (−X), ГТЦ впереди (−X)',
  },
  defaults: {
    pedalsCount: 2,
    width: 240,
    pedalHeight: 220,
    baseDepth: 160,
    angleDeg: 22,
    masterCyl: 1,
  },
  fields: [
    { key: 'pedalsCount', label: 'Педалей', min: 2, max: 3, integer: true, step: 1 },
    { key: 'width', label: 'Ширина', unit: 'мм', min: 100, max: 500, sliderMin: 140, sliderMax: 360, step: 5 },
    { key: 'pedalHeight', label: 'Высота рычагов', unit: 'мм', min: 100, max: 400, sliderMin: 140, sliderMax: 320, step: 5 },
    { key: 'baseDepth', label: 'Глубина базы', unit: 'мм', min: 60, max: 350, sliderMin: 80, sliderMax: 260, step: 5 },
    { key: 'angleDeg', label: 'Угол наклона', unit: '°', min: 0, max: 45, sliderMin: 0, sliderMax: 45, step: 1 },
    {
      key: 'masterCyl',
      label: 'ГТЦ с бачком',
      min: 0,
      max: 1,
      integer: true,
      step: 1,
      hint: '1 = с ГТЦ и бачком, 0 = только педали',
    },
  ],
}

export function buildPedalsParts(p: Record<string, number>, seg: number): PartMeshSpec[] {
  const parts: PartMeshSpec[] = []
  const count = Math.max(2, Math.min(3, Math.round(p.pedalsCount)))
  parts.push({
    geometry: new T.BoxGeometry(p.baseDepth, p.width, 6),
    color: '#343944',
    position: [0, 0, 3],
    showEdges: true,
    edgeAngle: 35,
  })
  // Pivot cross-tube & end brackets toward rear of base plate so forward-leaning arms stay over the base
  const armPivotX = p.baseDepth * 0.14
  const armPivotZ = 32
  parts.push({
    geometry: new T.CylinderGeometry(9, 9, p.width * 0.92, seg),
    color: '#6b7588',
    position: [armPivotX, 0, armPivotZ],
  })
  for (const sy of [-1, 1]) {
    parts.push({
      geometry: new T.BoxGeometry(46, 6, 46),
      color: '#4e5666',
      position: [armPivotX, sy * (p.width * 0.44), 26],
      showEdges: true,
      edgeAngle: 35,
    })
  }

  const tiltRad = p.angleDeg * DEG
  const armLen = p.pedalHeight
  const ys =
    count === 2
      ? [-p.width * 0.22, p.width * 0.24]
      : [-p.width * 0.3, 0, p.width * 0.3]

  ys.forEach((py, idx) => {
    const isBrake = (count === 2 && idx === 0) || (count === 3 && idx === 1)
    const isThrottle = idx === count - 1
    const cx = armPivotX - Math.sin(tiltRad) * (armLen * 0.5)
    const cz = armPivotZ + Math.cos(tiltRad) * (armLen * 0.5)
    parts.push({
      geometry: new T.BoxGeometry(16, 10, armLen),
      color: '#9aa4b5',
      position: [cx, py, cz],
      rotation: [0, -p.angleDeg, 0],
      showEdges: true,
      edgeAngle: 35,
    })
    const padH = isThrottle ? Math.max(60, armLen * 0.44) : Math.max(48, armLen * 0.25)
    const padW = isBrake ? Math.max(42, p.width * 0.24) : isThrottle ? Math.max(32, p.width * 0.14) : Math.max(38, p.width * 0.18)
    const padDist = isThrottle ? armLen * 0.78 : armLen * 0.9
    parts.push({
      geometry: new T.BoxGeometry(7, padW, padH),
      color: 'accent',
      position: [
        armPivotX - Math.sin(tiltRad) * padDist + Math.cos(tiltRad) * 9,
        py,
        armPivotZ + Math.cos(tiltRad) * padDist + Math.sin(tiltRad) * 9,
      ],
      rotation: [0, -p.angleDeg, 0],
      showEdges: true,
      edgeAngle: 35,
    })
  })

  if (p.masterCyl >= 1) {
    const brakeY = count === 2 ? -p.width * 0.22 : 0
    const mcX = -p.baseDepth / 2 - 58
    const mcZ = 52
    const cylGeo = new T.CylinderGeometry(16, 16, 110, seg)
    cylGeo.rotateZ(Math.PI / 2)
    parts.push({
      geometry: cylGeo,
      color: '#bcc5d4',
      position: [mcX, brakeY, mcZ],
    })
    const mcBackX = mcX + 55
    const armAtMcX = armPivotX - Math.sin(tiltRad) * 20
    const rodLen = Math.max(20, armAtMcX - mcBackX)
    const rodGeo = new T.CylinderGeometry(4.5, 4.5, rodLen, 12)
    rodGeo.rotateZ(Math.PI / 2)
    parts.push({
      geometry: rodGeo,
      color: '#7c8596',
      position: [(mcBackX + armAtMcX) / 2, brakeY, mcZ],
    })
    const resGeo = new T.CylinderGeometry(19, 18, 46, seg)
    resGeo.rotateX(Math.PI / 2)
    parts.push({
      geometry: resGeo,
      color: '#d9dfea',
      position: [mcX + 18, brakeY, mcZ + 40],
    })
    const capGeo = new T.CylinderGeometry(20, 20, 10, seg)
    capGeo.rotateX(Math.PI / 2)
    parts.push({
      geometry: capGeo,
      color: '#232730',
      position: [mcX + 18, brakeY, mcZ + 65],
    })
  }
  return parts
}
