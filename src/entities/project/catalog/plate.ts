import * as T from 'three'
import type { ObjectCatalogEntry } from './assemblies/contracts'
import { plateHoleDefaults, plateHoleFields, readPlateHoles, validatePlateHoles } from './plateHoles'

export const plateCatalogEntry: ObjectCatalogEntry = {
  type: 'plate',
  category: 'primitive',
  label: 'Пластина',
  shortDesc: 'Косынка, кронштейн, монтажная плита',
  defaultName: 'Пластина',
  defaultColor: '#78b9fa',
  orientation: {
    front: [1, 0, 0],
    up: [0, 0, 1],
    summary: 'Пластина в плоскости XY, центр в (0,0,0), сквозные отверстия и толщина по Z',
  },
  defaults: { w: 160, d: 100, thickness: 6, cornerRadius: 8, holeDiameter: 0, ...plateHoleDefaults },
  fields: [
    { key: 'w', label: 'Ширина X', unit: 'мм', min: 1, max: 10000, sliderMin: 20, sliderMax: 1000, step: 5 },
    { key: 'd', label: 'Длина Y', unit: 'мм', min: 1, max: 10000, sliderMin: 20, sliderMax: 1000, step: 5 },
    {
      key: 'thickness',
      label: 'Толщина Z',
      unit: 'мм',
      min: 0.5,
      max: 2000,
      sliderMin: 1,
      sliderMax: 60,
      step: 0.5,
    },
    {
      key: 'cornerRadius',
      label: 'Скругление углов',
      unit: 'мм',
      min: 0,
      max: 2000,
      sliderMin: 0,
      sliderMax: 120,
      step: 1,
    },
    {
      key: 'holeDiameter',
      label: 'Отверстие Ø',
      unit: 'мм',
      min: 0,
      max: 9999,
      sliderMin: 0,
      sliderMax: 400,
      step: 2,
    },
    ...plateHoleFields,
  ],
}

export function validatePlateParams(params: Record<string, number>) {
  const minSide = Math.min(params.w, params.d)
  if (params.cornerRadius > minSide / 2 - 0.1) {
    return 'Радиус скругления должен быть меньше половины меньшей стороны'
  }
  if (params.holeDiameter > 0 && params.holeDiameter > minSide - 1) {
    return 'Диаметр отверстия должен быть минимум на 1 мм меньше стороны пластины'
  }
  return validatePlateHoles(params)
}

export function buildPlateMesh(shape: T.Shape, params: Record<string, number>, fine: boolean) {
  for (const { x, y, radius } of readPlateHoles(params)) {
    const hole = new T.Path()
    hole.absarc(x, y, radius, 0, Math.PI * 2, true)
    shape.holes.push(hole)
  }
  const geometry = new T.ExtrudeGeometry(shape, {
    depth: params.thickness,
    bevelEnabled: false,
    curveSegments: fine ? 24 : 14,
  })
  geometry.translate(0, 0, -params.thickness / 2)
  return { geometry, showEdges: true, edgeAngle: 35 }
}
