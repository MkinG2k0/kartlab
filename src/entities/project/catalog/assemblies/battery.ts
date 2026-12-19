import * as T from 'three'
import type { ObjectCatalogEntry, PartMeshSpec } from './contracts'

export const batteryCatalogEntry: ObjectCatalogEntry = {
  type: 'battery',
  category: 'object',
  label: 'Аккумулятор',
  shortDesc: 'Корпус АКБ с клеммами +/− и креплением',
  defaultName: 'Аккумулятор',
  defaultColor: '#78b9fa',
  orientation: {
    front: [-1, 0, 0],
    up: [0, 0, 1],
    summary: 'Дно на Z=0, крышка и клеммы сверху (+Z)',
  },
  defaults: {
    length: 195,
    width: 130,
    height: 175,
    terminalHeight: 20,
    holdDown: 1,
  },
  fields: [
    { key: 'length', label: 'Длина X', unit: 'мм', min: 70, max: 450, sliderMin: 100, sliderMax: 350, step: 5 },
    { key: 'width', label: 'Ширина Y', unit: 'мм', min: 50, max: 300, sliderMin: 70, sliderMax: 220, step: 5 },
    { key: 'height', label: 'Высота Z', unit: 'мм', min: 60, max: 350, sliderMin: 90, sliderMax: 260, step: 5 },
    { key: 'terminalHeight', label: 'Высота клемм', unit: 'мм', min: 8, max: 40, sliderMin: 10, sliderMax: 32, step: 1 },
    {
      key: 'holdDown',
      label: 'Прижимная рамка',
      min: 0,
      max: 1,
      integer: true,
      step: 1,
      hint: '1 = с планкой и шпильками, 0 = только корпус',
    },
  ],
}

export function buildBatteryParts(p: Record<string, number>): PartMeshSpec[] {
  const parts: PartMeshSpec[] = []
  parts.push({
    geometry: new T.BoxGeometry(p.length, p.width, p.height * 0.88),
    color: '#20242c',
    position: [0, 0, p.height * 0.44],
    showEdges: true,
    edgeAngle: 35,
  })
  parts.push({
    geometry: new T.BoxGeometry(p.length * 1.01, p.width * 1.01, p.height * 0.14),
    color: 'accent',
    position: [0, 0, p.height * 0.93],
    showEdges: true,
    edgeAngle: 35,
  })
  // Positive & Negative terminals
  const termR = Math.min(11, p.width * 0.09)
  const termGeoPos = new T.CylinderGeometry(termR, termR * 1.08, p.terminalHeight, 16)
  termGeoPos.rotateX(Math.PI / 2)
  parts.push({
    geometry: termGeoPos,
    color: '#f2543e',
    position: [-p.length * 0.34, p.width * 0.28, p.height + p.terminalHeight / 2],
  })
  const termGeoNeg = new T.CylinderGeometry(termR, termR * 1.08, p.terminalHeight, 16)
  termGeoNeg.rotateX(Math.PI / 2)
  parts.push({
    geometry: termGeoNeg,
    color: '#b8c2d2',
    position: [p.length * 0.34, p.width * 0.28, p.height + p.terminalHeight / 2],
  })
  if (p.holdDown >= 1) {
    parts.push({
      geometry: new T.BoxGeometry(p.length * 0.22, p.width + 26, 8),
      color: '#8f99ab',
      position: [0, 0, p.height + 4],
      showEdges: true,
      edgeAngle: 35,
    })
    for (const sy of [-1, 1]) {
      const rodGeo = new T.CylinderGeometry(4, 4, p.height + 12, 10)
      rodGeo.rotateX(Math.PI / 2)
      parts.push({
        geometry: rodGeo,
        color: '#b8c2d2',
        position: [0, sy * (p.width / 2 + 8), (p.height + 12) / 2],
      })
    }
  }
  return parts
}
