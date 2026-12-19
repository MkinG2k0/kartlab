import * as T from 'three'
import type { ObjectCatalogEntry, PartMeshSpec } from './contracts'

export const bracketCatalogEntry: ObjectCatalogEntry = {
  type: 'bracket',
  category: 'object',
  label: 'Кронштейн / проушина',
  shortDesc: 'Приварное ухо или П-кронштейн под болт',
  defaultName: 'Кронштейн',
  defaultColor: '#c7d0de',
  orientation: {
    front: [0, 0, 1],
    up: [0, 0, 1],
    summary: 'Пятка сварки на Z=0, ухо вверх (+Z), ось отверстия вдоль Y (для оси по X поверните Z+90°)',
  },
  defaults: {
    width: 50,
    height: 60,
    thickness: 5,
    holeDiameter: 12,
    gap: 26,
  },
  fields: [
    { key: 'width', label: 'Ширина X', unit: 'мм', min: 16, max: 250, sliderMin: 24, sliderMax: 140, step: 2 },
    { key: 'height', label: 'Высота Z', unit: 'мм', min: 20, max: 250, sliderMin: 28, sliderMax: 150, step: 2 },
    { key: 'thickness', label: 'Толщина', unit: 'мм', min: 2, max: 25, sliderMin: 3, sliderMax: 16, step: 0.5 },
    { key: 'holeDiameter', label: 'Отверстие Ø', unit: 'мм', min: 4, max: 80, sliderMin: 6, sliderMax: 32, step: 1 },
    {
      key: 'gap',
      label: 'Зазор П-скобы',
      unit: 'мм',
      min: 0,
      max: 200,
      sliderMin: 0,
      sliderMax: 100,
      step: 1,
      hint: '0 = одинарное ухо, >0 = П-образный кронштейн',
    },
  ],
}

export function buildBracketParts(p: Record<string, number>, seg: number): PartMeshSpec[] {
  const parts: PartMeshSpec[] = []
  const earShape = new T.Shape()
  const hw = p.width / 2
  const rTop = hw
  const boltZ = Math.max(p.height * 0.45, p.height - rTop * 0.78)
  earShape.moveTo(-hw, 0)
  earShape.lineTo(hw, 0)
  earShape.lineTo(hw, boltZ)
  earShape.absarc(0, boltZ, rTop, 0, Math.PI, false)
  earShape.closePath()
  const boltHole = new T.Path()
  boltHole.absarc(0, boltZ, p.holeDiameter / 2, 0, Math.PI * 2, true)
  earShape.holes.push(boltHole)

  const earGeoBase = new T.ExtrudeGeometry(earShape, {
    depth: p.thickness,
    bevelEnabled: false,
    curveSegments: seg,
  })
  earGeoBase.rotateX(Math.PI / 2)

  if (p.gap <= 0.5) {
    const g = earGeoBase.clone()
    g.translate(0, p.thickness / 2, 0)
    parts.push({
      geometry: g,
      color: 'accent',
      showEdges: true,
      edgeAngle: 35,
    })
    earGeoBase.dispose()
  } else {
    const totalW = p.gap + p.thickness * 2
    parts.push({
      geometry: new T.BoxGeometry(p.width, totalW, p.thickness),
      color: 'accent',
      position: [0, 0, p.thickness / 2],
      showEdges: true,
      edgeAngle: 35,
    })
    for (const sy of [-1, 1]) {
      const ear = earGeoBase.clone()
      ear.translate(0, sy * (p.gap / 2 + p.thickness / 2) + p.thickness / 2, p.thickness * 0.4)
      parts.push({
        geometry: ear,
        color: 'accent',
        showEdges: true,
        edgeAngle: 35,
      })
    }
    earGeoBase.dispose()
  }
  return parts
}
