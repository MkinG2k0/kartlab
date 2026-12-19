import * as T from 'three'
import { previewPose, snapGroup, wishbonePoseAt } from '../geometry/suspension'
import {
  ASSEMBLY_TYPES,
  PRIMITIVE_TYPES,
  uid,
  type AssemblyType,
  type Coord,
  type CustomObjectDef,
  type Part,
  type PrimitiveType,
  type SceneObject,
  type SceneObjectType,
} from '../model/model'
import {
  ASSEMBLY_CATALOG,
  assemblySize,
  assemblySnapPoints,
  buildAssemblyParts,
  rearSwingarmBushingSpacing,
  validateAssemblyParams,
  type ObjectCatalogEntry,
  type ObjectOrientation,
  type ParamDef,
  type PartMeshSpec,
} from './assemblies'
import { buildSkidPlateSpecs, resolveSkidPlateFrame } from '../geometry/skidPlate'
import { customDefToCatalogEntry, evaluateCustomObject, normalizeCustomParams, validateCustomObjectParams } from './customObjects'
import { CUSTOM_ORIGIN_SNAP_ID, customPointSnapId } from '../model/objectSnapIdentity'
import { getCustomObjectDef } from './customObjectRegistry'
import { member, tube } from '../geometry/mesh'

export type { ObjectCatalogEntry, ObjectOrientation, ParamDef }

export const PRIMITIVE_CATALOG: ObjectCatalogEntry[] = [
  {
    type: 'box',
    category: 'primitive',
    label: 'Параллелепипед',
    shortDesc: 'Куб, брус, габаритный блок',
    defaultName: 'Параллелепипед',
    defaultColor: '#78b9fa',
    orientation: {
      front: [1, 0, 0],
      up: [0, 0, 1],
      summary: 'Центрирован в (0,0,0), ширина X, глубина Y, высота Z',
    },
    defaults: { w: 100, d: 100, h: 100 },
    fields: [
      { key: 'w', label: 'Ширина X', unit: 'мм', min: 1, max: 10000, sliderMin: 10, sliderMax: 1000, step: 5 },
      { key: 'd', label: 'Глубина Y', unit: 'мм', min: 1, max: 10000, sliderMin: 10, sliderMax: 1000, step: 5 },
      { key: 'h', label: 'Высота Z', unit: 'мм', min: 1, max: 10000, sliderMin: 10, sliderMax: 1000, step: 5 },
    ],
  },
  {
    type: 'cylinder',
    category: 'primitive',
    label: 'Цилиндр',
    shortDesc: 'Сплошной вал или полая втулка',
    defaultName: 'Цилиндр',
    defaultColor: '#44d0a6',
    orientation: {
      front: [0, 0, 1],
      up: [0, 0, 1],
      summary: 'Ось цилиндра вдоль Z (для горизонтальной оси по Y поверните X+90°)',
    },
    defaults: { diameter: 80, height: 120, innerDiameter: 0, segments: 40 },
    fields: [
      { key: 'diameter', label: 'Диаметр', unit: 'мм', min: 1, max: 10000, sliderMin: 10, sliderMax: 500, step: 2 },
      { key: 'height', label: 'Высота', unit: 'мм', min: 1, max: 10000, sliderMin: 10, sliderMax: 800, step: 5 },
      {
        key: 'innerDiameter',
        label: 'Внутр. диаметр',
        unit: 'мм',
        min: 0,
        max: 9999,
        sliderMin: 0,
        sliderMax: 400,
        step: 2,
        hint: '0 = сплошной цилиндр, >0 = полая втулка',
      },
      { key: 'segments', label: 'Сегменты', min: 8, max: 128, integer: true, step: 1 },
    ],
  },
  {
    type: 'torus',
    category: 'primitive',
    label: 'Пончик (Тор)',
    shortDesc: 'Кольцо, бублик, профиль шины',
    defaultName: 'Пончик',
    defaultColor: '#ffbe18',
    orientation: {
      front: [0, 0, 1],
      up: [0, 0, 1],
      summary: 'Кольцо в плоскости XY, ось отверстия вдоль Z (для плоскости XZ поверните X+90°)',
    },
    defaults: { outerDiameter: 180, tubeDiameter: 40, radialSegments: 24, tubularSegments: 48 },
    fields: [
      { key: 'outerDiameter', label: 'Внешний диаметр', unit: 'мм', min: 4, max: 10000, sliderMin: 20, sliderMax: 800, step: 5 },
      { key: 'tubeDiameter', label: 'Толщина сечения', unit: 'мм', min: 1, max: 5000, sliderMin: 4, sliderMax: 250, step: 2 },
      { key: 'radialSegments', label: 'Сегменты сечения', min: 8, max: 64, integer: true, step: 1 },
      { key: 'tubularSegments', label: 'Сегменты кольца', min: 12, max: 128, integer: true, step: 1 },
    ],
  },
  {
    type: 'sphere',
    category: 'primitive',
    label: 'Сфера',
    shortDesc: 'Шар, оголовок, объёмный маркер',
    defaultName: 'Сфера',
    defaultColor: '#a68afc',
    orientation: {
      front: [1, 0, 0],
      up: [0, 0, 1],
      summary: 'Симметричная сфера с центром в (0,0,0)',
    },
    defaults: { diameter: 100, segments: 32 },
    fields: [
      { key: 'diameter', label: 'Диаметр', unit: 'мм', min: 1, max: 10000, sliderMin: 10, sliderMax: 600, step: 5 },
      { key: 'segments', label: 'Сегменты', min: 8, max: 96, integer: true, step: 1 },
    ],
  },
  {
    type: 'cone',
    category: 'primitive',
    label: 'Конус',
    shortDesc: 'Острый или усечённый конус',
    defaultName: 'Конус',
    defaultColor: '#f2543e',
    orientation: {
      front: [0, 0, 1],
      up: [0, 0, 1],
      summary: 'Ось вдоль Z: нижний диаметр в −Z, верхний в +Z (для оси +X поверните Y+90°)',
    },
    defaults: { bottomDiameter: 100, topDiameter: 0, height: 120, segments: 40 },
    fields: [
      { key: 'bottomDiameter', label: 'Нижний диаметр', unit: 'мм', min: 0, max: 10000, sliderMin: 0, sliderMax: 600, step: 5 },
      { key: 'topDiameter', label: 'Верхний диаметр', unit: 'мм', min: 0, max: 10000, sliderMin: 0, sliderMax: 600, step: 5 },
      { key: 'height', label: 'Высота', unit: 'мм', min: 1, max: 10000, sliderMin: 10, sliderMax: 800, step: 5 },
      { key: 'segments', label: 'Сегменты', min: 8, max: 128, integer: true, step: 1 },
    ],
  },
  {
    type: 'capsule',
    category: 'primitive',
    label: 'Капсула',
    shortDesc: 'Цилиндр со сферическими торцами',
    defaultName: 'Капсула',
    defaultColor: '#c7d0de',
    orientation: {
      front: [0, 0, 1],
      up: [0, 0, 1],
      summary: 'Ось капсулы вдоль Z с центром в (0,0,0)',
    },
    defaults: { diameter: 60, length: 160, segments: 24 },
    fields: [
      { key: 'diameter', label: 'Диаметр', unit: 'мм', min: 1, max: 10000, sliderMin: 10, sliderMax: 400, step: 2 },
      { key: 'length', label: 'Общая длина', unit: 'мм', min: 1, max: 10000, sliderMin: 20, sliderMax: 800, step: 5 },
      { key: 'segments', label: 'Сегменты', min: 8, max: 64, integer: true, step: 1 },
    ],
  },
  {
    type: 'prism',
    category: 'primitive',
    label: 'Призма',
    shortDesc: 'Гайка, шестигранник, многогранник',
    defaultName: 'Призма',
    defaultColor: '#ffbe18',
    orientation: {
      front: [0, 0, 1],
      up: [0, 0, 1],
      summary: 'Ось призмы и отверстия вдоль Z (для оси по Y поверните X+90°)',
    },
    defaults: { sides: 6, diameter: 80, height: 40, innerDiameter: 0 },
    fields: [
      { key: 'sides', label: 'Граней', min: 3, max: 16, integer: true, step: 1 },
      { key: 'diameter', label: 'Диаметр', unit: 'мм', min: 1, max: 10000, sliderMin: 10, sliderMax: 500, step: 2 },
      { key: 'height', label: 'Высота', unit: 'мм', min: 1, max: 10000, sliderMin: 5, sliderMax: 500, step: 2 },
      {
        key: 'innerDiameter',
        label: 'Отверстие Ø',
        unit: 'мм',
        min: 0,
        max: 9999,
        sliderMin: 0,
        sliderMax: 400,
        step: 2,
        hint: '0 = сплошная призма, >0 = с отверстием',
      },
    ],
  },
  {
    type: 'plate',
    category: 'primitive',
    label: 'Пластина',
    shortDesc: 'Косынка, кронштейн, монтажная плита',
    defaultName: 'Пластина',
    defaultColor: '#78b9fa',
    orientation: {
      front: [1, 0, 0],
      up: [0, 0, 1],
      summary: 'Пластина в плоскости XY, толщина по Z (для вертикального щита поверните Y+90°)',
    },
    defaults: { w: 160, d: 100, thickness: 6, cornerRadius: 8, holeDiameter: 0 },
    fields: [
      { key: 'w', label: 'Ширина X', unit: 'мм', min: 1, max: 10000, sliderMin: 20, sliderMax: 1000, step: 5 },
      { key: 'd', label: 'Длина Y', unit: 'мм', min: 1, max: 10000, sliderMin: 20, sliderMax: 1000, step: 5 },
      { key: 'thickness', label: 'Толщина Z', unit: 'мм', min: 0.5, max: 2000, sliderMin: 1, sliderMax: 60, step: 0.5 },
      { key: 'cornerRadius', label: 'Скругление углов', unit: 'мм', min: 0, max: 2000, sliderMin: 0, sliderMax: 120, step: 1 },
      { key: 'holeDiameter', label: 'Отверстие Ø', unit: 'мм', min: 0, max: 9999, sliderMin: 0, sliderMax: 400, step: 2 },
    ],
  },
]

export const OBJECT_CATALOG: ObjectCatalogEntry[] = ASSEMBLY_CATALOG

const ALL_ENTRIES = [...PRIMITIVE_CATALOG, ...OBJECT_CATALOG]

const FALLBACK_CUSTOM_ENTRY: ObjectCatalogEntry = {
  type: 'custom',
  category: 'custom',
  label: 'Пользовательский объект',
  shortDesc: 'Шаблон объекта не найден в библиотеке',
  defaultName: 'Объект',
  defaultColor: '#ffbe18',
  orientation: {
    front: [-1, 0, 0],
    up: [0, 0, 1],
    summary: 'Пользовательский объект в локальной системе координат',
  },
  defaults: {},
  fields: [],
}

export function getCatalogEntry(type: SceneObjectType, customId?: string): ObjectCatalogEntry {
  if (type === 'custom') {
    const def = getCustomObjectDef(customId)
    return def ? customDefToCatalogEntry(def) : FALLBACK_CUSTOM_ENTRY
  }
  return ALL_ENTRIES.find((e) => e.type === type) ?? PRIMITIVE_CATALOG[0]
}

export function getObjectCatalogEntry(obj: Pick<SceneObject, 'type' | 'customId'>): ObjectCatalogEntry {
  return getCatalogEntry(obj.type, obj.customId)
}

export function normalizeObjectParams(
  type: SceneObjectType,
  raw?: Record<string, number>,
  customId?: string,
): Record<string, number> {
  if (type === 'custom') {
    const def = getCustomObjectDef(customId)
    if (def) return normalizeCustomParams(def, raw)
    const out: Record<string, number> = {}
    if (raw) {
      for (const [k, v] of Object.entries(raw)) {
        if (typeof v === 'number' && Number.isFinite(v)) out[k] = v
      }
    }
    return out
  }
  const entry = getCatalogEntry(type)
  const out: Record<string, number> = { ...entry.defaults }
  if (!raw) return out
  for (const field of entry.fields) {
    const val = raw[field.key]
    if (typeof val === 'number' && Number.isFinite(val)) {
      out[field.key] = field.integer ? Math.round(val) : val
    }
  }
  return out
}

export function validateObjectParams(
  type: SceneObjectType,
  params: Record<string, number>,
  customId?: string,
): string | null {
  if (type === 'custom') {
    const def = getCustomObjectDef(customId)
    return def ? validateCustomObjectParams(def, params) : null
  }
  const entry = getCatalogEntry(type)
  for (const field of entry.fields) {
    const raw = params[field.key]
    const val =
      raw === undefined &&
      type === 'a_arm' &&
      (field.key === 'upperMountDepth' ||
        field.key === 'upperMountOffsetY' ||
        field.key === 'knuckleHeight' ||
        field.key === 'knuckleDeltaY')
        ? (entry.defaults[field.key] ?? 0)
        : raw
    if (typeof val !== 'number' || !Number.isFinite(val)) {
      return `Укажите корректное число для поля «${field.label}»`
    }
    if (field.integer && !Number.isInteger(val)) {
      return `Поле «${field.label}» должно быть целым числом`
    }
    if (val < field.min || val > field.max) {
      return `Поле «${field.label}» должно быть в диапазоне ${field.min}…${field.max}`
    }
  }
  if (type === 'cylinder') {
    if (params.innerDiameter > 0 && params.innerDiameter > params.diameter - 0.5) {
      return 'Внутренний диаметр должен быть минимум на 0,5 мм меньше наружного'
    }
  } else if (type === 'torus') {
    if (params.tubeDiameter >= params.outerDiameter * 0.98) {
      return 'Толщина сечения должна быть меньше внешнего диаметра'
    }
  } else if (type === 'cone') {
    if (params.bottomDiameter <= 0 && params.topDiameter <= 0) {
      return 'Хотя бы один диаметр конуса должен быть больше нуля'
    }
  } else if (type === 'capsule') {
    if (params.length < params.diameter) {
      return 'Общая длина капсулы не может быть меньше её диаметра'
    }
  } else if (type === 'prism') {
    const inradius = (params.diameter / 2) * Math.cos(Math.PI / params.sides)
    if (params.innerDiameter > 0 && params.innerDiameter > inradius * 2 - 0.5) {
      return 'Отверстие слишком велико для выбранного размера призмы'
    }
  } else if (type === 'plate') {
    const minSide = Math.min(params.w, params.d)
    if (params.cornerRadius > minSide / 2 - 0.1) {
      return 'Радиус скругления должен быть меньше половины меньшей стороны'
    }
    if (params.holeDiameter > 0 && params.holeDiameter > minSide - 1) {
      return 'Диаметр отверстия должен быть минимум на 1 мм меньше стороны пластины'
    }
  } else if (ASSEMBLY_TYPES.includes(type as AssemblyType)) {
    return validateAssemblyParams(type as AssemblyType, params)
  }
  return null
}

export function sliderBounds(
  type: SceneObjectType,
  field: ParamDef,
  params: Record<string, number>,
): { min: number; max: number; step: number } {
  let min = field.sliderMin ?? field.min
  let max = field.sliderMax ?? field.max
  const step = field.step ?? 1
  const k = field.key

  if (type === 'cylinder') {
    if (k === 'innerDiameter') max = Math.min(max, Math.max(0, params.diameter - 1))
    else if (k === 'diameter' && params.innerDiameter > 0) min = Math.max(min, params.innerDiameter + 1)
  } else if (type === 'torus') {
    if (k === 'tubeDiameter') max = Math.min(max, Math.max(1, Math.floor(params.outerDiameter * 0.95)))
    else if (k === 'outerDiameter') min = Math.max(min, Math.ceil(params.tubeDiameter / 0.95) + 1)
  } else if (type === 'cone') {
    if (k === 'bottomDiameter' && params.topDiameter <= 0) min = Math.max(min, 2)
    else if (k === 'topDiameter' && params.bottomDiameter <= 0) min = Math.max(min, 2)
  } else if (type === 'capsule') {
    if (k === 'length') min = Math.max(min, params.diameter)
    else if (k === 'diameter') max = Math.min(max, params.length)
  } else if (type === 'prism') {
    const cos = Math.cos(Math.PI / Math.max(3, params.sides))
    const inradius = (params.diameter / 2) * cos
    if (k === 'innerDiameter') max = Math.min(max, Math.max(0, Math.floor(inradius * 2 - 1)))
    else if (k === 'diameter' && params.innerDiameter > 0) {
      min = Math.max(min, Math.ceil((params.innerDiameter + 1) / cos))
    }
  } else if (type === 'plate') {
    const minSide = Math.min(params.w, params.d)
    if (k === 'cornerRadius') max = Math.min(max, Math.max(0, Math.floor(minSide / 2 - 1)))
    else if (k === 'holeDiameter') max = Math.min(max, Math.max(0, Math.floor(minSide - 2)))
    else if (k === 'w' || k === 'd') {
      min = Math.max(min, Math.ceil(Math.max(params.cornerRadius * 2 + 1, params.holeDiameter > 0 ? params.holeDiameter + 2 : 0)))
    }
  } else if (type === 'wheel') {
    if (k === 'diameter') min = Math.max(min, params.rimDiameter + 20)
    else if (k === 'rimDiameter') {
      min = Math.max(min, params.hubDiameter + 10)
      max = Math.min(max, params.diameter - 20)
    } else if (k === 'hubDiameter') max = Math.min(max, params.rimDiameter - 10)
  } else if (type === 'shock') {
    if (k === 'rodDiameter') max = Math.min(max, params.bodyDiameter - 1)
    else if (k === 'bodyDiameter') {
      min = Math.max(min, params.rodDiameter + 1)
      max = Math.min(max, Math.floor(params.springDiameter - params.wireDiameter - 1))
    } else if (k === 'springDiameter') {
      min = Math.max(min, Math.ceil(params.bodyDiameter + params.wireDiameter + 1))
    } else if (k === 'wireDiameter') {
      max = Math.min(
        max,
        Math.floor(Math.min(params.springDiameter - params.bodyDiameter - 1, (params.length * 0.84) / Math.max(1, params.coils)) * 2) / 2,
      )
    } else if (k === 'coils') {
      max = Math.min(max, Math.max(field.min, Math.floor((params.length * 0.84) / Math.max(1, params.wireDiameter))))
    } else if (k === 'length') {
      min = Math.max(min, Math.ceil((params.wireDiameter * params.coils) / 0.84))
    }
  } else if (type === 'gearbox') {
    if (k === 'centerDistance') max = Math.min(max, Math.max(0, params.length - 20))
    else if (k === 'length' && params.centerDistance > 0) min = Math.max(min, params.centerDistance + 20)
  } else if (type === 'fuel_tank') {
    const minSide = Math.min(params.length, params.width)
    if (k === 'cornerRadius') max = Math.min(max, Math.max(0, Math.floor(minSide / 2 - 2)))
    else if (k === 'capDiameter') max = Math.min(max, Math.max(field.min, Math.floor(minSide - 10)))
    else if (k === 'length' || k === 'width') {
      min = Math.max(min, Math.ceil(Math.max(params.cornerRadius * 2 + 4, params.capDiameter + 10)))
    }
  } else if (type === 'cv_joint') {
    if (k === 'shaftDiameter') max = Math.min(max, Math.floor(params.jointDiameter - 5))
    else if (k === 'jointDiameter') min = Math.max(min, Math.ceil(params.shaftDiameter + 5))
    else if (k === 'jointLength' && params.shaftLength > 0) max = Math.min(max, Math.floor(params.shaftLength / 1.4))
  } else if (type === 'brake') {
    if (k === 'boreDiameter') max = Math.min(max, Math.floor(params.discDiameter - 30))
    else if (k === 'discDiameter') min = Math.max(min, Math.ceil(params.boreDiameter + 30))
  } else if (type === 'bracket') {
    const minSide = Math.min(params.width, params.height)
    if (k === 'holeDiameter') max = Math.min(max, Math.max(field.min, Math.floor(minSide - 6)))
    else if (k === 'width' || k === 'height') min = Math.max(min, Math.ceil(params.holeDiameter + 6))
  } else if (type === 'a_arm') {
    const upperOff = params.mode === 2 ? params.upperMountOffsetY ?? 0 : 0
    const rigidKnuckle = (params.knuckleHeight ?? 0) > 0
    if (k === 'shockOffset') max = Math.min(max, Math.max(0, Math.floor(params.reach - params.tubeDiameter * 1.5)))
    else if (k === 'reach') {
      min = Math.max(min, Math.ceil(params.shockOffset > 0 ? params.shockOffset + params.tubeDiameter * 1.5 : 80))
      if (params.mode === 2 && !rigidKnuckle) {
        min = Math.max(min, Math.ceil(params.upperReach + upperOff - params.armSpacing * 1.2))
        max = Math.min(max, Math.floor(params.upperReach + upperOff + params.armSpacing * 1.2))
      }
    } else if (k === 'upperReach' && params.mode === 2 && !rigidKnuckle) {
      min = Math.max(min, Math.ceil(params.reach - upperOff - params.armSpacing * 1.2))
      max = Math.min(max, Math.floor(params.reach - upperOff + params.armSpacing * 1.2))
    } else if (k === 'upperMountOffsetY' && params.mode === 2 && !rigidKnuckle) {
      min = Math.max(min, Math.ceil(params.reach - params.upperReach - params.armSpacing * 1.2))
      max = Math.min(max, Math.floor(params.reach - params.upperReach + params.armSpacing * 1.2))
    } else if (k === 'armAngle' && params.mode === 2) {
      let maxA = 0
      for (let d = 1; d <= max; d++) {
        if (!wishbonePoseAt(params, d * DEG)) break
        maxA = d
      }
      let minA = 0
      for (let d = -1; d >= min; d--) {
        if (!wishbonePoseAt(params, d * DEG)) break
        minA = d
      }
      min = Math.max(min, minA)
      max = Math.min(max, maxA)
    } else if (k === 'pivotWidth') min = Math.max(min, Math.ceil(params.tubeDiameter * 3))
    else if (k === 'tubeDiameter') max = Math.min(max, Math.floor(params.pivotWidth / 3))
  } else if (type === 'skid_plate') {
    const minSide = Math.min(params.w ?? 600, params.d ?? 400)
    if (k === 'cornerRadius') max = Math.min(max, Math.max(0, Math.floor(minSide / 2 - 1)))
    else if (k === 'w' || k === 'd') min = Math.max(min, Math.ceil((params.cornerRadius ?? 0) * 2 + 2))
  } else if (type === 'rear_axle') {
    if (k === 'sprocketPos') {
      const lim = Math.max(0, Math.floor(params.length / 2 - 35))
      min = Math.max(min, -lim)
      max = Math.min(max, lim)
    } else if (k === 'brakePos') {
      const lim = Math.max(0, Math.floor(params.length / 2 - 40))
      min = Math.max(min, -lim)
      max = Math.min(max, lim)
    } else if (k === 'bearingSpan') {
      max = Math.min(max, Math.max(0, Math.floor(params.length - 80)))
    } else if (k === 'sprocketDiameter') {
      min = Math.max(min, Math.ceil(params.shaftDiameter + 35))
    } else if (k === 'discDiameter') {
      min = Math.max(min, Math.ceil(params.shaftDiameter + 45))
    } else if (k === 'shaftDiameter') {
      max = Math.min(max, Math.floor(Math.min(params.sprocketDiameter - 35, params.discDiameter - 45)))
    } else if (k === 'length') {
      min = Math.max(
        min,
        Math.ceil(
          Math.max(
            Math.abs(params.sprocketPos) * 2 + 70,
            Math.abs(params.brakePos) * 2 + 80,
            params.bearingSpan > 0 ? params.bearingSpan + 80 : 0,
          ),
        ),
      )
    }
  } else if (type === 'rear_swingarm') {
    const inset = params.bushingInset ?? 0
    const { hardwareExtra, minSpan, maxInset } = rearSwingarmBushingSpacing(params)
    if (k === 'shockOffset') max = Math.min(max, Math.max(0, Math.floor(params.length - 40)))
    else if (k === 'extraCrossOffset') max = Math.min(max, Math.max(0, Math.floor(params.length - 40)))
    else if (k === 'axleOffset') max = Math.min(max, Math.floor(params.length))
    else if (k === 'bushingInset') max = Math.min(max, Math.floor(maxInset))
    else if (k === 'bushingLength') {
      const span = params.pivotSpan - inset * 2
      min = Math.max(min, Math.ceil(params.tubeSize + 8))
      max = Math.min(max, Math.floor(span * 0.45), Math.floor(span - hardwareExtra))
    } else if (k === 'tubeSize') {
      max = Math.min(max, Math.floor(params.bushingLength - 8))
    } else if (k === 'length') {
      if (params.shockOffset > 0) min = Math.max(min, Math.ceil(params.shockOffset + 40))
      if ((params.extraCrossOffset ?? 0) > 0) min = Math.max(min, Math.ceil(params.extraCrossOffset + 40))
      if (params.axleOffset > 0) min = Math.max(min, Math.ceil(params.axleOffset))
    } else if (k === 'pivotSpan') min = Math.max(min, Math.ceil(minSpan + inset * 2))
  } else if (type === 'pivot_bushing') {
    if (k === 'boltDiameter') max = Math.min(max, Math.floor(params.bushingDiameter * 0.55))
    else if (k === 'bushingDiameter') min = Math.max(min, Math.ceil(params.boltDiameter / 0.55))
  }

  const cur = params[k]
  if (typeof cur === 'number' && Number.isFinite(cur)) {
    if (cur < min) min = cur
    if (cur > max) max = cur
  }
  min = Math.max(field.min, min)
  max = Math.min(field.max, max)
  if (max < min) max = min
  return { min, max, step }
}

export function createSceneObject(
  type: SceneObjectType,
  existing: SceneObject[],
  overrides: Partial<Omit<SceneObject, 'id' | 'type' | 'category'>> & {
    params?: Record<string, number>
  } = {},
): SceneObject {
  const entry = getCatalogEntry(type, overrides.customId)
  let i = existing.length + 1
  const prefix = entry.defaultName + ' '
  while (existing.some((x) => x.name === prefix + i)) i++
  return {
    id: uid(),
    name: overrides.name?.trim() || prefix + i,
    category: entry.category,
    type,
    ...(type === 'custom' && overrides.customId ? { customId: overrides.customId } : {}),
    ...(type === 'custom' && overrides.customMirrorFlip ? { customMirrorFlip: [...overrides.customMirrorFlip] } : {}),
    pos: overrides.pos ? [...overrides.pos] : [0, 0, 0],
    rot: overrides.rot ? [...overrides.rot] : [0, 0, 0],
    params: normalizeObjectParams(type, overrides.params, overrides.customId),
    color: overrides.color ?? entry.defaultColor,
    opacity: overrides.opacity,
    group: overrides.group,
    hidden: overrides.hidden,
    mirror: overrides.mirror,
    ...(overrides.sourcePartIds?.length ? { sourcePartIds: [...overrides.sourcePartIds] } : {}),
  }
}

export function objectSize(obj: SceneObject, parts?: Part[]): Coord {
  if (obj.type === 'skid_plate') {
    return resolveSkidPlateFrame(obj, parts).size
  }
  if (obj.type === 'custom') {
    const def = getCustomObjectDef(obj.customId)
    if (!def) return [100, 100, 100]
    const ev = evaluateCustomObject(def, obj.params, obj.color, obj.customMirrorFlip)
    const box = new T.Box3()
    for (const item of ev.items) {
      const [sx, sy, sz] = objectSize(item, ev.parts)
      const q = objectQuaternion(item.rot)
      const pos = new T.Vector3(...item.pos)
      for (const dx of [-sx * 0.5, sx * 0.5]) {
        for (const dy of [-sy * 0.5, sy * 0.5]) {
          for (const dz of [-sz * 0.5, sz * 0.5]) {
            box.expandByPoint(new T.Vector3(dx, dy, dz).applyQuaternion(q).add(pos))
          }
        }
      }
    }
    for (const pt of ev.parts) {
      const pad = Math.max(pt.w, pt.h) * 0.5
      for (const c of pt.pts) {
        box.expandByPoint(new T.Vector3(c[0] - pad, c[1] - pad, c[2] - pad))
        box.expandByPoint(new T.Vector3(c[0] + pad, c[1] + pad, c[2] + pad))
      }
    }
    if (box.isEmpty()) return [100, 100, 100]
    const size = box.getSize(new T.Vector3())
    return [Math.max(1, size.x), Math.max(1, size.y), Math.max(1, size.z)]
  }
  const p = normalizeObjectParams(obj.type, obj.params)
  if (!PRIMITIVE_TYPES.includes(obj.type as PrimitiveType)) {
    return assemblySize(obj.type as AssemblyType, p)
  }
  switch (obj.type as PrimitiveType) {
    case 'box':
      return [p.w, p.d, p.h]
    case 'cylinder':
      return [p.diameter, p.diameter, p.height]
    case 'torus':
      return [p.outerDiameter, p.outerDiameter, p.tubeDiameter]
    case 'sphere':
      return [p.diameter, p.diameter, p.diameter]
    case 'cone': {
      const d = Math.max(p.bottomDiameter, p.topDiameter)
      return [d, d, p.height]
    }
    case 'capsule':
      return [p.diameter, p.diameter, p.length]
    case 'prism':
      return [p.diameter, p.diameter, p.height]
    case 'plate':
      return [p.w, p.d, p.thickness]
  }
}

const DEG = Math.PI / 180
const RAD = 180 / Math.PI
const cleanDeg = (deg: number) => {
  const n = Math.round(deg * 1e5) / 1e5
  return Math.abs(n) < 1e-6 ? 0 : n
}

export function objectQuaternion(rot: Coord): T.Quaternion {
  return new T.Quaternion().setFromEuler(new T.Euler(rot[0] * DEG, rot[1] * DEG, rot[2] * DEG, 'XYZ'))
}

export function quaternionToRot(q: T.Quaternion): Coord {
  const e = new T.Euler().setFromQuaternion(q, 'XYZ')
  return [cleanDeg(e.x * RAD), cleanDeg(e.y * RAD), cleanDeg(e.z * RAD)]
}

export function objectBasis(obj: SceneObject): [T.Vector3, T.Vector3, T.Vector3] {
  const q = objectQuaternion(obj.rot)
  return [
    new T.Vector3(1, 0, 0).applyQuaternion(q).normalize(),
    new T.Vector3(0, 1, 0).applyQuaternion(q).normalize(),
    new T.Vector3(0, 0, 1).applyQuaternion(q).normalize(),
  ]
}

export function objectWorldOrientation(
  obj: SceneObject,
  parts?: Part[],
): {
  worldFront: Coord
  worldUp: Coord
  localSummary: string
} {
  const entry = getCatalogEntry(obj.type, obj.customId)
  const rot = obj.type === 'skid_plate' ? resolveSkidPlateFrame(obj, parts).rot : obj.rot
  const q = objectQuaternion(rot)
  const r3 = (n: number) => {
    const v = Math.round(n * 1000) / 1000
    return Math.abs(v) < 1e-6 ? 0 : v
  }
  const f = new T.Vector3(...entry.orientation.front).applyQuaternion(q).normalize()
  const u = new T.Vector3(...entry.orientation.up).applyQuaternion(q).normalize()
  return {
    worldFront: [r3(f.x), r3(f.y), r3(f.z)],
    worldUp: [r3(u.x), r3(u.y), r3(u.z)],
    localSummary: entry.orientation.summary,
  }
}

export type ObjectSnapPoint = { point: T.Vector3; label: string; snapId?: string }

export function objectSnapPoints(obj: SceneObject, parts?: Part[]): ObjectSnapPoint[] {
  if (obj.type === 'custom') {
    const center = new T.Vector3(...obj.pos)
    const def = getCustomObjectDef(obj.customId)
    const origin = { point: center, label: 'Центр', snapId: CUSTOM_ORIGIN_SNAP_ID }
    if (!def) return [origin]
    const ev = evaluateCustomObject(def, obj.params, obj.color, obj.customMirrorFlip)
    const q = objectQuaternion(obj.rot)
    const pts: ObjectSnapPoint[] = []
    for (const sp of ev.snapPoints) {
      pts.push({
        point: center.clone().add(new T.Vector3(...sp.pos).applyQuaternion(q)),
        label: sp.label,
        snapId: customPointSnapId(sp.id),
      })
    }
    if (!pts.some((x) => x.label === 'Центр')) {
      pts.unshift(origin)
    }
    return pts
  }
  const p = normalizeObjectParams(obj.type, obj.params)
  if (obj.type === 'skid_plate') {
    const frame = resolveSkidPlateFrame(obj, parts)
    const center = new T.Vector3(...frame.origin)
    const q = objectQuaternion(frame.rot)
    const zAxis = new T.Vector3(0, 0, 1).applyQuaternion(q).normalize()
    const hz = p.thickness * 0.5
    return [
      { point: center, label: 'Центр' },
      { point: center.clone().addScaledVector(zAxis, hz), label: 'Верх' },
      { point: center.clone().addScaledVector(zAxis, -hz), label: 'Низ' },
    ]
  }
  const center = new T.Vector3(...obj.pos)
  const pts: { point: T.Vector3; label: string }[] = [{ point: center, label: 'Центр' }]
  const q = objectQuaternion(obj.rot)
  if (ASSEMBLY_TYPES.includes(obj.type as AssemblyType)) {
    for (const sp of assemblySnapPoints(obj.type as AssemblyType, p)) {
      const group = snapGroup(sp.label)
      const motion = group && previewPose.get(obj)?.[group]
      if (motion) sp.offset.applyMatrix4(motion)
      pts.push({ point: center.clone().add(sp.offset.applyQuaternion(q)), label: sp.label })
    }
    return pts
  }
  let halfZ = 0
  if (obj.type === 'box') halfZ = p.h / 2
  else if (obj.type === 'cylinder' || obj.type === 'cone' || obj.type === 'prism') halfZ = p.height / 2
  else if (obj.type === 'capsule') halfZ = p.length / 2
  else if (obj.type === 'plate') halfZ = p.thickness / 2
  if (halfZ > 0) {
    const zAxis = objectBasis(obj)[2]
    pts.push(
      { point: center.clone().addScaledVector(zAxis, halfZ), label: 'Верх' },
      { point: center.clone().addScaledVector(zAxis, -halfZ), label: 'Низ' },
    )
  }
  return pts
}

function roundedRectShape(w: number, d: number, r: number): T.Shape {
  const hw = w / 2
  const hd = d / 2
  const s = new T.Shape()
  if (r <= 1e-4) {
    s.moveTo(-hw, -hd)
    s.lineTo(hw, -hd)
    s.lineTo(hw, hd)
    s.lineTo(-hw, hd)
    s.closePath()
    return s
  }
  const cr = Math.min(r, hw - 0.05, hd - 0.05)
  s.moveTo(-hw + cr, -hd)
  s.lineTo(hw - cr, -hd)
  s.absarc(hw - cr, -hd + cr, cr, -Math.PI / 2, 0, false)
  s.lineTo(hw, hd - cr)
  s.absarc(hw - cr, hd - cr, cr, 0, Math.PI / 2, false)
  s.lineTo(-hw + cr, hd)
  s.absarc(-hw + cr, hd - cr, cr, Math.PI / 2, Math.PI, false)
  s.lineTo(-hw, -hd + cr)
  s.absarc(-hw + cr, -hd + cr, cr, Math.PI, Math.PI * 1.5, false)
  return s
}

export function buildPrimitiveGeometry(
  type: PrimitiveType,
  rawParams: Record<string, number>,
  fine = false,
): { geometry: T.BufferGeometry; showEdges: boolean; edgeAngle: number } {
  const p = normalizeObjectParams(type, rawParams)
  switch (type) {
    case 'box':
      return { geometry: new T.BoxGeometry(p.w, p.d, p.h), showEdges: true, edgeAngle: 35 }
    case 'cylinder': {
      const seg = Math.max(8, Math.round(p.segments * (fine ? 1.5 : 1)))
      if (p.innerDiameter > 0) {
        const shape = new T.Shape()
        shape.absarc(0, 0, p.diameter / 2, 0, Math.PI * 2, false)
        const hole = new T.Path()
        hole.absarc(0, 0, p.innerDiameter / 2, 0, Math.PI * 2, true)
        shape.holes.push(hole)
        const geometry = new T.ExtrudeGeometry(shape, {
          depth: p.height,
          bevelEnabled: false,
          curveSegments: seg,
        })
        geometry.translate(0, 0, -p.height / 2)
        return { geometry, showEdges: false, edgeAngle: 42 }
      }
      const geometry = new T.CylinderGeometry(p.diameter / 2, p.diameter / 2, p.height, seg)
      geometry.rotateX(Math.PI / 2)
      return { geometry, showEdges: false, edgeAngle: 42 }
    }
    case 'torus': {
      const rSeg = Math.max(8, Math.round(p.radialSegments * (fine ? 1.5 : 1)))
      const tSeg = Math.max(12, Math.round(p.tubularSegments * (fine ? 1.5 : 1)))
      const tubeR = p.tubeDiameter / 2
      const majorR = Math.max(0.5, (p.outerDiameter - p.tubeDiameter) / 2)
      return {
        geometry: new T.TorusGeometry(majorR, tubeR, rSeg, tSeg),
        showEdges: false,
        edgeAngle: 42,
      }
    }
    case 'sphere': {
      const seg = Math.max(8, Math.round(p.segments * (fine ? 1.5 : 1)))
      return {
        geometry: new T.SphereGeometry(p.diameter / 2, seg, Math.max(8, Math.round(seg * 0.75))),
        showEdges: false,
        edgeAngle: 42,
      }
    }
    case 'cone': {
      const seg = Math.max(8, Math.round(p.segments * (fine ? 1.5 : 1)))
      const geometry = new T.CylinderGeometry(p.topDiameter / 2, p.bottomDiameter / 2, p.height, seg)
      geometry.rotateX(Math.PI / 2)
      return { geometry, showEdges: false, edgeAngle: 42 }
    }
    case 'capsule': {
      const seg = Math.max(8, Math.round(p.segments * (fine ? 1.5 : 1)))
      const r = p.diameter / 2
      const mid = Math.max(0, p.length - p.diameter)
      const geometry = new T.CapsuleGeometry(r, mid, Math.max(4, Math.round(seg / 2)), seg)
      geometry.rotateX(Math.PI / 2)
      return { geometry, showEdges: false, edgeAngle: 42 }
    }
    case 'prism': {
      const sides = Math.max(3, Math.round(p.sides))
      const r = p.diameter / 2
      const shape = new T.Shape()
      for (let i = 0; i < sides; i++) {
        const a = (i * 2 * Math.PI) / sides
        const x = r * Math.cos(a)
        const y = r * Math.sin(a)
        if (i === 0) shape.moveTo(x, y)
        else shape.lineTo(x, y)
      }
      shape.closePath()
      if (p.innerDiameter > 0) {
        const hole = new T.Path()
        hole.absarc(0, 0, p.innerDiameter / 2, 0, Math.PI * 2, true)
        shape.holes.push(hole)
      }
      const geometry = new T.ExtrudeGeometry(shape, {
        depth: p.height,
        bevelEnabled: false,
        curveSegments: fine ? 36 : 24,
      })
      geometry.translate(0, 0, -p.height / 2)
      return { geometry, showEdges: true, edgeAngle: 35 }
    }
    case 'plate': {
      const shape = roundedRectShape(p.w, p.d, p.cornerRadius)
      if (p.holeDiameter > 0) {
        const hole = new T.Path()
        hole.absarc(0, 0, p.holeDiameter / 2, 0, Math.PI * 2, true)
        shape.holes.push(hole)
      }
      const geometry = new T.ExtrudeGeometry(shape, {
        depth: p.thickness,
        bevelEnabled: false,
        curveSegments: fine ? 24 : 14,
      })
      geometry.translate(0, 0, -p.thickness / 2)
      return { geometry, showEdges: true, edgeAngle: 35 }
    }
  }
}

export function buildSceneObjectMesh(
  obj: SceneObject,
  sel = false,
  opts: { fine?: boolean; ghost?: boolean; standardMat?: boolean; customDefinition?: CustomObjectDef } = {},
  parts?: Part[],
): T.Group {
  const group = new T.Group()
  group.userData = { id: obj.id, isObject: true }

  if (obj.type === 'custom') {
    group.position.set(obj.pos[0], obj.pos[1], obj.pos[2])
    group.quaternion.copy(objectQuaternion(obj.rot))
    const def = opts.customDefinition ?? getCustomObjectDef(obj.customId)
    const opacity = opts.ghost ? 0.42 : (obj.opacity ?? 1)
    const transparent = opacity < 0.999
    if (!def) {
      const geom = new T.BoxGeometry(100, 100, 100)
      const mat = opts.standardMat
        ? new T.MeshStandardMaterial({ color: '#f2543e', transparent: true, opacity: 0.45 })
        : new T.MeshPhongMaterial({ color: '#f2543e', transparent: true, opacity: 0.45, emissive: sel ? 0x18202c : 0 })
      const mesh = new T.Mesh(geom, mat)
      mesh.userData = { id: obj.id, isObject: true, baseColor: '#f2543e' }
      group.add(mesh)
      return group
    }
    const ev = evaluateCustomObject(def, obj.params, obj.color, obj.customMirrorFlip)
    for (const item of ev.items) {
      const childOpacity = (item.opacity ?? 1) * (obj.opacity ?? 1)
      const childGroup = buildSceneObjectMesh(
        { ...item, opacity: childOpacity < 0.999 ? childOpacity : undefined },
        sel,
        opts,
        ev.parts,
      )
      childGroup.traverse((node) => {
        if (node instanceof T.Mesh) {
          node.userData.id = obj.id
          node.userData.isObject = true
          node.userData.subId = item.id
        }
      })
      group.add(childGroup)
    }
    for (const pt of ev.parts) {
      if (pt.route) {
        const mesh = member(pt, sel)
        mesh.traverse((node) => {
          if (node instanceof T.Mesh) {
            node.userData = { id: obj.id, isObject: true, subId: pt.id, baseColor: pt.color }
            if (node.material instanceof T.Material) {
              node.material.opacity = opacity
              node.material.transparent = transparent
            }
          }
        })
        group.add(mesh)
        continue
      }
      const geom = tube(pt, opts.fine)
      const mat = opts.standardMat
        ? new T.MeshStandardMaterial({ color: pt.color, transparent, opacity, side: T.DoubleSide })
        : new T.MeshPhongMaterial({
            color: pt.color,
            shininess: 27,
            specular: 0x555555,
            side: T.DoubleSide,
            emissive: sel ? 0x18202c : 0,
            transparent,
            opacity,
            depthWrite: !transparent,
          })
      const mesh = new T.Mesh(geom, mat)
      mesh.userData = { id: obj.id, isObject: true, subId: pt.id, baseColor: pt.color }
      if (!opts.standardMat && sel) {
        mesh.add(
          new T.LineSegments(
            new T.EdgesGeometry(geom, 42),
            new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.64 }),
          ),
        )
      }
      group.add(mesh)
    }
    return group
  }

  const p = normalizeObjectParams(obj.type, obj.params)
  let specs: PartMeshSpec[]
  if (obj.type === 'skid_plate') {
    const res = buildSkidPlateSpecs(obj, parts, opts.fine)
    group.position.set(res.frame.origin[0], res.frame.origin[1], res.frame.origin[2])
    group.quaternion.copy(objectQuaternion(res.frame.rot))
    specs = res.specs
  } else {
    group.position.set(obj.pos[0], obj.pos[1], obj.pos[2])
    group.quaternion.copy(objectQuaternion(obj.rot))
    specs = PRIMITIVE_TYPES.includes(obj.type as PrimitiveType)
      ? [{ ...buildPrimitiveGeometry(obj.type as PrimitiveType, p, opts.fine), color: 'accent' }]
      : buildAssemblyParts(obj.type as AssemblyType, p, opts.fine)
  }

  const opacity = opts.ghost ? 0.42 : (obj.opacity ?? 1)
  const transparent = opacity < 0.999

  for (const spec of specs) {
    const baseColor = spec.color === 'accent' ? obj.color : spec.color
    const material = opts.standardMat
      ? new T.MeshStandardMaterial({
          color: baseColor,
          transparent,
          opacity,
          side: T.DoubleSide,
        })
      : new T.MeshPhongMaterial({
          color: baseColor,
          shininess: 27,
          specular: 0x555555,
          side: T.DoubleSide,
          emissive: sel ? 0x18202c : 0,
          transparent,
          opacity,
          depthWrite: !transparent,
        })

    const mesh = new T.Mesh(spec.geometry, material)
    mesh.userData = { id: obj.id, isObject: true, baseColor }
    if (spec.position) mesh.position.set(spec.position[0], spec.position[1], spec.position[2])
    if (spec.rotation) {
      mesh.rotation.set(spec.rotation[0] * DEG, spec.rotation[1] * DEG, spec.rotation[2] * DEG, 'XYZ')
    }
    const motion = spec.motion && previewPose.get(obj)?.[spec.motion]
    if (motion) mesh.applyMatrix4(motion)
    if (!opts.standardMat && !spec.noSelectEdges && (spec.showEdges || sel)) {
      const edge = new T.LineSegments(
        new T.EdgesGeometry(spec.geometry, spec.edgeAngle ?? 42),
        new T.LineBasicMaterial({
          color: sel ? 0xffffff : 0xfffaff,
          transparent: true,
          opacity: sel ? 0.65 : 0.22,
        }),
      )
      mesh.add(edge)
    }
    group.add(mesh)
  }

  return group
}

export function mirrorObjectGeometry(obj: SceneObject, axis: 0 | 1 | 2, origin: Coord) {
  const pos: Coord = [...obj.pos]
  pos[axis] = 2 * origin[axis] - pos[axis]

  const s = new T.Matrix4().makeScale(axis === 0 ? -1 : 1, axis === 1 ? -1 : 1, axis === 2 ? -1 : 1)
  const m = new T.Matrix4().makeRotationFromQuaternion(objectQuaternion(obj.rot))
  const mirroredMat = s.clone().multiply(m).multiply(s)
  const rot = quaternionToRot(new T.Quaternion().setFromRotationMatrix(mirroredMat))

  const params = { ...obj.params }
  if (obj.type === 'wheel' && axis === 1 && params.offset) params.offset *= -1
  if (obj.type === 'a_arm' && axis === 1) {
    params.side = params.side === 1 ? 0 : 1
  }
  if (obj.type === 'kart_pedal' && axis === 1) {
    params.mirror = params.mirror === 1 ? 0 : 1
  }

  let customMirrorFlip = obj.customMirrorFlip
  if (obj.type === 'custom') {
    const nextFlip: [boolean, boolean, boolean] = [...(obj.customMirrorFlip ?? [false, false, false])] as [
      boolean,
      boolean,
      boolean,
    ]
    nextFlip[axis] = !nextFlip[axis]
    customMirrorFlip = nextFlip.some(Boolean) ? nextFlip : undefined
  }

  return {
    pos,
    rot,
    params,
    color: obj.color,
    opacity: obj.opacity,
    ...(obj.type === 'custom' ? { customMirrorFlip } : {}),
  }
}

export function mirrorSceneObject(obj: SceneObject, axis: 0 | 1 | 2, origin: Coord): SceneObject | null {
  const geom = mirrorObjectGeometry(obj, axis, origin)
  const samePos =
    Math.abs(geom.pos[0] - obj.pos[0]) < 1e-4 &&
    Math.abs(geom.pos[1] - obj.pos[1]) < 1e-4 &&
    Math.abs(geom.pos[2] - obj.pos[2]) < 1e-4
  const q1 = objectQuaternion(obj.rot)
  const q2 = objectQuaternion(geom.rot)
  const sameRot = Math.abs(q1.dot(q2)) > 1 - 1e-6
  const sameSide = (geom.params.side ?? 0) === (obj.params.side ?? 0)
  const sameFlip =
    obj.type !== 'custom' ||
    ((geom.customMirrorFlip?.[0] ?? false) === (obj.customMirrorFlip?.[0] ?? false) &&
      (geom.customMirrorFlip?.[1] ?? false) === (obj.customMirrorFlip?.[1] ?? false) &&
      (geom.customMirrorFlip?.[2] ?? false) === (obj.customMirrorFlip?.[2] ?? false))
  if (samePos && sameRot && sameSide && sameFlip) return null
  return {
    ...obj,
    ...geom,
    id: uid(),
    name: obj.name + ' (симм.)',
    mirror: undefined,
  }
}

export function syncObjectMirrors(objects: SceneObject[], editedIds: Set<string>): SceneObject[] {
  const byId = new Map(objects.map((o) => [o.id, o]))
  const updates = new Map<string, SceneObject>()
  const handled = new Set<string>()
  const close = (a: Coord, b: Coord) =>
    Math.abs(a[0] - b[0]) < 1e-3 && Math.abs(a[1] - b[1]) < 1e-3 && Math.abs(a[2] - b[2]) < 1e-3

  for (const src of objects) {
    if (!src.mirror || !editedIds.has(src.id) || handled.has(src.id)) continue
    const peer = byId.get(src.mirror.peer)
    if (!peer) continue
    handled.add(src.id)
    handled.add(peer.id)
    const { axis, origin } = src.mirror
    if (!editedIds.has(peer.id)) {
      updates.set(peer.id, { ...peer, ...mirrorObjectGeometry(src, axis, origin) })
    } else {
      const expected = mirrorObjectGeometry(src, axis, origin)
      if (!close(peer.pos, expected.pos)) {
        const newOrigin: Coord = [...origin]
        newOrigin[axis] = (src.pos[axis] + peer.pos[axis]) / 2
        if (close(peer.pos, mirrorObjectGeometry(src, axis, newOrigin).pos)) {
          updates.set(src.id, { ...src, mirror: { ...src.mirror, origin: newOrigin } })
          updates.set(peer.id, { ...peer, mirror: { ...peer.mirror!, origin: newOrigin } })
        } else {
          updates.set(src.id, { ...src, mirror: undefined })
          updates.set(peer.id, { ...peer, mirror: undefined })
        }
      }
    }
  }
  return updates.size ? objects.map((o) => updates.get(o.id) ?? o) : objects
}

export function transformSceneObjects(
  objects: SceneObject[],
  ids: Set<string>,
  offset: T.Vector3,
  pivot: T.Vector3,
  axis?: T.Vector3,
  degrees = 0,
): SceneObject[] {
  const q = axis ? new T.Quaternion().setFromAxisAngle(axis, degrees * DEG) : null
  return objects.map((o) => {
    if (!ids.has(o.id) || o.sourcePartIds?.length) return o
    if (q) {
      const nextPos = new T.Vector3(...o.pos).sub(pivot).applyQuaternion(q).add(pivot)
      const nextQ = q.clone().multiply(objectQuaternion(o.rot))
      return {
        ...o,
        pos: nextPos.toArray(),
        rot: quaternionToRot(nextQ),
      }
    }
    return {
      ...o,
      pos: [o.pos[0] + offset.x, o.pos[1] + offset.y, o.pos[2] + offset.z],
    }
  })
}

export function rollSceneObjects(objects: SceneObject[], ids: Set<string>, degrees: number): SceneObject[] {
  const localDelta = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), degrees * DEG)
  return objects.map((o) => {
    if (!ids.has(o.id) || o.sourcePartIds?.length) return o
    const nextQ = objectQuaternion(o.rot).multiply(localDelta)
    return { ...o, rot: quaternionToRot(nextQ) }
  })
}

const cleanPos = (n: number) => {
  const r = Math.round(n * 1e4) / 1e4
  return Math.abs(r) < 1e-6 ? 0 : r
}

export function shockEndpoints(obj: SceneObject): [T.Vector3, T.Vector3] {
  const p = normalizeObjectParams('shock', obj.params)
  const center = new T.Vector3(...obj.pos)
  const zAxis = new T.Vector3(0, 0, 1).applyQuaternion(objectQuaternion(obj.rot)).normalize()
  const half = p.length * 0.5
  return [
    center.clone().addScaledVector(zAxis, -half),
    center.clone().addScaledVector(zAxis, half),
  ]
}

export function fitShockToEndpoints(
  obj: SceneObject,
  bot: T.Vector3,
  top: T.Vector3,
  fixedEnd?: 0 | 1,
  boltAxis?: T.Vector3,
): SceneObject {
  const raw = top.clone().sub(bot)
  const rawLen = raw.length()
  if (rawLen < 1e-4) return obj
  const p = normalizeObjectParams('shock', obj.params)
  const dir = raw.clone().normalize()
  let len = Math.max(100, Math.min(1200, boltAxis ? rawLen : Math.round(rawLen * 10) / 10))
  let coils = p.coils
  if (p.wireDiameter * coils >= len * 0.85) {
    coils = Math.max(3, Math.floor((len * 0.82) / Math.max(2, p.wireDiameter)))
    if (p.wireDiameter * coils >= len * 0.85) {
      len = Math.min(1200, Math.ceil((p.wireDiameter * coils) / 0.82))
    }
  }
  let effBot: T.Vector3
  let effTop: T.Vector3
  if (fixedEnd === 0) {
    effBot = bot.clone()
    effTop = bot.clone().addScaledVector(dir, len)
  } else if (fixedEnd === 1) {
    effTop = top.clone()
    effBot = top.clone().addScaledVector(dir, -len)
  } else {
    const mid0 = bot.clone().add(top).multiplyScalar(0.5)
    effBot = mid0.clone().addScaledVector(dir, -len * 0.5)
    effTop = mid0.clone().addScaledVector(dir, len * 0.5)
  }
  const mid = effBot.add(effTop).multiplyScalar(0.5)

  const [oldX, oldY] = objectBasis(obj)
  let newX: T.Vector3
  let newY: T.Vector3
  const yProj = (boltAxis ?? oldY).clone().projectOnPlane(dir)
  if (yProj.lengthSq() > 1e-4) {
    newY = yProj.normalize()
    newX = newY.clone().cross(dir).normalize()
    newY = dir.clone().cross(newX).normalize()
  } else {
    let xProj = oldX.clone().addScaledVector(dir, -oldX.dot(dir))
    if (xProj.lengthSq() <= 1e-4) {
      const fallback = Math.abs(dir.x) < 0.9 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0)
      xProj = fallback.clone().addScaledVector(dir, -fallback.dot(dir))
    }
    newX = xProj.normalize()
    newY = dir.clone().cross(newX).normalize()
  }
  const rot = quaternionToRot(new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(newX, newY, dir)))
  return {
    ...obj,
    pos: [cleanPos(mid.x), cleanPos(mid.y), cleanPos(mid.z)],
    rot,
    params: { ...p, length: len, coils },
  }
}
