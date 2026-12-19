import { buildSkidPlateSpecs, SKID_PLATE_DEFAULTS } from '../../geometry/skidPlate'
import type { ObjectCatalogEntry, PartMeshSpec } from './contracts'

export const skidPlateCatalogEntry: ObjectCatalogEntry = {
  type: 'skid_plate',
  category: 'object',
  label: 'Защитная пластина',
  shortDesc: 'Рифлёный лист по контуру линий рамы',
  defaultName: 'Защитная пластина',
  defaultColor: '#c7d0de',
  orientation: {
    front: [-1, 0, 0],
    up: [0, 0, 1],
    summary: 'Лист в плоскости привязанных линий (или XY), нормаль +Z; посадка −1 прижимает снизу к трубам',
  },
  defaults: { ...SKID_PLATE_DEFAULTS },
  fields: [
    { key: 'thickness', label: 'Толщина', unit: 'мм', min: 1, max: 30, sliderMin: 1, sliderMax: 12, step: 0.5 },
    {
      key: 'margin',
      label: 'Припуск контура',
      unit: 'мм',
      min: -200,
      max: 200,
      sliderMin: -60,
      sliderMax: 60,
      step: 1,
      hint: '>0 = шире контура (напуск под трубы), <0 = внутрь проёма',
    },
    {
      key: 'mount',
      label: 'Посадка (−1/0/1)',
      min: -1,
      max: 1,
      integer: true,
      step: 1,
      hint: '−1 = прижата снизу труб, 0 = по осям, 1 = сверху труб',
    },
    {
      key: 'normalOffset',
      label: 'Сдвиг по нормали',
      unit: 'мм',
      min: -300,
      max: 300,
      sliderMin: -60,
      sliderMax: 60,
      step: 1,
    },
    { key: 'cornerRadius', label: 'Скругление углов', unit: 'мм', min: 0, max: 150, sliderMin: 0, sliderMax: 60, step: 1 },
    {
      key: 'ribStyle',
      label: 'Рифление (0/1/2)',
      min: 0,
      max: 2,
      integer: true,
      step: 1,
      hint: '0 = гладкий лист, 1 = чечевица/ромб, 2 = продольные рёбра',
    },
    { key: 'ribHeight', label: 'Высота рифления', unit: 'мм', min: 0, max: 8, sliderMin: 0, sliderMax: 4, step: 0.5 },
    { key: 'ribPitch', label: 'Шаг рифления', unit: 'мм', min: 18, max: 160, sliderMin: 25, sliderMax: 100, step: 5 },
    { key: 'w', label: 'Ширина X (без линий)', unit: 'мм', min: 20, max: 5000, sliderMin: 100, sliderMax: 2000, step: 10 },
    { key: 'd', label: 'Длина Y (без линий)', unit: 'мм', min: 20, max: 5000, sliderMin: 100, sliderMax: 2000, step: 10 },
  ],
}

export function buildSkidPlateParts(p: Record<string, number>, fine: boolean): PartMeshSpec[] {
  return buildSkidPlateSpecs(
    {
      id: 'preview',
      name: '',
      category: 'object',
      type: 'skid_plate',
      pos: [0, 0, 0],
      rot: [0, 0, 0],
      params: p,
      color: '#c7d0de',
    },
    undefined,
    fine,
  ).specs
}
