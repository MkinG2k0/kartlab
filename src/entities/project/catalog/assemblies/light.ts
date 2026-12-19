import * as T from 'three'
import type { ObjectCatalogEntry, PartMeshSpec } from './contracts'

export const lightCatalogEntry: ObjectCatalogEntry = {
  type: 'light',
  category: 'object',
  label: 'Фонарь / LED-балка',
  shortDesc: 'Круглая фара, прямоугольный фонарь или LED-балка',
  defaultName: 'Фонарь',
  defaultColor: '#ffbe18',
  orientation: {
    front: [1, 0, 0],
    up: [0, 0, 1],
    summary: 'ВНИМАНИЕ: оптика светит в +X! Для передних фар поверните на Z=180°, чтобы светить вперёд (−X)',
  },
  defaults: {
    style: 2,
    width: 360,
    height: 68,
    depth: 65,
    mountHeight: 28,
  },
  fields: [
    {
      key: 'style',
      label: 'Тип (0/1/2)',
      min: 0,
      max: 2,
      integer: true,
      step: 1,
      hint: '0 = круглая фара, 1 = прямоугольный, 2 = LED-балка',
    },
    { key: 'width', label: 'Ширина', unit: 'мм', min: 40, max: 1200, sliderMin: 60, sliderMax: 900, step: 10 },
    { key: 'height', label: 'Высота / Ø', unit: 'мм', min: 30, max: 300, sliderMin: 40, sliderMax: 200, step: 2 },
    { key: 'depth', label: 'Глубина', unit: 'мм', min: 20, max: 220, sliderMin: 30, sliderMax: 160, step: 2 },
    { key: 'mountHeight', label: 'Ножка опоры', unit: 'мм', min: 10, max: 120, sliderMin: 15, sliderMax: 80, step: 2 },
  ],
}

export function buildLightParts(p: Record<string, number>, seg: number): PartMeshSpec[] {
  const parts: PartMeshSpec[] = []
  const bodyW = p.style === 0 ? p.height : p.width
  const cy = p.mountHeight + p.height / 2
  // Mounting foot
  parts.push({
    geometry: new T.BoxGeometry(Math.min(34, p.depth * 0.65), Math.min(bodyW * 0.72, 90), 8),
    color: '#505868',
    position: [0, 0, 4],
    showEdges: true,
    edgeAngle: 35,
  })
  const legOffsets = p.style === 2 && bodyW > 180 ? [-bodyW * 0.38, bodyW * 0.38] : [0]
  for (const ly of legOffsets) {
    parts.push({
      geometry: new T.BoxGeometry(18, 12, p.mountHeight + 6),
      color: '#3c424f',
      position: [0, ly, p.mountHeight / 2 + 4],
      showEdges: true,
      edgeAngle: 35,
    })
  }

  if (p.style === 0) {
    // Round headlamp facing +X
    const cup = new T.CylinderGeometry(p.height / 2, p.height * 0.42, p.depth, seg)
    cup.rotateZ(-Math.PI / 2)
    parts.push({
      geometry: cup,
      color: '#252932',
      position: [0, 0, cy],
    })
    const lens = new T.CylinderGeometry(p.height * 0.44, p.height * 0.44, 6, seg)
    lens.rotateZ(-Math.PI / 2)
    parts.push({
      geometry: lens,
      color: 'accent',
      position: [p.depth * 0.49, 0, cy],
    })
  } else {
    // Rectangular pod (style 1) or LED bar (style 2)
    parts.push({
      geometry: new T.BoxGeometry(p.depth, bodyW, p.height),
      color: '#232730',
      position: [0, 0, cy],
      showEdges: true,
      edgeAngle: 35,
    })
    // Cooling fins on back
    const finCount = p.style === 2 ? Math.max(4, Math.min(18, Math.round(bodyW / 32))) : 3
    for (let i = 0; i < finCount; i++) {
      const fy = finCount === 1 ? 0 : -bodyW * 0.44 + (i * (bodyW * 0.88)) / (finCount - 1)
      parts.push({
        geometry: new T.BoxGeometry(10, 4, p.height * 0.78),
        color: '#464d5c',
        position: [-p.depth / 2 - 4, fy, cy],
      })
    }
    // Front LED optics window
    parts.push({
      geometry: new T.BoxGeometry(6, bodyW * 0.9, p.height * 0.68),
      color: 'accent',
      position: [p.depth / 2 + 1, 0, cy],
      showEdges: true,
      edgeAngle: 35,
    })
  }
  return parts
}
