import * as T from 'three'
import { driveCatalog, driveError, axleProfile, sprocketDisk, centers, chainMesh, sprocketMesh, outerFactor, chainPath } from './drive'
import { lowerEye, snapGroup, steeringTip, wishboneKnuckleDims, wishbonePoseAt, wishboneStaticPose, type MovingGroup } from './suspension'
import type { AssemblyType, Coord, ObjectCategory, SceneObjectType } from './model'
import { buildSkidPlateSpecs, SKID_PLATE_DEFAULTS } from './skidPlate'

export type ParamDef = {
  key: string
  label: string
  kind?: 'number' | 'toggle' | 'choice'
  unit?: string
  min: number
  max: number
  sliderMin?: number
  sliderMax?: number
  step?: number
  integer?: boolean
  hint?: string
  options?: { value: number; label: string }[]
}

export type ObjectOrientation = {
  front: Coord
  up: Coord
  summary: string
}

export type ObjectCatalogEntry = {
  type: SceneObjectType
  category: ObjectCategory
  label: string
  shortDesc: string
  defaultName: string
  defaultColor: string
  orientation: ObjectOrientation
  defaults: Record<string, number>
  fields: ParamDef[]
}

export type PartMeshSpec = {
  motion?: MovingGroup
  geometry: T.BufferGeometry
  color: string // hex or 'accent'
  position?: Coord
  rotation?: Coord // degrees Euler XYZ
  showEdges?: boolean
  edgeAngle?: number
  noSelectEdges?: boolean
}

const DEG = Math.PI / 180

export const ASSEMBLY_CATALOG: ObjectCatalogEntry[] = [
  {
    type: 'wheel',
    category: 'object',
    label: 'Колесо',
    shortDesc: 'Шина + диск + ступица с болтами',
    defaultName: 'Колесо',
    defaultColor: '#ffbe18',
    orientation: {
      front: [-1, 0, 0],
      up: [0, 0, 1],
      summary: 'Ось вращения вдоль Y; ступица и болты смотрят в +Y (наружу для правой стороны)',
    },
    defaults: {
      diameter: 410,
      width: 200,
      rimDiameter: 180,
      hubDiameter: 90,
      offset: 0,
      bolts: 4,
    },
    fields: [
      { key: 'diameter', label: 'Диаметр шины', unit: 'мм', min: 100, max: 1200, sliderMin: 150, sliderMax: 750, step: 5 },
      { key: 'width', label: 'Ширина', unit: 'мм', min: 30, max: 500, sliderMin: 60, sliderMax: 360, step: 5 },
      { key: 'rimDiameter', label: 'Диаметр диска', unit: 'мм', min: 50, max: 900, sliderMin: 80, sliderMax: 450, step: 5 },
      { key: 'hubDiameter', label: 'Диаметр ступицы', unit: 'мм', min: 20, max: 400, sliderMin: 30, sliderMax: 220, step: 2 },
      { key: 'offset', label: 'Вылет ET', unit: 'мм', min: -200, max: 200, sliderMin: -120, sliderMax: 120, step: 2 },
      { key: 'bolts', label: 'Болтов', min: 3, max: 8, integer: true, step: 1 },
    ],
  },
  {
    type: 'shock',
    category: 'object',
    label: 'Амортизатор',
    shortDesc: 'Койловер с витой пружиной и ушами',
    defaultName: 'Амортизатор',
    defaultColor: '#f2543e',
    orientation: {
      front: [0, 0, 1],
      up: [0, 0, 1],
      summary: 'Ось цилиндра по Z (низ −Z, верх +Z), уши крепления вдоль Y (для оси болта по X поверните Z+90°)',
    },
    defaults: {
      length: 320,
      springDiameter: 64,
      wireDiameter: 8,
      coils: 9,
      bodyDiameter: 40,
      rodDiameter: 14,
      eyeDiameter: 26,
      eyeWidth: 24,
      mounts: 0,
    },
    fields: [
      { key: 'length', label: 'Длина по осям', unit: 'мм', min: 100, max: 1200, sliderMin: 150, sliderMax: 650, step: 5 },
      { key: 'springDiameter', label: 'Диаметр пружины', unit: 'мм', min: 20, max: 200, sliderMin: 30, sliderMax: 140, step: 2 },
      { key: 'wireDiameter', label: 'Толщина прутка', unit: 'мм', min: 2, max: 30, sliderMin: 3, sliderMax: 20, step: 0.5 },
      { key: 'coils', label: 'Витков', min: 3, max: 25, integer: true, step: 1 },
      { key: 'bodyDiameter', label: 'Корпус Ø', unit: 'мм', min: 14, max: 150, sliderMin: 16, sliderMax: 90, step: 1 },
      { key: 'rodDiameter', label: 'Шток Ø', unit: 'мм', min: 6, max: 60, sliderMin: 8, sliderMax: 36, step: 1 },
      { key: 'eyeDiameter', label: 'Ухо Ø', unit: 'мм', min: 10, max: 80, sliderMin: 12, sliderMax: 60, step: 1 },
      { key: 'eyeWidth', label: 'Ширина уха', unit: 'мм', min: 8, max: 80, sliderMin: 10, sliderMax: 60, step: 1 },
      {
        key: 'mounts',
        label: 'Кронштейны ушек (0–3)',
        min: 0,
        max: 3,
        integer: true,
        step: 1,
        hint: '0 = только ушки, 1 = верх. П-кронштейн, 2 = нижн. П-кронштейн, 3 = оба П-кронштейна',
      },
    ],
  },
  {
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
  },
  ...driveCatalog,
  {
    type: 'gearbox',
    category: 'object',
    label: 'Коробка / Вариатор',
    shortDesc: 'Редуктор или вариатор с входным/выходным валом',
    defaultName: 'Коробка',
    defaultColor: '#78b9fa',
    orientation: {
      front: [-1, 0, 0],
      up: [0, 0, 1],
      summary: 'Входной вал со стороны −Y, выходной вал выходит в +Y',
    },
    defaults: {
      length: 260,
      width: 140,
      height: 170,
      centerDistance: 150,
      shaftDiameter: 20,
      shaftLength: 55,
    },
    fields: [
      { key: 'length', label: 'Длина X', unit: 'мм', min: 60, max: 900, sliderMin: 100, sliderMax: 550, step: 5 },
      { key: 'width', label: 'Ширина Y', unit: 'мм', min: 40, max: 600, sliderMin: 60, sliderMax: 350, step: 5 },
      { key: 'height', label: 'Высота Z', unit: 'мм', min: 50, max: 600, sliderMin: 70, sliderMax: 380, step: 5 },
      {
        key: 'centerDistance',
        label: 'Межцентровое',
        unit: 'мм',
        min: 0,
        max: 600,
        sliderMin: 0,
        sliderMax: 350,
        step: 5,
        hint: '0 = корпус КПП, >0 = шкивы вариатора',
      },
      { key: 'shaftDiameter', label: 'Диаметр вала', unit: 'мм', min: 8, max: 80, sliderMin: 10, sliderMax: 50, step: 1 },
      { key: 'shaftLength', label: 'Вылет вала', unit: 'мм', min: 10, max: 250, sliderMin: 15, sliderMax: 150, step: 2 },
    ],
  },
  {
    type: 'fuel_tank',
    category: 'object',
    label: 'Топливный бак',
    shortDesc: 'Скруглённый бак с горловиной и кронштейнами',
    defaultName: 'Топливный бак',
    defaultColor: '#44d0a6',
    orientation: {
      front: [-1, 0, 0],
      up: [0, 0, 1],
      summary: 'Горловина сверху (+Z), краник снизу (−Z), длина по X',
    },
    defaults: {
      length: 260,
      width: 180,
      height: 155,
      cornerRadius: 24,
      capDiameter: 48,
      capHeight: 28,
    },
    fields: [
      { key: 'length', label: 'Длина X', unit: 'мм', min: 80, max: 1200, sliderMin: 100, sliderMax: 650, step: 5 },
      { key: 'width', label: 'Ширина Y', unit: 'мм', min: 60, max: 800, sliderMin: 80, sliderMax: 500, step: 5 },
      { key: 'height', label: 'Высота Z', unit: 'мм', min: 50, max: 600, sliderMin: 60, sliderMax: 400, step: 5 },
      { key: 'cornerRadius', label: 'Скругление', unit: 'мм', min: 0, max: 200, sliderMin: 0, sliderMax: 80, step: 1 },
      { key: 'capDiameter', label: 'Горловина Ø', unit: 'мм', min: 20, max: 120, sliderMin: 24, sliderMax: 90, step: 1 },
      { key: 'capHeight', label: 'Высота горловины', unit: 'мм', min: 8, max: 100, sliderMin: 10, sliderMax: 70, step: 1 },
    ],
  },
  {
    type: 'steering',
    category: 'object',
    label: 'Рулевая',
    shortDesc: 'Рейка, кардан, вал и рулевое колесо',
    defaultName: 'Рулевая',
    defaultColor: '#ffbe18',
    orientation: {
      front: [-1, 0, 0],
      up: [0, 0, 1],
      summary: 'Рейка вдоль Y, рулевой вал и руль уходят назад-вверх (+X, +Z) к пилоту',
    },
    defaults: {
      rackWidth: 320,
      shaftLength: 520,
      wheelDiameter: 270,
      columnAngle: 30,
      shaftDiameter: 18,
    },
    fields: [
      { key: 'rackWidth', label: 'Ширина рейки', unit: 'мм', min: 120, max: 1200, sliderMin: 160, sliderMax: 650, step: 5 },
      { key: 'shaftLength', label: 'Длина вала', unit: 'мм', min: 150, max: 1200, sliderMin: 200, sliderMax: 900, step: 5 },
      { key: 'wheelDiameter', label: 'Диаметр руля', unit: 'мм', min: 160, max: 450, sliderMin: 180, sliderMax: 420, step: 5 },
      { key: 'columnAngle', label: 'Угол колонки', unit: '°', min: 0, max: 80, sliderMin: 0, sliderMax: 75, step: 1 },
      { key: 'shaftDiameter', label: 'Диаметр вала', unit: 'мм', min: 10, max: 40, sliderMin: 10, sliderMax: 36, step: 1 },
    ],
  },
  {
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
  },
  {
    type: 'seat',
    category: 'object',
    label: 'Сиденье',
    shortDesc: 'Ковш пилота с боковой поддержкой и салазками',
    defaultName: 'Сиденье',
    defaultColor: '#57627a',
    orientation: {
      front: [-1, 0, 0],
      up: [0, 0, 1],
      summary: 'Пилот сидит лицом вперёд (−X), спинка сзади (+X) наклонена назад, салазки снизу (−Z)',
    },
    defaults: {
      width: 410,
      depth: 430,
      backHeight: 580,
      reclineDeg: 18,
      thickness: 60,
    },
    fields: [
      { key: 'width', label: 'Ширина', unit: 'мм', min: 250, max: 700, sliderMin: 280, sliderMax: 600, step: 5 },
      { key: 'depth', label: 'Глубина', unit: 'мм', min: 250, max: 700, sliderMin: 280, sliderMax: 600, step: 5 },
      { key: 'backHeight', label: 'Высота спинки', unit: 'мм', min: 250, max: 900, sliderMin: 300, sliderMax: 800, step: 5 },
      { key: 'reclineDeg', label: 'Наклон спинки', unit: '°', min: 0, max: 45, sliderMin: 0, sliderMax: 45, step: 1 },
      { key: 'thickness', label: 'Толщина подушки', unit: 'мм', min: 25, max: 140, sliderMin: 25, sliderMax: 120, step: 2 },
    ],
  },
  {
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
  },
  {
    type: 'brake',
    category: 'object',
    label: 'Тормозной диск + суппорт',
    shortDesc: 'Тормозной ротор и суппорт под обод колеса',
    defaultName: 'Тормоз',
    defaultColor: '#f2543e',
    orientation: {
      front: [-1, 0, 0],
      up: [0, 0, 1],
      summary: 'Диск в плоскости XZ (ось вдоль Y), суппорт в плоскости XZ под углом caliperAngle',
    },
    defaults: {
      discDiameter: 220,
      discThickness: 6,
      boreDiameter: 58,
      caliperSize: 62,
      caliperAngle: 45,
    },
    fields: [
      { key: 'discDiameter', label: 'Диаметр диска', unit: 'мм', min: 100, max: 420, sliderMin: 140, sliderMax: 360, step: 2 },
      { key: 'discThickness', label: 'Толщина диска', unit: 'мм', min: 3, max: 36, sliderMin: 4, sliderMax: 28, step: 0.5 },
      { key: 'boreDiameter', label: 'ЦО ступицы', unit: 'мм', min: 15, max: 200, sliderMin: 25, sliderMax: 120, step: 1 },
      { key: 'caliperSize', label: 'Размер суппорта', unit: 'мм', min: 30, max: 140, sliderMin: 40, sliderMax: 110, step: 2 },
      { key: 'caliperAngle', label: 'Угол суппорта', unit: '°', min: 0, max: 360, sliderMin: 0, sliderMax: 360, step: 5 },
    ],
  },
  {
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
  },
  {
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
  },
  {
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
  },
  {
    type: 'a_arm',
    category: 'object',
    label: 'Рычаги подвески',
    shortDesc: 'А-рычаг, верхний U-рычаг и кулак со ступицей 4×110 (ATV)',
    defaultName: 'Рычаги',
    defaultColor: '#3a4250',
    orientation: {
      front: [-1, 0, 0],
      up: [0, 0, 1],
      summary: 'Оси сайлентблоков вдоль X; при side=0 рычаг вытянут в +Y, сошка кулака смотрит назад (+X)',
    },
    defaults: {
      mode: 2,
      reach: 190,
      upperReach: 165,
      pivotWidth: 185,
      armSpacing: 110,
      armAngle: 0,
      tubeDiameter: 22,
      shockOffset: 105,
      withHub: 1,
      hubLength: 48,
      side: 0,
      frameMounts: 1,
      mountDepth: 26,
      upperMountDepth: 0,
      upperMountOffsetY: 0,
      knuckleHeight: 0,
      knuckleDeltaY: 0,
    },
    fields: [
      {
        key: 'mode',
        label: 'Тип узла (0/1/2)',
        min: 0,
        max: 2,
        integer: true,
        step: 1,
        hint: '0 = нижний А-рычаг, 1 = верхний U-рычаг, 2 = полный узел (верх+низ)',
      },
      { key: 'reach', label: 'Вылет нижний', unit: 'мм', min: 80, max: 600, sliderMin: 100, sliderMax: 420, step: 5 },
      { key: 'upperReach', label: 'Вылет верхний', unit: 'мм', min: 70, max: 600, sliderMin: 90, sliderMax: 420, step: 5 },
      { key: 'pivotWidth', label: 'База на раме', unit: 'мм', min: 80, max: 500, sliderMin: 100, sliderMax: 350, step: 5 },
      { key: 'armSpacing', label: 'Разнос по высоте', unit: 'мм', min: 50, max: 300, sliderMin: 60, sliderMax: 220, step: 5 },
      {
        key: 'armAngle',
        label: 'Угол рычагов',
        unit: '°',
        min: -45,
        max: 45,
        sliderMin: -35,
        sliderMax: 35,
        step: 1,
        hint: '0° = горизонтально, >0° = вверх, <0° = вниз от рамы к ступице',
      },
      { key: 'tubeDiameter', label: 'Диаметр трубы', unit: 'мм', min: 12, max: 50, sliderMin: 14, sliderMax: 38, step: 1 },
      {
        key: 'shockOffset',
        label: 'Ухо аморта',
        unit: 'мм',
        min: 0,
        max: 550,
        sliderMin: 0,
        sliderMax: 380,
        step: 5,
        hint: '0 = без уха, >0 = вылет П-уха от рамы',
      },
      {
        key: 'withHub',
        label: 'Кулак + ступица',
        min: 0,
        max: 1,
        integer: true,
        step: 1,
        hint: '1 = поворотный кулак и ступица 4×110, 0 = только рычаги',
      },
      {
        key: 'hubLength',
        label: 'Длина ступицы',
        unit: 'мм',
        min: 25,
        max: 220,
        sliderMin: 30,
        sliderMax: 160,
        step: 2,
        hint: 'Вынос цапфы и фланца ступицы 4×110 от поворотного кулака',
      },
      {
        key: 'side',
        label: 'Сторона (0/1)',
        min: 0,
        max: 1,
        integer: true,
        step: 1,
        hint: '0 = правая (+Y), 1 = левая (−Y)',
      },
      {
        key: 'frameMounts',
        label: 'Крепления к раме (0/1/2)',
        min: 0,
        max: 2,
        integer: true,
        step: 1,
        hint: '0 = без креплений, 1 = приварные уши с болтами, 2 = П-кронштейн с площадкой сварки',
      },
      {
        key: 'mountDepth',
        label: 'Вылет креплений к раме',
        unit: 'мм',
        min: 14,
        max: 200,
        sliderMin: 16,
        sliderMax: 120,
        step: 2,
        hint: 'Глубина приварных ушей в сторону трубы рамы',
      },
      {
        key: 'upperMountDepth',
        label: 'Вылет верх. крепления',
        unit: 'мм',
        min: 0,
        max: 200,
        sliderMin: 0,
        sliderMax: 120,
        step: 2,
        hint: '0 = как у нижнего, >0 = свой вылет верхних ушей до рамы',
      },
      {
        key: 'upperMountOffsetY',
        label: 'Смещение верх. базы (Y)',
        unit: 'мм',
        min: -150,
        max: 150,
        sliderMin: -80,
        sliderMax: 80,
        step: 2,
        hint: 'Сдвиг верхнего крепления к раме по оси Y относительно нижнего',
      },
      {
        key: 'knuckleHeight',
        label: 'Высота кулака',
        unit: 'мм',
        min: 0,
        max: 300,
        sliderMin: 0,
        sliderMax: 220,
        step: 1,
        hint: '0 = авто по разносу на раме, >0 = фиксированная длина кулака (4-звенник)',
      },
      {
        key: 'knuckleDeltaY',
        label: 'Смещение шаровых кулака (Y)',
        unit: 'мм',
        min: -200,
        max: 200,
        sliderMin: -100,
        sliderMax: 100,
        step: 1,
        hint: 'Горизонтальный сдвиг верхней шаровой кулака при фиксированной высоте кулака',
      },
    ],
  },
  {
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
  },
  {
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
  },
  {
    type: 'rear_swingarm',
    category: 'object',
    label: 'Задний маятник',
    shortDesc: 'Независимая задняя подвеска на втулках к раме',
    defaultName: 'Задний маятник',
    defaultColor: '#ffbe18',
    orientation: {
      front: [-1, 0, 0],
      up: [0, 0, 1],
      summary: 'Шарнирные втулки к раме в X=0, Y=±(pivotSpan/2 − bushingInset), усилитель и уши амортов на +shockOffset, подшипники оси снизу балок на +axleOffset (-bearingDrop по Z), задняя замыкающая балка в +length',
    },
    defaults: {
      length: 520,
      pivotSpan: 420,
      bushingInset: 0,
      rearWidth: 460,
      tubeSize: 30,
      dropZ: 0,
      bushingDiameter: 44,
      bushingLength: 62,
      shockOffset: 170,
      extraCrossOffset: 0,
      axleOffset: 380,
      bearingDrop: 46,
      bearingDiameter: 52,
      rearClose: 1,
      trussStyle: 0,
      frameMounts: 2,
      mountDepth: 32,
    },
    fields: [
      {
        key: 'length',
        label: 'Длина маятника X',
        unit: 'мм',
        min: 220,
        max: 900,
        sliderMin: 280,
        sliderMax: 760,
        step: 10,
        hint: 'Общая длина маятника от оси шарнира до задней замыкающей балки',
      },
      {
        key: 'pivotSpan',
        label: 'Исходная база втулок Y',
        unit: 'мм',
        min: 180,
        max: 900,
        sliderMin: 220,
        sliderMax: 760,
        step: 10,
        hint: 'Расстояние между центрами втулок при нулевом смещении',
      },
      {
        key: 'bushingInset',
        label: 'Смещение втулок к центру Y',
        unit: 'мм',
        min: 0,
        max: 450,
        step: 1,
        hint: 'Сдвиг каждой втулки и её крепления к центру маятника. 20 мм с каждой стороны уменьшает расстояние между втулками на 40 мм.',
      },
      { key: 'rearWidth', label: 'Ширина под ось Y', unit: 'мм', min: 180, max: 1000, sliderMin: 220, sliderMax: 820, step: 10 },
      { key: 'tubeSize', label: 'Профиль рычага', unit: 'мм', min: 18, max: 55, sliderMin: 20, sliderMax: 45, step: 2 },
      {
        key: 'dropZ',
        label: 'Смещение балок по Z',
        unit: 'мм',
        min: -200,
        max: 200,
        sliderMin: -140,
        sliderMax: 140,
        step: 5,
        hint: 'Угол/понижение продольных балок от шарнира к задней части',
      },
      {
        key: 'bushingDiameter',
        label: 'Диаметр втулки Ø',
        unit: 'мм',
        min: 24,
        max: 72,
        sliderMin: 28,
        sliderMax: 64,
        step: 2,
        hint: 'Наружный Ø резинометаллической втулки (сайлентблока)',
      },
      { key: 'bushingLength', label: 'Длина втулки', unit: 'мм', min: 34, max: 110, sliderMin: 40, sliderMax: 90, step: 2 },
      {
        key: 'shockOffset',
        label: 'Ухо аморта / усилитель X',
        unit: 'мм',
        min: 0,
        max: 750,
        sliderMin: 0,
        sliderMax: 550,
        step: 10,
        hint: '0 = без ушей, >0 = отступ ушей амортизатора и поперечного усилителя от шарнира',
      },
      {
        key: 'extraCrossOffset',
        label: 'Доп. поперечина X',
        unit: 'мм',
        min: 0,
        max: 860,
        sliderMin: 0,
        sliderMax: 720,
        step: 10,
        hint: '0 = без доп. балки, >0 = отступ дополнительной поперечной балки от шарнира',
      },
      {
        key: 'axleOffset',
        label: 'Положение оси (подшипники) X',
        unit: 'мм',
        min: 140,
        max: 880,
        sliderMin: 180,
        sliderMax: 700,
        step: 10,
        hint: 'Отступ подшипников задней оси от шарнира (меньше длины = ось защищена задней балкой)',
      },
      {
        key: 'bearingDrop',
        label: 'Опускание подшипника Z',
        unit: 'мм',
        min: 0,
        max: 140,
        sliderMin: 0,
        sliderMax: 100,
        step: 2,
        hint: '0 = вровень с балкой, >0 = подшипник снизу балки на кронштейне',
      },
      {
        key: 'bearingDiameter',
        label: 'Диаметр подшипника Ø',
        unit: 'мм',
        min: 30,
        max: 90,
        sliderMin: 36,
        sliderMax: 76,
        step: 2,
        hint: 'Наружный Ø корпуса фланцевого подшипника задней оси',
      },
      {
        key: 'rearClose',
        label: 'Задняя балка (0/1/2)',
        min: 0,
        max: 2,
        integer: true,
        step: 1,
        hint: '0 = открытые концы, 1 = прямая замыкающая балка, 2 = скошенный защитный бампер',
      },
      {
        key: 'trussStyle',
        label: 'Тип фермы (0/1)',
        min: 0,
        max: 1,
        integer: true,
        step: 1,
        hint: '0 = плоская замкнутая рама, 1 = усиленная ферма с нижней раскосиной',
      },
      {
        key: 'frameMounts',
        label: 'Крепления к раме (0/1/2)',
        min: 0,
        max: 2,
        integer: true,
        step: 1,
        hint: '0 = без креплений, 1 = приварные уши с болтами, 2 = П-кронштейны с площадками сварки',
      },
      {
        key: 'mountDepth',
        label: 'Вылет креплений к раме',
        unit: 'мм',
        min: 18,
        max: 90,
        sliderMin: 20,
        sliderMax: 70,
        step: 2,
        hint: 'Глубина приварных кронштейнов в сторону поперечины рамы',
      },
    ],
  },
  {
    type: 'pivot_bushing',
    category: 'object',
    label: 'Сайлентблок / шарнир',
    shortDesc: 'Втулка в стальной обойме с П-кронштейном, болтом и ответным креплением',
    defaultName: 'Шарнир',
    defaultColor: '#c7d0de',
    orientation: {
      front: [-1, 0, 0],
      up: [0, 0, 1],
      summary: 'Ось втулки и болта вдоль Y, пятка сварки кронштейна на -X, стальная обойма и ответное крепление на +X (поворот вокруг Y на mateAngle°)',
    },
    defaults: {
      bushingDiameter: 44,
      bushingLength: 62,
      boltDiameter: 12,
      mountStyle: 2,
      mountDepth: 32,
      earThickness: 5.5,
      sleeveWall: 4,
      mateStyle: 1,
      mateHeight: 64,
      mateWidth: 50,
      mateThickness: 8,
      mateOffset: 0,
      mateAngle: 0,
    },
    fields: [
      {
        key: 'bushingDiameter',
        label: 'Диаметр втулки Ø',
        unit: 'мм',
        min: 20,
        max: 90,
        sliderMin: 24,
        sliderMax: 72,
        step: 2,
        hint: 'Наружный Ø обоймы сайлентблока',
      },
      {
        key: 'bushingLength',
        label: 'Длина втулки',
        unit: 'мм',
        min: 24,
        max: 140,
        sliderMin: 30,
        sliderMax: 100,
        step: 2,
        hint: 'Длина резинометаллической втулки вдоль оси Y',
      },
      {
        key: 'boltDiameter',
        label: 'Болт Ø',
        unit: 'мм',
        min: 6,
        max: 24,
        sliderMin: 8,
        sliderMax: 20,
        step: 1,
        hint: 'Диаметр осевого болта (M8–M20)',
      },
      {
        key: 'mountStyle',
        label: 'Крепление к раме (0/1/2)',
        min: 0,
        max: 2,
        integer: true,
        step: 1,
        hint: '0 = только сайлентблок, 1 = уши с болтом, 2 = П-кронштейн с площадкой сварки',
      },
      {
        key: 'mountDepth',
        label: 'Вылет кронштейна',
        unit: 'мм',
        min: 16,
        max: 100,
        sliderMin: 20,
        sliderMax: 70,
        step: 2,
        hint: 'Глубина проушин от оси болта до площадки сварки (-X)',
      },
      { key: 'earThickness', label: 'Толщина уха', unit: 'мм', min: 3, max: 16, sliderMin: 3, sliderMax: 12, step: 0.5 },
      {
        key: 'sleeveWall',
        label: 'Стенка цилиндра',
        unit: 'мм',
        min: 2,
        max: 14,
        sliderMin: 2,
        sliderMax: 10,
        step: 0.5,
        hint: 'Толщина стенки металлического цилиндра (обоймы) вокруг втулки',
      },
      {
        key: 'mateStyle',
        label: 'Ответное крепление (0/1/2)',
        min: 0,
        max: 2,
        integer: true,
        step: 1,
        hint: '0 = нет, 1 = вертикальное крепление, 2 = горизонтальная пластина',
      },
      {
        key: 'mateHeight',
        label: 'Высота крепления',
        unit: 'мм',
        min: 20,
        max: 220,
        sliderMin: 24,
        sliderMax: 140,
        step: 2,
        hint: 'Высота вертикального крепления (или вылет горизонтальной пластины)',
      },
      {
        key: 'mateWidth',
        label: 'Ширина крепления',
        unit: 'мм',
        min: 10,
        max: 200,
        sliderMin: 16,
        sliderMax: 140,
        step: 2,
        hint: 'Ширина ответного крепления вдоль оси Y',
      },
      {
        key: 'mateThickness',
        label: 'Толщина крепления',
        unit: 'мм',
        min: 2,
        max: 30,
        sliderMin: 3,
        sliderMax: 20,
        step: 0.5,
        hint: 'Толщина металла ответного крепления',
      },
      {
        key: 'mateOffset',
        label: 'Вылет крепления',
        unit: 'мм',
        min: 0,
        max: 150,
        sliderMin: 0,
        sliderMax: 100,
        step: 2,
        hint: 'Отступ вертикального крепления от цилиндра (при > 0 добавляются косынки)',
      },
      {
        key: 'mateAngle',
        label: 'Угол крепления',
        unit: '°',
        min: -180,
        max: 180,
        sliderMin: -180,
        sliderMax: 180,
        step: 1,
        hint: 'Поворот ответного крепления вокруг оси шарнира Y (0° = +X, +90° = вверх +Z, −90° = вниз −Z)',
      },
    ],
  },
  {
    type: 'kart_pedal',
    category: 'object',
    label: 'Педаль (картинг)',
    shortDesc: 'Одиночная педаль газа/тормоза с болтом, пружиной и перфорированной накладкой',
    defaultName: 'Педаль',
    defaultColor: '#c7d0de',
    orientation: {
      front: [-1, 0, 0],
      up: [0, 0, 1],
      summary: 'Ось шарнира в (0,0,0), болт вдоль ±Y (mirror=0/1), рычаг с отверстиями вверх (+Z) с наклоном вперёд (−X), перфорированная накладка смотрит на водителя (+X)',
    },
    defaults: {
      mirror: 0,
      height: 175,
      padWidth: 56,
      padHeight: 78,
      armWidth: 22,
      thickness: 5,
      angleDeg: 18,
      offsetY: 24,
      boltDiameter: 10,
      boltLength: 52,
      withSpring: 1,
    },
    fields: [
      {
        key: 'mirror',
        label: 'Отзеркалить (0/1)',
        min: 0,
        max: 1,
        integer: true,
        step: 1,
        hint: '0 = правая (газ), 1 = левая (тормоз, зеркально по Y)',
      },
      {
        key: 'height',
        label: 'Высота рычага Z',
        unit: 'мм',
        min: 100,
        max: 320,
        sliderMin: 120,
        sliderMax: 260,
        step: 5,
        hint: 'Длина рычага от оси болта до центра накладки',
      },
      {
        key: 'padWidth',
        label: 'Ширина накладки Y',
        unit: 'мм',
        min: 32,
        max: 110,
        sliderMin: 38,
        sliderMax: 90,
        step: 2,
      },
      {
        key: 'padHeight',
        label: 'Высота накладки Z',
        unit: 'мм',
        min: 40,
        max: 140,
        sliderMin: 50,
        sliderMax: 115,
        step: 2,
      },
      {
        key: 'armWidth',
        label: 'Ширина рычага',
        unit: 'мм',
        min: 12,
        max: 40,
        sliderMin: 16,
        sliderMax: 34,
        step: 2,
      },
      {
        key: 'thickness',
        label: 'Толщина металла',
        unit: 'мм',
        min: 3,
        max: 10,
        sliderMin: 3,
        sliderMax: 8,
        step: 0.5,
      },
      {
        key: 'angleDeg',
        label: 'Наклон вперёд',
        unit: '°',
        min: -35,
        max: 50,
        sliderMin: -20,
        sliderMax: 40,
        step: 2,
        hint: 'Угол наклона рычага вперёд (−X)',
      },
      {
        key: 'offsetY',
        label: 'Смещение накладки Y',
        unit: 'мм',
        min: 0,
        max: 80,
        sliderMin: 0,
        sliderMax: 60,
        step: 2,
        hint: 'Боковой вынос накладки относительно рычага',
      },
      {
        key: 'boltDiameter',
        label: 'Диаметр болта Ø',
        unit: 'мм',
        min: 6,
        max: 16,
        sliderMin: 6,
        sliderMax: 14,
        step: 1,
      },
      {
        key: 'boltLength',
        label: 'Длина болта',
        unit: 'мм',
        min: 24,
        max: 100,
        sliderMin: 30,
        sliderMax: 80,
        step: 2,
      },
      {
        key: 'withSpring',
        label: 'Возвратная пружина (0/1)',
        min: 0,
        max: 1,
        integer: true,
        step: 1,
        hint: '0 = без пружины, 1 = пружина кручения на оси',
      },
    ],
  },
]

export function validateAssemblyParams(type: AssemblyType, p: Record<string, number>): string | null {
  if (type === 'chain' || type === 'sprocket') return driveError(type,p)
  if (type === 'wheel') {
    if (p.rimDiameter > p.diameter - 20) return 'Диаметр диска должен быть минимум на 20 мм меньше шины'
    if (p.hubDiameter > p.rimDiameter - 10) return 'Ступица должна быть минимум на 10 мм меньше диска'
  } else if (type === 'shock') {
    if (p.rodDiameter >= p.bodyDiameter) return 'Шток должен быть тоньше корпуса амортизатора'
    if (p.bodyDiameter >= p.springDiameter - p.wireDiameter)
      return 'Корпус должен помещаться внутри пружины'
    if (p.wireDiameter * p.coils >= p.length * 0.85)
      return 'Слишком много витков или толстый пруток для заданной длины'
  } else if (type === 'gearbox') {
    if (p.centerDistance > 0 && p.centerDistance > p.length - 20)
      return 'Межцентровое расстояние должно быть меньше длины корпуса минимум на 20 мм'
  } else if (type === 'fuel_tank') {
    const minSide = Math.min(p.length, p.width)
    if (p.cornerRadius > minSide / 2 - 2) return 'Радиус скругления слишком велик для габаритов бака'
    if (p.capDiameter > minSide - 10) return 'Горловина слишком широка для габаритов бака'
  } else if (type === 'cv_joint') {
    if (p.shaftDiameter >= p.jointDiameter - 4) return 'Вал должен быть тоньше корпуса гранаты'
    if (p.shaftLength > 0 && p.shaftLength < p.jointLength * 1.4)
      return 'Длина привода должна быть 0 (одна граната) или минимум в 1,4 раза больше длины корпуса'
  } else if (type === 'brake') {
    if (p.boreDiameter > p.discDiameter - 30)
      return 'Ступичное отверстие должно быть минимум на 30 мм меньше диска'
  } else if (type === 'bracket') {
    if (p.holeDiameter > Math.min(p.width, p.height) - 6)
      return 'Отверстие слишком велико для габаритов кронштейна'
  } else if (type === 'a_arm') {
    if (p.shockOffset > p.reach - p.tubeDiameter * 1.5)
      return 'Ухо амортизатора должно помещаться в пределах вылета нижнего рычага'
    if (p.pivotWidth < p.tubeDiameter * 3)
      return 'База на раме слишком узкая для заданного диаметра трубы'
    if (p.mode === 2 && !((p.knuckleHeight ?? 0) > 0) && Math.abs(p.reach - (p.upperReach + (p.upperMountOffsetY ?? 0))) > p.armSpacing * 1.2)
      return 'Слишком большая разница между верхним и нижним рычагом для заданного разноса'
    if (p.mode === 2 && !wishbonePoseAt(p, (p.armAngle ?? 0) * DEG))
      return 'Угол рычагов недостижим для заданных вылетов и разноса'
  } else if (type === 'skid_plate') {
    if (p.cornerRadius > Math.min(p.w, p.d) / 2 - 0.1)
      return 'Радиус скругления слишком велик для габаритов пластины'
  } else if (type === 'rear_axle') {
    if (Math.abs(p.sprocketPos) > p.length / 2 - 20)
      return 'Звезда должна находиться в пределах длины вала'
    if (Math.abs(p.brakePos) > p.length / 2 - 20)
      return 'Тормозной диск должен находиться в пределах длины вала'
    if (p.bearingSpan > p.length - 60)
      return 'Разнос подшипников должен быть минимум на 60 мм меньше длины вала'
    if (p.sprocketDiameter < p.shaftDiameter + 30)
      return 'Диаметр звезды должен быть минимум на 30 мм больше диаметра вала'
    if (p.discDiameter < p.shaftDiameter + 40)
      return 'Диаметр тормозного диска должен быть минимум на 40 мм больше диаметра вала'
  } else if (type === 'rear_swingarm') {
    if (p.shockOffset > p.length - 40)
      return 'Ухо амортизатора должно помещаться в пределах длины маятника'
    if ((p.extraCrossOffset ?? 0) > p.length - 40)
      return 'Дополнительная балка должна помещаться в пределах длины маятника'
    if (p.axleOffset > p.length)
      return 'Положение оси не может превышать длину маятника'
    if (p.bushingLength > p.pivotSpan * 0.45)
      return 'Длина втулки слишком велика для заданной базы на раме'
    if ((p.bushingInset ?? 0) > rearSwingarmBushingSpacing(p).maxInset)
      return 'Уменьшите смещение втулок, чтобы их крепления не пересекались'
    if (p.tubeSize > p.bushingLength - 8)
      return 'Профиль рычага должен помещаться на длине обоймы втулки'
  } else if (type === 'pivot_bushing') {
    if (p.boltDiameter > p.bushingDiameter * 0.55)
      return 'Диаметр болта слишком велик для заданного диаметра втулки'
  }
  return null
}

export function assemblySize(type: AssemblyType, p: Record<string, number>): Coord {
  switch (type) {
    case 'sprocket': {
      const od = outerFactor(p.teeth) * p.pitch
      return [od, Math.max(p.thickness, p.hubWidth), od]
    }
    case 'chain': {
      const sag = !driveError(type,p) ? chainPath(p).sag : 0
      return [p.centerDistance+(p.diameterA+p.diameterB)/2+p.plateHeight,
        p.innerWidth+4*p.thickness+1.6,Math.max(p.diameterA,p.diameterB)+p.plateHeight+sag]
    }
    case 'wheel':
      return [p.diameter, p.width, p.diameter]
    case 'shock': {
      const d = Math.max(p.springDiameter + p.wireDiameter, p.eyeDiameter)
      return [d, Math.max(d, p.eyeWidth), p.length + p.eyeDiameter]
    }
    case 'engine':
      return [p.length, p.width + p.shaftLength, p.height]
    case 'gearbox':
      return [p.length, p.width + p.shaftLength, p.height]
    case 'fuel_tank':
      return [p.length, p.width, p.height + p.capHeight]
    case 'steering': {
      const rad = p.columnAngle * DEG
      const topZ = Math.sin(rad) * p.shaftLength + (p.wheelDiameter / 2) * Math.cos(rad)
      const botZ = Math.min(-24, -(p.wheelDiameter / 2) * Math.cos(rad))
      const maxX = Math.cos(rad) * p.shaftLength + (p.wheelDiameter / 2) * Math.sin(rad)
      return [Math.max(50, maxX + 30), Math.max(p.rackWidth, p.wheelDiameter), topZ - botZ]
    }
    case 'cv_joint':
      return [p.jointDiameter, p.shaftLength > 0 ? p.shaftLength : p.jointLength, p.jointDiameter]
    case 'seat':
      return [p.depth + Math.sin(p.reclineDeg * DEG) * p.backHeight, p.width, p.backHeight]
    case 'pedals':
      return [p.baseDepth + (p.masterCyl ? 135 : 0), p.width, p.pedalHeight + 20]
    case 'brake': {
      const span = p.discDiameter + p.caliperSize * 0.42
      return [span, Math.max(p.discThickness + 34, p.caliperSize * 0.72), span]
    }
    case 'battery':
      return [p.length, p.width, p.height + p.terminalHeight]
    case 'light': {
      const bodyW = p.style === 0 ? p.height : p.width
      return [p.depth, bodyW, p.height + p.mountHeight]
    }
    case 'bracket': {
      const spanY = p.gap > 0 ? p.gap + 2 * p.thickness : p.thickness
      return [p.width, spanY, p.height]
    }
    case 'a_arm': {
      const maxReach =
        p.mode === 0
          ? p.reach
          : p.mode === 1
            ? p.upperReach
            : Math.max(p.reach, p.upperReach) + (p.withHub >= 1 ? p.hubLength + 12 : 18)
      const rad = Math.abs(p.armAngle ?? 0) * DEG
      const h = (p.mode === 2 ? p.armSpacing : 0) + maxReach * Math.sin(rad) + p.tubeDiameter * 2.5
      const mountPad =
        p.frameMounts >= 1 ? Math.max(p.mountDepth, p.upperMountDepth ?? 0) + Math.abs(p.upperMountOffsetY ?? 0) : 0
      return [Math.max(p.pivotWidth, p.tubeDiameter * 2), maxReach * Math.cos(rad) + p.tubeDiameter + mountPad, h]
    }
    case 'skid_plate': {
      const ribPad = p.ribStyle > 0 ? p.ribHeight * 2 : 0
      return [p.w, p.d, p.thickness + ribPad]
    }
    case 'rear_axle': {
      const maxD = Math.max(
        p.sprocketDiameter,
        p.discDiameter + p.caliperSize * 0.42,
        p.shaftDiameter + (p.bearingSpan > 0 ? 36 : 0),
      )
      return [maxD, p.length, maxD]
    }
    case 'rear_swingarm': {
      const l = rearSwingarmLayout(p)
      const maxW = Math.max(2 * l.halfBushing + l.m.innerSpan + l.m.earThick * 2 + 24, l.frontCrossHalfY * 2, p.pivotSpan + p.tubeSize, p.rearWidth + p.tubeSize + 40)
      const trussDrop = p.trussStyle >= 1 ? p.tubeSize * 2.1 : 0
      const bearExtent = l.bearingDrop + l.bearR + 12
      const spanZ = Math.abs(p.dropZ) + Math.max(l.m.flangeR, l.m.earHalfH) * 2 + Math.max(trussDrop, bearExtent) + 30
      return [p.length + (p.frameMounts >= 2 ? l.m.earDepth + l.m.plateThick : l.m.earDepth) + p.tubeSize + 24, maxW, spanZ]
    }
    case 'pivot_bushing': {
      const m = pivotBushingMetrics(
        p.bushingDiameter,
        p.bushingLength,
        p.mountDepth,
        p.earThickness,
        p.boltDiameter,
        p.sleeveWall ?? 0,
      )
      const cylR = Math.max(m.housingR, m.flangeR)
      const frontX = p.mountStyle >= 2 ? m.earDepth + m.plateThick : p.mountStyle >= 1 ? m.earDepth : cylR
      const backX = Math.max(cylR, p.mountStyle >= 1 ? m.earHalfH : 0)
      let spanY = p.mountStyle >= 1 ? m.innerSpan + m.earThick * 2 + 24 : m.innerSpan
      const baseHalfZ = Math.max(cylR, p.mountStyle >= 1 ? m.earHalfH : 0)
      let minX = -frontX
      let maxX = backX
      let minZ = -baseHalfZ
      let maxZ = baseHalfZ
      const mateStyle = p.mateStyle ?? 0
      if (mateStyle >= 1) {
        const mm = pivotBushingMateMetrics(m, mateStyle, {
          height: p.mateHeight ?? 64,
          width: p.mateWidth ?? 50,
          thickness: p.mateThickness ?? 8,
          offset: p.mateOffset ?? 0,
        })
        spanY = Math.max(spanY, mm.widthY)
        const rad = (p.mateAngle ?? 0) * DEG
        const ca = Math.cos(rad)
        const sa = Math.sin(rad)
        for (const u of [mm.startX, mm.endX]) {
          for (const zl of [-mm.halfH, mm.halfH]) {
            const x = u * ca - zl * sa
            const z = u * sa + zl * ca
            if (x < minX) minX = x
            if (x > maxX) maxX = x
            if (z < minZ) minZ = z
            if (z > maxZ) maxZ = z
          }
        }
      }
      return [maxX - minX, spanY, maxZ - minZ]
    }
    case 'kart_pedal': {
      const topZ = p.height + p.padHeight * 0.5
      const rad = p.angleDeg * DEG
      const spanX = Math.abs(Math.sin(rad)) * topZ + p.armWidth + p.thickness + 12
      const spanY = Math.max(p.boltLength + 12, p.offsetY + p.padWidth + p.thickness + 10)
      const spanZ = Math.abs(Math.cos(rad)) * topZ + Math.max(p.armWidth * 0.6, p.boltDiameter) + 12
      return [spanX, spanY, spanZ]
    }
  }
}

export function armMountDepth(p: Record<string, number>, upper: boolean) {
  const sleeveR = p.tubeDiameter * 0.64 * (upper ? 0.92 : 1)
  const raw = upper && (p.upperMountDepth ?? 0) > 0 ? p.upperMountDepth : p.mountDepth
  return Math.max(Math.max(14, sleeveR * 1.12) + 4, raw)
}

export function assemblySnapPoints(type: AssemblyType, p: Record<string, number>): { offset: T.Vector3; label: string }[] {
  switch (type) {
    case 'chain':
      return centers.map((label,i)=>({label,offset:new T.Vector3((i-0.5)*p.centerDistance,0,0)}))
    case 'sprocket':
      return []
    case 'wheel':
      return [
        { offset: new T.Vector3(0, p.offset, 0), label: 'Ступица' },
        { offset: new T.Vector3(0, 0, -p.diameter / 2), label: 'Контакт' },
      ]
    case 'shock':
      return [
        { offset: new T.Vector3(0, 0, p.length / 2), label: 'Верх. ухо' },
        { offset: new T.Vector3(0, 0, -p.length / 2), label: 'Нижн. ухо' },
      ]
    case 'engine':
      return [
        { offset: new T.Vector3(0, 0, -p.height / 2), label: 'Опора' },
        { offset: new T.Vector3(0, p.width * 0.33 + p.shaftLength, -p.height * 0.22), label: 'Вал' },
      ]
    case 'gearbox': {
      const cx = p.centerDistance > 0 ? p.centerDistance / 2 : 0
      return [
        { offset: new T.Vector3(-cx, -p.width * 0.45, 0), label: 'Входной вал' },
        { offset: new T.Vector3(cx, p.width * 0.425 + p.shaftLength, 0), label: 'Выходной вал' },
        { offset: new T.Vector3(cx, p.width * 0.425 + p.shaftLength / 2, 0), label: 'Посадка звезды' },
      ]
    }
    case 'fuel_tank':
      return [
        { offset: new T.Vector3(0, 0, p.height / 2 + p.capHeight), label: 'Горловина' },
        { offset: new T.Vector3(0, 0, -p.height / 2), label: 'Низ' },
      ]
    case 'steering': {
      const rad = p.columnAngle * DEG
      return [
        { offset: new T.Vector3(0, p.rackWidth / 2, 0), label: 'Левая тяга' },
        { offset: new T.Vector3(0, -p.rackWidth / 2, 0), label: 'Правая тяга' },
        {
          offset: new T.Vector3(Math.cos(rad) * p.shaftLength, 0, Math.sin(rad) * p.shaftLength),
          label: 'Руль',
        },
      ]
    }
    case 'cv_joint': {
      const half = (p.shaftLength > 0 ? p.shaftLength : p.jointLength) / 2
      return [
        { offset: new T.Vector3(0, -half, 0), label: 'Конец 1' },
        { offset: new T.Vector3(0, half, 0), label: 'Конец 2' },
      ]
    }
    case 'seat':
      return [{ offset: new T.Vector3(0, 0, -p.backHeight * 0.28 - 18), label: 'Салазки' }]
    case 'pedals': {
      const pts: { offset: T.Vector3; label: string }[] = [
        { offset: new T.Vector3(0, 0, 0), label: 'База пола' },
      ]
      if (p.masterCyl) {
        const count = Math.max(2, Math.min(3, Math.round(p.pedalsCount)))
        const brakeY = count === 2 ? -p.width * 0.22 : 0
        pts.push({
          offset: new T.Vector3(-p.baseDepth / 2 - 113, brakeY, 52),
          label: 'Выход ГТЦ',
        })
      }
      return pts
    }
    case 'brake': {
      const rad = p.caliperAngle * DEG
      const calR = p.discDiameter * 0.45 + p.caliperSize * 0.25
      return [
        { offset: new T.Vector3(0, 0, 0), label: 'Ось диска' },
        {
          offset: new T.Vector3(Math.cos(rad) * calR, 0, Math.sin(rad) * calR),
          label: 'Штуцер суппорта',
        },
      ]
    }
    case 'battery':
      return [
        { offset: new T.Vector3(-p.length * 0.34, p.width * 0.28, p.height + p.terminalHeight), label: 'Клемма +' },
        { offset: new T.Vector3(p.length * 0.34, p.width * 0.28, p.height + p.terminalHeight), label: 'Клемма −' },
        { offset: new T.Vector3(0, 0, 0), label: 'Низ АКБ' },
      ]
    case 'light':
      return [
        { offset: new T.Vector3(-p.depth * 0.55, 0, p.mountHeight + p.height * 0.5), label: 'Провод питания' },
        { offset: new T.Vector3(0, 0, 0), label: 'Опора' },
      ]
    case 'bracket':
      return [
        { offset: new T.Vector3(0, 0, Math.max(p.height * 0.45, p.height - p.width * 0.39) + (p.gap > 0.5 ? p.thickness * 0.4 : 0)), label: 'Ось болта' },
        { offset: new T.Vector3(0, 0, 0), label: 'База сварки' },
      ]
    case 'a_arm': {
      const sign = p.side === 1 ? -1 : 1
      const upperOff = p.mode === 2 ? p.upperMountOffsetY ?? 0 : 0
      const base = (upper: boolean) =>
        sign * ((upper ? upperOff : 0) - (armMountDepth(p, upper) + (p.frameMounts >= 2 ? 6 : 0)))
      const pose = wishboneStaticPose(p)
      const withPose = (pts: { offset: T.Vector3; label: string }[]) => {
        if (!pose) return pts
        for (const pt of pts) {
          const g = snapGroup(pt.label)
          const m = g && pose[g]
          if (m) pt.offset.applyMatrix4(m)
        }
        return pts
      }
      if (p.mode === 0) {
        const pts: { offset: T.Vector3; label: string }[] = [
          { offset: new T.Vector3(0, 0, 0), label: 'Ось к раме' },
          { offset: new T.Vector3(0, sign * p.reach, 0), label: 'Внешняя ось' },
        ]
        if (p.frameMounts >= 1) {
          pts.push({ offset: new T.Vector3(0, base(false), 0), label: 'База к раме низ' })
        }
        if (p.shockOffset > 0) {
          pts.push({ offset: lowerEye(p), label: 'Ухо аморта' })
        }
        return withPose(pts)
      }
      if (p.mode === 1) {
        const pts: { offset: T.Vector3; label: string }[] = [
          { offset: new T.Vector3(0, 0, 0), label: 'Ось к раме' },
          { offset: new T.Vector3(0, sign * p.upperReach, 0), label: 'Внешняя ось' },
        ]
        if (p.frameMounts >= 1) {
          pts.push({ offset: new T.Vector3(0, base(true), 0), label: 'База к раме верх' })
        }
        return withPose(pts)
      }
      const pts: { offset: T.Vector3; label: string }[] = [
        { offset: new T.Vector3(0, 0, 0), label: 'Крепление низ' },
        { offset: new T.Vector3(0, sign * upperOff, p.armSpacing), label: 'Крепление верх' },
      ]
      if (p.frameMounts >= 1) {
        pts.push(
          { offset: new T.Vector3(0, base(false), 0), label: 'База к раме низ' },
          { offset: new T.Vector3(0, base(true), p.armSpacing), label: 'База к раме верх' },
        )
      }
      if (p.shockOffset > 0) {
        pts.push({ offset: lowerEye(p), label: 'Ухо аморта' })
      }
      const outerR = (p.tubeDiameter / 2) * 1.18
      const { kH, kDY } = wishboneKnuckleDims(p)
      const spineLowY = p.reach + outerR + 4
      const spineUpY = p.reach + kDY + outerR + 4
      const hubOriginY = spineLowY * 0.55 + spineUpY * 0.45
      pts.push({ offset: new T.Vector3(0, sign * hubOriginY, kH * 0.45), label: 'Ось кулака' })
      if (p.withHub >= 1) {
        pts.push({ offset: steeringTip(p), label: 'Сошка' })
        const spindleLen = p.hubLength
        pts.push({
          offset: new T.Vector3(0, sign * (hubOriginY + spindleLen), kH * 0.45),
          label: 'Ступица 4×110',
        })
      }
      return withPose(pts)
    }
    case 'skid_plate':
      return [
        { offset: new T.Vector3(0, 0, p.thickness / 2), label: 'Верх' },
        { offset: new T.Vector3(0, 0, -p.thickness / 2), label: 'Низ' },
      ]
    case 'rear_axle': {
      const calRad = p.caliperAngle * DEG
      const calR = p.discDiameter * 0.45 + p.caliperSize * 0.25
      const pts: { offset: T.Vector3; label: string }[] = [
        { offset: new T.Vector3(0, -p.length / 2, 0), label: 'Левый торец' },
        { offset: new T.Vector3(0, p.length / 2, 0), label: 'Правый торец' },
        { offset: new T.Vector3(0, p.sprocketPos, 0), label: 'Звезда (центр)' },
        { offset: new T.Vector3(0, p.sprocketPos, p.sprocketDiameter / 2), label: 'Звезда (верх)' },
        { offset: new T.Vector3(0, p.brakePos, 0), label: 'Тормозной диск' },
        {
          offset: new T.Vector3(Math.cos(calRad) * calR, p.brakePos, Math.sin(calRad) * calR),
          label: 'Штуцер суппорта',
        },
      ]
      if (p.bearingSpan > 0) {
        pts.push(
          { offset: new T.Vector3(0, -p.bearingSpan / 2, 0), label: 'Подшипник левый' },
          { offset: new T.Vector3(0, p.bearingSpan / 2, 0), label: 'Подшипник правый' },
        )
      }
      return pts
    }
    case 'rear_swingarm': {
      const l = rearSwingarmLayout(p)
      const deckX = l.hasReinfCross ? (l.frontCrossX + l.reinfCrossX) * 0.5 : l.a0x + (l.axleX - l.a0x) * 0.4
      const deckPt = l.beamAtX(deckX)
      const pts: { offset: T.Vector3; label: string }[] = [
        { offset: new T.Vector3(0, 0, 0), label: 'Ось шарнира (к раме)' },
        { offset: new T.Vector3(0, -l.halfBushing, 0), label: 'Втулка рамы лев.' },
        { offset: new T.Vector3(0, l.halfBushing, 0), label: 'Втулка рамы прав.' },
        ...(p.frameMounts >= 1 ? [{ offset: new T.Vector3(-l.m.earDepth - (p.frameMounts >= 2 ? l.m.plateThick : 0), 0, 0), label: 'База к раме' }] : []),
        { offset: new T.Vector3(deckX + l.upX * l.tubeR, 0, deckPt.z + l.upZ * l.tubeR), label: 'Площадка (верх)' },
        { offset: new T.Vector3(l.axlePosX, 0, l.axleZ), label: 'Ось заднего вала' },
        { offset: new T.Vector3(l.axlePosX, -l.axPt.y, l.axleZ), label: 'Левая опора оси' },
        { offset: new T.Vector3(l.axlePosX, l.axPt.y, l.axleZ), label: 'Правая опора оси' },
      ]
      if (l.rearClose >= 1) {
        pts.push({ offset: new T.Vector3(p.length, 0, p.dropZ), label: 'Задняя балка' })
      }
      if (p.shockOffset > 0) {
        const sPt = l.beamAtX(p.shockOffset)
        const earOff = p.tubeSize * (0.5 + 1.25 * 0.45)
        pts.push(
          { offset: new T.Vector3(p.shockOffset + l.upX * earOff, -sPt.y, sPt.z + l.upZ * earOff), label: 'Ухо аморта лев.' },
          { offset: new T.Vector3(p.shockOffset + l.upX * earOff, sPt.y, sPt.z + l.upZ * earOff), label: 'Ухо аморта прав.' },
        )
      }
      if (l.hasExtraCross) {
        pts.push({
          offset: new T.Vector3(l.extraCrossX + l.upX * l.tubeR, 0, l.extraCrossPt.z + l.upZ * l.tubeR),
          label: 'Доп. поперечина',
        })
      }
      return pts
    }
    case 'pivot_bushing': {
      const m = pivotBushingMetrics(
        p.bushingDiameter,
        p.bushingLength,
        p.mountDepth,
        p.earThickness,
        p.boltDiameter,
        p.sleeveWall ?? 0,
      )
      const pts: { offset: T.Vector3; label: string }[] = [
        { offset: new T.Vector3(0, 0, 0), label: 'Ось шарнира' },
      ]
      const mateStyle = p.mateStyle ?? 0
      if (mateStyle >= 1) {
        const mm = pivotBushingMateMetrics(m, mateStyle, {
          height: p.mateHeight ?? 64,
          width: p.mateWidth ?? 50,
          thickness: p.mateThickness ?? 8,
          offset: p.mateOffset ?? 0,
        })
        const rad = (p.mateAngle ?? 0) * DEG
        pts.push({
          offset: new T.Vector3(mm.endX * Math.cos(rad), 0, mm.endX * Math.sin(rad)),
          label: 'Ответное крепление',
        })
      } else {
        pts.push({ offset: new T.Vector3(m.housingR, 0, 0), label: 'Сварка рычага' })
      }
      if (p.mountStyle >= 1) {
        const baseX = p.mountStyle >= 2 ? m.earDepth + m.plateThick : m.earDepth
        pts.push({ offset: new T.Vector3(-baseX, 0, 0), label: 'База к раме' })
      }
      return pts
    }
    case 'kart_pedal': {
      const side = p.mirror >= 1 ? -1 : 1
      const rad = p.angleDeg * DEG
      const tiltPt = (lx: number, ly: number, lz: number) =>
        new T.Vector3(lx * Math.cos(rad) - lz * Math.sin(rad), ly, lx * Math.sin(rad) + lz * Math.cos(rad))
      const cableZ = Math.max(24, (p.height - p.padHeight * 0.35) * 0.55)
      const padCenterY = side * (p.offsetY + p.padWidth * 0.5)
      const padX = p.armWidth * 0.42
      return [
        { offset: new T.Vector3(0, 0, 0), label: 'Ось шарнира' },
        { offset: new T.Vector3(0, side * Math.max(12, p.boltLength - p.thickness - 8), 0), label: 'Болт к раме' },
        { offset: tiltPt(0, 0, cableZ), label: 'Зацеп троса' },
        { offset: tiltPt(padX + p.thickness * 0.5, padCenterY, p.height), label: 'Центр накладки' },
      ]
    }
  }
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
  const cr = Math.min(r, hw - 0.5, hd - 0.5)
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

function ringGeometryY(outerD: number, innerD: number, width: number, seg: number): T.BufferGeometry {
  const shape = new T.Shape()
  shape.absarc(0, 0, outerD / 2, 0, Math.PI * 2, false)
  if (innerD > 0) {
    const hole = new T.Path()
    hole.absarc(0, 0, innerD / 2, 0, Math.PI * 2, true)
    shape.holes.push(hole)
  }
  const geo = new T.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false, curveSegments: seg })
  geo.translate(0, 0, -width / 2)
  geo.rotateX(Math.PI / 2)
  return geo
}

function cylZ(rTop: number, rBot: number, h: number, seg: number): T.BufferGeometry {
  const g = new T.CylinderGeometry(rTop, rBot, h, seg)
  g.rotateX(Math.PI / 2)
  return g
}

function cylX(r: number, len: number, seg: number): T.BufferGeometry {
  const g = new T.CylinderGeometry(r, r, len, seg)
  g.rotateZ(Math.PI / 2)
  return g
}

function tubeBetween(a: Coord, b: Coord, r: number, seg: number): { geometry: T.BufferGeometry; position: Coord } {
  const va = new T.Vector3(...a)
  const vb = new T.Vector3(...b)
  const dir = vb.clone().sub(va)
  const len = Math.max(1e-3, dir.length())
  const g = new T.CylinderGeometry(r, r, len, seg)
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize()))
  const mid = va.add(vb).multiplyScalar(0.5)
  return { geometry: g, position: [mid.x, mid.y, mid.z] }
}

function makeRoundedEarGeo(depth: number, halfH: number, holeR: number, thick: number, seg: number): T.BufferGeometry {
  const s = new T.Shape()
  s.moveTo(-depth, -halfH)
  s.lineTo(0, -halfH)
  s.absarc(0, 0, halfH, -Math.PI / 2, Math.PI / 2, false)
  s.lineTo(-depth, halfH)
  s.closePath()
  if (holeR > 0.5 && holeR < halfH - 1.5) {
    const hole = new T.Path()
    hole.absarc(0, 0, holeR, 0, Math.PI * 2, true)
    s.holes.push(hole)
  }
  const geo = new T.ExtrudeGeometry(s, {
    depth: thick,
    bevelEnabled: false,
    curveSegments: Math.max(8, Math.round(seg * 0.6)),
  })
  geo.translate(0, 0, -thick / 2)
  return geo
}

export function rearSwingarmBushingSpacing(p: Record<string, number>) {
  // The sleeve, ears and fasteners share the same centre spacing on both sides.
  const hardwareExtra = p.frameMounts >= 1 ? 52 : 10
  const minSpan = Math.max(p.bushingLength / 0.45, p.bushingLength + hardwareExtra)
  const maxInset = Math.max(0, (p.pivotSpan - minSpan) / 2)
  return { hardwareExtra, minSpan, maxInset }
}

export function rearSwingarmLayout(p: Record<string, number>) {
  const m = pivotBushingMetrics(p.bushingDiameter, p.bushingLength, p.mountDepth)
  const halfPivot = p.pivotSpan / 2
  const halfBushing = halfPivot - (p.bushingInset ?? 0)
  const separateBushingBlocks = halfBushing !== halfPivot
  const halfRear = p.rearWidth / 2
  const tubeR = p.tubeSize / 2
  const a0x = m.bushR * 0.9
  const pivotClearX = Math.max(m.flangeR, m.earHalfH) + 6
  const frontCrossX = Math.min(p.length - 64, pivotClearX + tubeR)
  const axleX = Math.max(frontCrossX + p.tubeSize + 16, Math.min(p.length, p.axleOffset ?? p.length))
  const bearR = (p.bearingDiameter ?? 52) / 2
  const bearingDrop = Math.max(0, p.bearingDrop ?? 46)
  const rearClose = Math.round(p.rearClose ?? 1)
  const rawReinfX =
    p.shockOffset > 0
      ? p.shockOffset
      : frontCrossX + Math.max(p.tubeSize * 2, (axleX - frontCrossX) * 0.42)
  const reinfCrossX = Math.max(frontCrossX + p.tubeSize + 4, Math.min(p.length - p.tubeSize - 4, rawReinfX))
  const hasReinfCross =
    reinfCrossX > frontCrossX + p.tubeSize * 0.85 && reinfCrossX < p.length - p.tubeSize * 0.85
  const bendX = Math.max(
    axleX + bearR + 14,
    p.length - Math.min(110, Math.max(0, p.length - axleX) * 0.72),
  )
  const hasTaperBumper = rearClose === 2 && bendX < p.length - p.tubeSize * 0.6
  const rearTipHalf = halfRear * 0.72

  const runX = Math.max(1, p.length - a0x)
  const pitchRad = Math.atan2(p.dropZ, runX)
  const pitchDeg = (pitchRad * 180) / Math.PI
  const cosP = Math.cos(pitchRad)
  const sinP = Math.sin(pitchRad)
  const upX = -sinP
  const upZ = cosP

  const beamAtX = (x: number) => {
    const t = Math.max(0, Math.min(1, (x - a0x) / runX))
    return {
      t,
      y: separateBushingBlocks && x < frontCrossX ? halfBushing : halfPivot * (1 - t) + halfRear * t,
      z: p.dropZ * t,
    }
  }

  const frontCross = beamAtX(frontCrossX)
  const frontCrossHalfY = separateBushingBlocks ? Math.max(frontCross.y + tubeR, halfBushing + tubeR) : frontCross.y
  const bushingBlockPath = (side: number): [Coord, Coord] | undefined => {
    if (!separateBushingBlocks) return
    const y = side * halfBushing
    return [
      [a0x, y, 0],
      [frontCrossX - tubeR * cosP, y, frontCross.z - tubeR * sinP],
    ]
  }

  const sideArmPath = (side: number): Coord[] => {
    const path: Coord[] = separateBushingBlocks
      ? [[frontCrossX, side * frontCross.y, frontCross.z]]
      : [[a0x, side * halfPivot, 0]]
    if (hasTaperBumper) {
      const bend = beamAtX(bendX)
      path.push([bendX, side * bend.y, bend.z])
    }
    path.push([p.length, side * (hasTaperBumper ? rearTipHalf : halfRear), p.dropZ])
    return path
  }

  const rawExtraX = p.extraCrossOffset ?? 0
  const extraCrossX = Math.max(frontCrossX + p.tubeSize + 4, Math.min(p.length - p.tubeSize - 4, rawExtraX))
  const hasExtraCross =
    rawExtraX > 0 && extraCrossX > frontCrossX + p.tubeSize * 0.85 && extraCrossX < p.length - p.tubeSize * 0.85
  const extraCrossPt = (() => {
    if (hasTaperBumper && extraCrossX > bendX) {
      const tt = Math.max(0, Math.min(1, (extraCrossX - bendX) / Math.max(1, p.length - bendX)))
      const bPt = beamAtX(bendX)
      return { y: bPt.y * (1 - tt) + rearTipHalf * tt, z: bPt.z * (1 - tt) + p.dropZ * tt }
    }
    return beamAtX(extraCrossX)
  })()

  const axPt = beamAtX(axleX)
  const axlePosX = axleX + sinP * bearingDrop
  const axleZ = axPt.z - cosP * bearingDrop
  return {
    m,
    halfBushing,
    tubeR,
    a0x,
    frontCrossX,
    frontCrossHalfY,
    axleX,
    axlePosX,
    bearR,
    bearingDrop,
    rearClose,
    reinfCrossX,
    hasReinfCross,
    extraCrossX,
    hasExtraCross,
    extraCrossPt,
    sideArmPath,
    bushingBlockPath,
    pitchRad,
    pitchDeg,
    cosP,
    sinP,
    upX,
    upZ,
    beamAtX,
    axPt,
    axleZ,
  }
}

export function pivotBushingMetrics(
  bushingDiameter: number,
  bushingLength: number,
  mountDepth: number,
  earThickness = 5.5,
  boltDiameter?: number,
  sleeveWall = 0,
) {
  const bushR = bushingDiameter / 2
  const wall = Math.max(0, sleeveWall)
  const housingR = bushR + wall
  const flangeR =
    wall > 0
      ? Math.max(bushR * 0.92, Math.min(bushR + Math.min(3.5, Math.max(2, bushR * 0.14)), housingR - 0.8))
      : bushR + Math.min(5, Math.max(2.5, bushR * 0.22))
  const flangeThick = Math.min(5.5, Math.max(3, bushingLength * 0.09))
  const outerSleeveLen = Math.max(8, bushingLength - flangeThick * 2)
  const boltR = boltDiameter ? boltDiameter / 2 : Math.max(4, Math.max(7, bushR * 0.36) * 0.68)
  const sleeveR = Math.min(bushR * 0.78, Math.max(boltR + 2.5, bushR * 0.36))
  const innerSpan = bushingLength + 10
  const earThick = earThickness
  const earHalfH = bushR * 1.05
  const earDepth = Math.max(housingR + 4, flangeR + 4, earHalfH + 4, mountDepth)
  const plateThick = Math.max(6, earThick + 1.5)
  const earOffY = innerSpan / 2 + earThick / 2
  return {
    bushR,
    sleeveWall: wall,
    housingR,
    flangeR,
    flangeThick,
    outerSleeveLen,
    boltR,
    sleeveR,
    innerSpan,
    earThick,
    earHalfH,
    earDepth,
    plateThick,
    earOffY,
  }
}

export function pivotBushingMateMetrics(
  m: ReturnType<typeof pivotBushingMetrics>,
  mateStyle: number,
  opts: { height: number; width: number; thickness: number; offset: number },
) {
  const height = Math.max(20, opts.height)
  const widthY = Math.max(10, opts.width)
  const thick = Math.max(2, opts.thickness)
  const offset = Math.max(0, opts.offset)
  if (mateStyle === 1) {
    const hasRibs = offset > 0.5
    const embed = Math.min(2.2, m.sleeveWall > 0 ? m.sleeveWall * 0.5 : 1.8, thick * 0.35)
    const padInnerX = hasRibs ? m.housingR + offset : m.housingR - embed
    const endX = padInnerX + thick
    const padMidX = padInnerX + thick * 0.5
    const ribSpanY = Math.min(widthY, Math.max(8, m.outerSleeveLen - 1))
    const ribThick = Math.min(m.earThick, ribSpanY * 0.35)
    const ribOffY = ribSpanY * 0.5 - ribThick * 0.5
    const ribStartX = m.housingR * 0.55
    const ribEndX = padInnerX + Math.min(1, thick * 0.25)
    const ribLenX = hasRibs ? Math.max(2, ribEndX - ribStartX) : 0
    const ribMidX = hasRibs ? (ribStartX + ribEndX) * 0.5 : 0
    const ribHeightZ = Math.min(height, m.housingR * 1.5)
    const startX = hasRibs ? ribStartX : padInnerX
    const halfH = height * 0.5
    return {
      widthY,
      thick,
      height,
      startX,
      endX,
      lenX: endX - startX,
      midX: (startX + endX) * 0.5,
      halfH,
      hasRibs,
      padInnerX,
      padMidX,
      ribThick,
      ribOffY,
      ribLenX,
      ribMidX,
      ribHeightZ,
    }
  }
  const startX = m.housingR * 0.55
  const endX = m.housingR + height + offset
  const lenX = endX - startX
  const midX = (startX + endX) * 0.5
  const halfH = thick * 0.5
  return {
    widthY,
    thick,
    height,
    startX,
    endX,
    lenX,
    midX,
    halfH,
    hasRibs: false,
    padInnerX: startX,
    padMidX: midX,
    ribThick: 0,
    ribOffY: 0,
    ribLenX: 0,
    ribMidX: 0,
    ribHeightZ: 0,
  }
}

type PivotBushingOpts = {
  center: Coord
  bushingDiameter: number
  bushingLength: number
  mountStyle: number
  mountDepth: number
  earThickness?: number
  boltDiameter?: number
  sleeveWall?: number
  mateStyle?: number
  mateHeight?: number
  mateWidth?: number
  mateThickness?: number
  mateOffset?: number
  mateAngle?: number
  useAccent?: boolean
  seg: number
}

function appendPivotBushingParts(parts: PartMeshSpec[], opts: PivotBushingOpts) {
  const [cx, cy, cz] = opts.center
  const m = pivotBushingMetrics(
    opts.bushingDiameter,
    opts.bushingLength,
    opts.mountDepth,
    opts.earThickness ?? 5.5,
    opts.boltDiameter,
    opts.sleeveWall ?? 0,
  )
  // Outer steel housing cylinder around the silentblock
  if (m.sleeveWall > 0) {
    parts.push({
      geometry: ringGeometryY(m.housingR * 2, m.bushR * 2, m.outerSleeveLen, opts.seg),
      color: '#9aa6ba',
      position: [cx, cy, cz],
      showEdges: true,
      edgeAngle: 35,
    })
    // Rubber silentblock core + end flanges
    parts.push({
      geometry: new T.CylinderGeometry(m.bushR, m.bushR, opts.bushingLength, opts.seg),
      color: '#1c1f26',
      position: [cx, cy, cz],
    })
  } else {
    parts.push({
      geometry: new T.CylinderGeometry(m.bushR, m.bushR, m.outerSleeveLen, opts.seg),
      color: opts.useAccent && opts.mountStyle === 0 ? 'accent' : '#454e5e',
      position: [cx, cy, cz],
      showEdges: true,
      edgeAngle: 35,
    })
    // Rubber silentblock core + end flanges
    parts.push({
      geometry: new T.CylinderGeometry(m.bushR * 0.86, m.bushR * 0.86, opts.bushingLength, opts.seg),
      color: '#1c1f26',
      position: [cx, cy, cz],
    })
  }
  for (const side of [-1, 1]) {
    parts.push({
      geometry: new T.CylinderGeometry(m.flangeR, m.flangeR, m.flangeThick, opts.seg),
      color: '#1c1f26',
      position: [cx, cy + side * (opts.bushingLength / 2 - m.flangeThick / 2), cz],
    })
  }
  // Inner steel crush sleeve protruding past rubber flanges
  parts.push({
    geometry: new T.CylinderGeometry(m.sleeveR, m.sleeveR, m.innerSpan, opts.seg),
    color: '#b7c0cf',
    position: [cx, cy, cz],
  })
  if (opts.mountStyle >= 1) {
    const earGeo = makeRoundedEarGeo(m.earDepth, m.earHalfH, m.boltR, m.earThick, opts.seg)
    earGeo.rotateX(Math.PI / 2)
    for (const side of [-1, 1]) {
      parts.push({
        geometry: earGeo.clone(),
        color: opts.useAccent ? 'accent' : '#c7d0de',
        position: [cx, cy + side * m.earOffY, cz],
        showEdges: true,
        edgeAngle: 35,
      })
    }
    earGeo.dispose()
    if (opts.mountStyle >= 2) {
      parts.push({
        geometry: new T.BoxGeometry(m.plateThick, m.innerSpan + m.earThick * 2, m.earHalfH * 2),
        color: '#9aa4b5',
        position: [cx - (m.earDepth + m.plateThick / 2), cy, cz],
        showEdges: true,
        edgeAngle: 35,
      })
    }
    const boltLen = m.innerSpan + m.earThick * 2 + 20
    parts.push({
      geometry: new T.CylinderGeometry(m.boltR, m.boltR, boltLen, 14),
      color: '#dde3ed',
      position: [cx, cy, cz],
    })
    for (const side of [-1, 1]) {
      parts.push({
        geometry: new T.CylinderGeometry(m.boltR * 1.85, m.boltR * 1.85, 2.5, 16),
        color: '#b7c0cf',
        position: [cx, cy + side * (m.earOffY + m.earThick / 2 + 1.5), cz],
      })
    }
    parts.push({
      geometry: new T.CylinderGeometry(m.boltR * 1.9, m.boltR * 1.9, 8.5, 6),
      color: '#dde3ed',
      position: [cx, cy - (m.earOffY + m.earThick / 2 + 7), cz],
    })
    parts.push({
      geometry: new T.CylinderGeometry(m.boltR * 1.9, m.boltR * 1.9, 9.5, 6),
      color: '#dde3ed',
      position: [cx, cy + (m.earOffY + m.earThick / 2 + 7.5), cz],
    })
    parts.push({
      geometry: new T.CylinderGeometry(m.boltR * 1.5, m.boltR * 1.5, 3, 12),
      color: '#4a78c2',
      position: [cx, cy + (m.earOffY + m.earThick / 2 + 13), cz],
    })
  }
  const mateStyle = opts.mateStyle ?? 0
  if (mateStyle >= 1) {
    const mm = pivotBushingMateMetrics(m, mateStyle, {
      height: opts.mateHeight ?? 64,
      width: opts.mateWidth ?? 50,
      thickness: opts.mateThickness ?? 8,
      offset: opts.mateOffset ?? 0,
    })
    const mateAngle = opts.mateAngle ?? 0
    const rad = mateAngle * DEG
    const ca = Math.cos(rad)
    const sa = Math.sin(rad)
    if (mateStyle === 1) {
      if (mm.hasRibs) {
        for (const side of [-1, 1]) {
          parts.push({
            geometry: new T.BoxGeometry(mm.ribLenX, mm.ribThick, mm.ribHeightZ),
            color: '#9aa6ba',
            position: [cx + mm.ribMidX * ca, cy + side * mm.ribOffY, cz + mm.ribMidX * sa],
            rotation: [0, -mateAngle, 0],
            showEdges: true,
            edgeAngle: 35,
          })
        }
      }
      parts.push({
        geometry: new T.BoxGeometry(mm.thick, mm.widthY, mm.height),
        color: opts.useAccent ? 'accent' : '#c7d0de',
        position: [cx + mm.padMidX * ca, cy, cz + mm.padMidX * sa],
        rotation: [0, -mateAngle, 0],
        showEdges: true,
        edgeAngle: 35,
      })
    } else {
      parts.push({
        geometry: new T.BoxGeometry(mm.lenX, mm.widthY, mm.thick),
        color: opts.useAccent ? 'accent' : '#c7d0de',
        position: [cx + mm.midX * ca, cy, cz + mm.midX * sa],
        rotation: [0, -mateAngle, 0],
        showEdges: true,
        edgeAngle: 35,
      })
    }
  }
}

export function buildAssemblyParts(
  type: AssemblyType,
  p: Record<string, number>,
  fine = false,
): PartMeshSpec[] {
  if (type === 'chain') return chainMesh(p, fine)
  if (type === 'sprocket') return sprocketMesh(p)
  if (type === 'skid_plate') {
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
  const seg = fine ? 40 : 26

  if (type === 'pivot_bushing') {
    const parts: PartMeshSpec[] = []
    appendPivotBushingParts(parts, {
      center: [0, 0, 0],
      bushingDiameter: p.bushingDiameter,
      bushingLength: p.bushingLength,
      mountStyle: p.mountStyle,
      mountDepth: p.mountDepth,
      earThickness: p.earThickness,
      boltDiameter: p.boltDiameter,
      sleeveWall: p.sleeveWall,
      mateStyle: p.mateStyle,
      mateHeight: p.mateHeight,
      mateWidth: p.mateWidth,
      mateThickness: p.mateThickness,
      mateOffset: p.mateOffset,
      mateAngle: p.mateAngle,
      useAccent: true,
      seg,
    })
    return parts
  }

  if (type === 'kart_pedal') {
    const parts: PartMeshSpec[] = []
    const side = p.mirror >= 1 ? -1 : 1
    const rad = p.angleDeg * DEG
    const cosA = Math.cos(rad)
    const sinA = Math.sin(rad)
    const tiltPt = (lx: number, ly: number, lz: number): Coord => [
      lx * cosA - lz * sinA,
      ly,
      lx * sinA + lz * cosA,
    ]
    const thick = p.thickness
    const armW = p.armWidth
    const boltR = p.boltDiameter / 2
    const bossR = Math.max(armW * 0.54, boltR + 4.5)
    const bendZ = Math.max(bossR + 28, p.height - p.padHeight * 0.32)
    const padX = armW * 0.42
    const padCenterY = side * (p.offsetY + p.padWidth * 0.5)

    // 1. Horizontal pivot bolt + hex head + washer + locknut along ±Y
    const boltOut = thick * 0.5 + 2
    const boltLen = p.boltLength
    const boltMidY = side * (boltLen * 0.5 - boltOut)
    parts.push({
      geometry: new T.CylinderGeometry(boltR, boltR, boltLen, seg),
      color: '#2c313d',
      position: [0, boltMidY, 0],
      showEdges: true,
      edgeAngle: 35,
    })
    parts.push({
      geometry: new T.CylinderGeometry(boltR * 1.65, boltR * 1.65, Math.max(5, boltR * 0.9), 6),
      color: '#232730',
      position: [0, -side * (boltOut + boltR * 0.45), 0],
      showEdges: true,
      edgeAngle: 35,
    })
    const nutY = side * (boltLen - boltOut - Math.max(5, boltR * 0.95) * 0.5)
    parts.push({
      geometry: new T.CylinderGeometry(boltR * 1.65, boltR * 1.65, Math.max(5, boltR * 0.95), 6),
      color: '#dde3ed',
      position: [0, nutY, 0],
      showEdges: true,
      edgeAngle: 35,
    })
    parts.push({
      geometry: new T.CylinderGeometry(boltR * 1.9, boltR * 1.9, 2, seg),
      color: '#c7d0de',
      position: [0, nutY - side * (Math.max(5, boltR * 0.95) * 0.5 + 1.1), 0],
    })

    // 2. Optional torsion return spring wrapped around pivot bolt
    if (p.withSpring >= 1) {
      const springR = boltR + 5.5
      const wireR = Math.max(1.1, Math.min(2.2, boltR * 0.25))
      const coils = 3.5
      const springStartY = side * (thick * 0.5 + 3)
      const springSpanY = Math.min(boltLen - boltOut - 14, Math.max(10, coils * wireR * 2.5))
      if (springSpanY > 6) {
        const sPts: T.Vector3[] = []
        const steps = 48
        for (let i = 0; i <= steps; i++) {
          const t = i / steps
          const a = t * coils * Math.PI * 2
          const y = springStartY + side * springSpanY * t
          sPts.push(new T.Vector3(Math.cos(a) * springR, y, Math.sin(a) * springR))
        }
        const coilCurve = new T.CatmullRomCurve3(sPts)
        parts.push({
          geometry: new T.TubeGeometry(coilCurve, 44, wireR, 8, false),
          color: '#d8dfe9',
        })
        // Two hooked spring legs
        const leg1 = new T.CatmullRomCurve3([
          sPts[0].clone(),
          new T.Vector3(...tiltPt(springR * 0.6, springStartY, 26)),
          new T.Vector3(...tiltPt(springR * 0.3, springStartY - side * 5, 30)),
        ])
        const leg2 = new T.CatmullRomCurve3([
          sPts.at(-1)!.clone(),
          new T.Vector3(springR + 18, springStartY + side * springSpanY, -10),
          new T.Vector3(springR + 22, springStartY + side * springSpanY, -18),
        ])
        parts.push(
          { geometry: new T.TubeGeometry(leg1, 14, wireR, 8, false), color: '#d8dfe9' },
          { geometry: new T.TubeGeometry(leg2, 14, wireR, 8, false), color: '#d8dfe9' },
        )
      }
    }

    // 3. Lower flat steel arm with rounded pivot boss and 4 punched adjustment holes
    const armShape = new T.Shape()
    const halfArm = armW / 2
    armShape.absarc(0, 0, bossR, Math.PI, Math.PI * 2, false)
    armShape.lineTo(halfArm, bendZ)
    armShape.lineTo(-halfArm, bendZ)
    armShape.closePath()
    const pivotHole = new T.Path()
    pivotHole.absarc(0, 0, boltR + 0.5, 0, Math.PI * 2, true)
    armShape.holes.push(pivotHole)
    const holeStart = bossR + 14
    const holeEnd = bendZ - 12
    const holeCount = holeEnd - holeStart >= 48 ? 4 : holeEnd - holeStart >= 28 ? 3 : 2
    const holeR = Math.max(2.2, Math.min(armW * 0.2, 3.6))
    for (let i = 0; i < holeCount; i++) {
      const hz = holeStart + ((holeEnd - holeStart) * i) / (holeCount - 1)
      const h = new T.Path()
      h.absarc(0, hz, holeR, 0, Math.PI * 2, true)
      armShape.holes.push(h)
    }
    const armGeo = new T.ExtrudeGeometry(armShape, { depth: thick, bevelEnabled: false, curveSegments: Math.max(16, seg) })
    armGeo.translate(0, 0, -thick / 2)
    armGeo.rotateX(Math.PI / 2)
    parts.push({
      geometry: armGeo,
      color: 'accent',
      rotation: [0, -p.angleDeg, 0],
      showEdges: true,
      edgeAngle: 35,
    })

    // 4. Curved stamped steel neck connecting top of arm to inner edge of perforated footpad
    const neckPts: T.Vector3[] = []
    const neckSegs = 12
    const neckZ0 = bendZ - 2
    const neckZ1 = p.height - p.padHeight * 0.12
    const neckY1 = side * (p.offsetY + 6)
    for (let i = 0; i <= neckSegs; i++) {
      const t = i / neckSegs
      const s = t * t * (3 - 2 * t)
      const lx = padX * s
      const ly = neckY1 * s
      const lz = neckZ0 + (neckZ1 - neckZ0) * t
      neckPts.push(new T.Vector3(...tiltPt(lx, ly, lz)))
    }
    for (let i = 0; i < neckSegs; i++) {
      const a = neckPts[i]
      const b = neckPts[i + 1]
      const dir = b.clone().sub(a)
      const len = Math.max(1, dir.length())
      const t = (i + 0.5) / neckSegs
      const wSeg = thick * (1 - t) + armW * 0.9 * t
      const hSeg = armW * (1 - t) + thick * t
      const mid = a.clone().add(b).multiplyScalar(0.5)
      const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), dir.normalize())
      const e = new T.Euler().setFromQuaternion(q, 'XYZ')
      parts.push({
        geometry: new T.BoxGeometry(hSeg, wSeg, len + 2.5),
        color: 'accent',
        position: [mid.x, mid.y, mid.z],
        rotation: [(e.x * 180) / Math.PI, (e.y * 180) / Math.PI, (e.z * 180) / Math.PI],
        showEdges: true,
        edgeAngle: 40,
      })
    }

    // 5. Perforated rounded-rectangle footpad (3x3 holes) facing driver (+X)
    const padCR = Math.min(9, p.padWidth * 0.18, p.padHeight * 0.14)
    const padShape = roundedRectShape(p.padWidth, p.padHeight, padCR)
    const padHoleR = Math.max(2.6, Math.min(6.2, Math.min(p.padWidth, p.padHeight) * 0.088))
    for (const gx of [-0.27, 0, 0.27]) {
      for (const gy of [-0.27, 0, 0.27]) {
        const ph = new T.Path()
        ph.absarc(gx * p.padWidth, gy * p.padHeight, padHoleR, 0, Math.PI * 2, true)
        padShape.holes.push(ph)
      }
    }
    const padGeo = new T.ExtrudeGeometry(padShape, { depth: thick, bevelEnabled: false, curveSegments: Math.max(14, seg) })
    padGeo.translate(0, 0, -thick / 2)
    // Rotate from XY (width=X, height=Y, thick=Z) to YZ (thick=X, width=Y, height=Z)
    padGeo.rotateX(Math.PI / 2)
    padGeo.rotateZ(Math.PI / 2)
    parts.push({
      geometry: padGeo,
      color: 'accent',
      position: tiltPt(padX, padCenterY, p.height),
      rotation: [0, -p.angleDeg, 0],
      showEdges: true,
      edgeAngle: 35,
    })

    return parts
  }

  if (type === 'rear_swingarm') {
    const parts: PartMeshSpec[] = []
    const l = rearSwingarmLayout(p)
    const {
      halfBushing,
      tubeR,
      frontCrossX,
      frontCrossHalfY,
      axleX,
      axlePosX,
      bearR,
      bearingDrop,
      rearClose,
      reinfCrossX,
      hasReinfCross,
      extraCrossX,
      hasExtraCross,
      extraCrossPt,
      sideArmPath,
      bushingBlockPath,
      pitchDeg,
      cosP,
      sinP,
      upX,
      upZ,
      beamAtX,
      axPt,
      axleZ,
    } = l

    const planeNormal = new T.Vector3(upX, 0, upZ).normalize()

    const miteredSquareTube = (pts: Coord[], w: number, h: number, fixedUp?: T.Vector3): T.BufferGeometry => {
      const vecs = pts.map((c) => new T.Vector3(...c))
      const segDirs: T.Vector3[] = []
      for (let i = 0; i < vecs.length - 1; i++) {
        segDirs.push(vecs[i + 1].clone().sub(vecs[i]).normalize())
      }
      const miterVec = (axis: T.Vector3, other?: T.Vector3) => {
        if (!other) return new T.Vector3()
        const dot = axis.dot(other)
        if (dot > 0.9999) return new T.Vector3()
        return other
          .clone()
          .addScaledVector(axis, -dot)
          .divideScalar(Math.max(1 + dot, 0.05))
      }

      const hw = w / 2
      const hh = h / 2
      const corners: [number, number][] = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]
      const pos: number[] = []
      const pushQuad = (a: T.Vector3, b: T.Vector3, c: T.Vector3, d: T.Vector3) => {
        pos.push(
          a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z,
          a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z,
        )
      }

      const ringAt = (
        origin: T.Vector3,
        axis: T.Vector3,
        u: T.Vector3,
        v: T.Vector3,
        m: T.Vector3,
      ) =>
        corners.map(([sx, sz]) => {
          const du = sx * hw
          const dv = sz * hh
          const along = -(u.dot(m) * du + v.dot(m) * dv)
          return origin
            .clone()
            .addScaledVector(u, du)
            .addScaledVector(v, dv)
            .addScaledVector(axis, along)
        })

      let prevAxis = segDirs[0]
      let curV = fixedUp
        ? fixedUp.clone().normalize()
        : Math.abs(prevAxis.z) < 0.95
          ? new T.Vector3(0, 0, 1)
          : new T.Vector3(0, 1, 0)
      let curU = curV.clone().cross(prevAxis).normalize()
      curV = prevAxis.clone().cross(curU).normalize()

      for (let i = 0; i < segDirs.length; i++) {
        const d = segDirs[i]
        if (fixedUp) {
          curV = fixedUp.clone().normalize()
          curU = curV.clone().cross(d).normalize()
          curV = d.clone().cross(curU).normalize()
        } else if (i > 0) {
          const q = new T.Quaternion().setFromUnitVectors(prevAxis, d)
          curU.applyQuaternion(q).normalize()
          curV.applyQuaternion(q).normalize()
        }
        prevAxis = d

        const mStart = miterVec(d, i > 0 ? segDirs[i - 1] : undefined)
        const mEnd = miterVec(d, i + 1 < segDirs.length ? segDirs[i + 1] : undefined)
        const r0 = ringAt(vecs[i], d, curU, curV, mStart)
        const r1 = ringAt(vecs[i + 1], d, curU, curV, mEnd)

        for (let f = 0; f < 4; f++) {
          const fn = (f + 1) % 4
          pushQuad(r0[f], r0[fn], r1[fn], r1[f])
        }
        if (i === 0) pushQuad(r0[3], r0[2], r0[1], r0[0])
        if (i === segDirs.length - 1) pushQuad(r1[0], r1[1], r1[2], r1[3])
      }

      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
      geo.computeVertexNormals()
      return geo
    }

    const pushTube = (pts: Coord[], w: number, h: number, color: string, fixedUp?: T.Vector3) => {
      parts.push({
        geometry: miteredSquareTube(pts, w, h, fixedUp),
        color,
        showEdges: true,
        edgeAngle: 35,
      })
    }

    // 1. Frame pivot bushings + weld-on frame clevises + bolts & nuts on left & right
    for (const sy of [-1, 1]) {
      appendPivotBushingParts(parts, {
        center: [0, sy * halfBushing, 0],
        bushingDiameter: p.bushingDiameter,
        bushingLength: p.bushingLength,
        mountStyle: p.frameMounts,
        mountDepth: p.mountDepth,
        useAccent: false,
        seg,
      })
    }

    for (const spec of parts) spec.motion = 'mount'

    // 2. Front crossmember (behind bushings) + shock-level reinforcement crossmember ("усилитель")
    const fPt = beamAtX(frontCrossX)
    pushTube([[frontCrossX, -frontCrossHalfY, fPt.z], [frontCrossX, frontCrossHalfY, fPt.z]], p.tubeSize, p.tubeSize, 'accent', planeNormal)
    for (const side of [-1, 1]) {
      const path = bushingBlockPath(side)
      if (path) pushTube(path, p.tubeSize, p.tubeSize, 'accent', planeNormal)
    }
    const rcPt = beamAtX(reinfCrossX)
    if (hasReinfCross) {
      pushTube([[reinfCrossX, -rcPt.y, rcPt.z], [reinfCrossX, rcPt.y, rcPt.z]], p.tubeSize, p.tubeSize, 'accent', planeNormal)
    }
    if (hasExtraCross) {
      pushTube(
        [[extraCrossX, -extraCrossPt.y, extraCrossPt.z], [extraCrossX, extraCrossPt.y, extraCrossPt.z]],
        p.tubeSize,
        p.tubeSize,
        'accent',
        planeNormal,
      )
    }

    // 3. Continuous mitered perimeter frame (side beams + rear closing beam / protective bumper)
    if (rearClose >= 1) {
      pushTube([...sideArmPath(-1), ...sideArmPath(1).reverse()], p.tubeSize, p.tubeSize, 'accent', planeNormal)
    } else {
      for (const sy of [-1, 1]) {
        pushTube(sideArmPath(sy), p.tubeSize, p.tubeSize, 'accent', planeNormal)
      }
    }

    for (const sy of [-1, 1]) {
      // Optional lower truss brace & vertical web strut (continuous mitered lower tube)
      if (p.trussStyle >= 1) {
        const trussDrop = p.tubeSize * 2.1
        const tTop: Coord = [frontCrossX, sy * fPt.y, fPt.z]
        const tBot: Coord = [frontCrossX - upX * trussDrop, sy * fPt.y, fPt.z - upZ * trussDrop]
        const tEnd: Coord = [axleX - upX * (tubeR * 0.5), sy * axPt.y, axPt.z - upZ * (tubeR * 0.5)]
        pushTube([tTop, tBot, tEnd], p.tubeSize * 0.72, p.tubeSize * 0.72, 'accent', new T.Vector3(0, 1, 0))
        const webX = hasReinfCross ? reinfCrossX : (frontCrossX + axleX) * 0.5
        const webPt = beamAtX(webX)
        const wt = Math.max(0, Math.min(1, (webX - frontCrossX) / Math.max(1, axleX - frontCrossX)))
        const webBotX = tBot[0] * (1 - wt) + tEnd[0] * wt
        const webBotZ = tBot[2] * (1 - wt) + tEnd[2] * wt
        pushTube(
          [
            [webBotX, sy * webPt.y, webBotZ],
            [webX, sy * webPt.y, webPt.z],
          ],
          p.tubeSize * 0.65,
          p.tubeSize * 0.65,
          'accent',
          new T.Vector3(0, 1, 0),
        )
      }

      // 4. Underslung (or inline) axle bearing hanger bracket + flanged pillow-block bearing, aligned with swingarm slope
      const by = sy * axPt.y
      if (bearingDrop > 0) {
        const rPlate = bearR + 7
        const topHalfW = Math.max(rPlate + 8, p.tubeSize * 1.25)
        const vTop = Math.max(rPlate * 0.5, bearingDrop - tubeR)
        const plateThick = 8

        // Top weld saddle plate flush against sloped underside of longitudinal beam
        const saddleOff = tubeR + 2.5
        parts.push({
          geometry: new T.BoxGeometry(topHalfW * 2 + 4, p.tubeSize + 4, 5),
          color: '#2c313d',
          position: [axleX - upX * saddleOff, by, axPt.z - upZ * saddleOff],
          rotation: [0, -pitchDeg, 0],
          showEdges: true,
          edgeAngle: 35,
        })

        // Vertical laser-cut drop hanger plate with rounded bottom & center axle bore (rotates with beam)
        const hShape = new T.Shape()
        hShape.moveTo(rPlate, 0)
        hShape.lineTo(topHalfW, vTop)
        hShape.lineTo(-topHalfW, vTop)
        hShape.lineTo(-rPlate, 0)
        hShape.absarc(0, 0, rPlate, Math.PI, Math.PI * 2, false)
        const boreHole = new T.Path()
        boreHole.absarc(0, 0, Math.max(6, bearR * 0.42), 0, Math.PI * 2, true)
        hShape.holes.push(boreHole)
        const hGeo = new T.ExtrudeGeometry(hShape, { depth: plateThick, bevelEnabled: false, curveSegments: Math.max(16, seg) })
        hGeo.translate(0, 0, -plateThick / 2)
        hGeo.rotateX(Math.PI / 2)
        parts.push({
          geometry: hGeo,
          color: '#2c313d',
          position: [axlePosX, by, axleZ],
          rotation: [0, -pitchDeg, 0],
          showEdges: true,
          edgeAngle: 35,
        })

        // Flanged bearing housing (2-bolt flangette + spherical outer race + inner steel collar + bolts)
        parts.push({
          geometry: new T.CylinderGeometry(bearR + 4, bearR + 4, 15, seg),
          color: '#6e788a',
          position: [axlePosX, by, axleZ],
          showEdges: true,
          edgeAngle: 35,
        })
        parts.push({
          geometry: new T.CylinderGeometry(bearR * 0.8, bearR * 0.8, 22, seg),
          color: '#454e5e',
          position: [axlePosX, by, axleZ],
          showEdges: true,
          edgeAngle: 35,
        })
        parts.push({
          geometry: new T.CylinderGeometry(bearR * 0.54, bearR * 0.54, 28, seg),
          color: '#c7d0de',
          position: [axlePosX, by, axleZ],
          showEdges: true,
          edgeAngle: 35,
        })
        parts.push({
          geometry: new T.CylinderGeometry(bearR * 0.36, bearR * 0.36, 30, seg),
          color: '#1e232c',
          position: [axlePosX, by, axleZ],
        })
        const boltDist = bearR + 1.5
        for (const sx of [-1, 1]) {
          parts.push({
            geometry: new T.CylinderGeometry(4, 4, 22, 6),
            color: '#dde3ed',
            position: [
              axlePosX + sx * boltDist * cosP + upX * 2,
              by,
              axleZ + sx * boltDist * sinP + upZ * 2,
            ],
            showEdges: true,
            edgeAngle: 35,
          })
        }
      } else {
        // Inline bearing boss (when bearingDrop == 0), aligned with beam slope
        parts.push({
          geometry: new T.BoxGeometry(Math.max(44, bearR * 1.7), 18, Math.max(p.tubeSize * 1.6, bearR * 1.9)),
          color: '#2c313d',
          position: [axleX, by, axPt.z],
          rotation: [0, -pitchDeg, 0],
          showEdges: true,
          edgeAngle: 35,
        })
        parts.push({
          geometry: new T.CylinderGeometry(bearR * 0.85, bearR * 0.85, 24, seg),
          color: '#454e5e',
          position: [axleX, by, axPt.z],
          showEdges: true,
          edgeAngle: 35,
        })
        parts.push({
          geometry: new T.CylinderGeometry(bearR * 0.52, bearR * 0.52, 28, seg),
          color: '#c7d0de',
          position: [axleX, by, axPt.z],
          showEdges: true,
          edgeAngle: 35,
        })
      }
    }

    if (p.trussStyle >= 1) {
      // Diagonal torsional gussets from front crossmember center to shock-level reinforcement crossmember
      const gX = hasReinfCross ? reinfCrossX : Math.max(frontCrossX + p.tubeSize * 1.5, axleX * 0.45)
      const gPt = beamAtX(gX)
      pushTube([[frontCrossX, 0, fPt.z], [gX, gPt.y, gPt.z]], p.tubeSize * 0.65, p.tubeSize * 0.65, 'accent', planeNormal)
      pushTube([[frontCrossX, 0, fPt.z], [gX, -gPt.y, gPt.z]], p.tubeSize * 0.65, p.tubeSize * 0.65, 'accent', planeNormal)
    }

    // 5. Shock mounting U-ears on left & right arms (aligned with beam slope & reinforcement crossmember)
    if (p.shockOffset > 0) {
      const sPt = beamAtX(p.shockOffset)
      const earW = p.tubeSize * 1.05
      const earH = p.tubeSize * 1.25
      const earMidOff = tubeR + earH * 0.5
      const boltOff = tubeR + earH * 0.45
      for (const sy of [-1, 1]) {
        const py = sy * sPt.y
        for (const side of [-1, 1]) {
          parts.push({
            geometry: new T.BoxGeometry(earW, 5, earH),
            color: '#c7d0de',
            position: [p.shockOffset + upX * earMidOff, py + side * 16.5, sPt.z + upZ * earMidOff],
            rotation: [0, -pitchDeg, 0],
            showEdges: true,
            edgeAngle: 35,
          })
        }
        parts.push({
          geometry: new T.CylinderGeometry(5, 5, 44, 12),
          color: '#dde3ed',
          position: [p.shockOffset + upX * boltOff, py, sPt.z + upZ * boltOff],
        })
      }
    }

    return parts
  }

  if (type === 'rear_axle') {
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

  if (type === 'wheel') {
    const parts: PartMeshSpec[] = []
    const rIn = p.rimDiameter / 2
    const rOut = p.diameter / 2
    const hw = p.width / 2
    const profile: T.Vector2[] = [
      new T.Vector2(rIn, -hw * 0.84),
      new T.Vector2(rIn + (rOut - rIn) * 0.35, -hw),
      new T.Vector2(rOut - Math.min(12, (rOut - rIn) * 0.2), -hw * 0.96),
      new T.Vector2(rOut, -hw * 0.78),
      new T.Vector2(rOut, hw * 0.78),
      new T.Vector2(rOut - Math.min(12, (rOut - rIn) * 0.2), hw * 0.96),
      new T.Vector2(rIn + (rOut - rIn) * 0.35, hw),
      new T.Vector2(rIn, hw * 0.84),
      new T.Vector2(rIn, -hw * 0.84),
    ]
    parts.push({ geometry: new T.LatheGeometry(profile, seg), color: '#272a30' })

    // Rim barrel + inner/outer lip beads
    parts.push({
      geometry: ringGeometryY(p.rimDiameter + 6, Math.max(10, p.rimDiameter - 16), p.width * 0.78, seg),
      color: 'accent',
    })
    for (const sy of [-1, 1]) {
      const bead = new T.TorusGeometry(p.rimDiameter / 2 + 1, 3.5, 10, seg)
      bead.rotateX(Math.PI / 2)
      parts.push({
        geometry: bead,
        color: 'accent',
        position: [0, sy * (p.width * 0.39), 0],
      })
    }

    // Rim dish & spokes shifted by ET offset
    const dishW = Math.min(p.width * 0.12, 18)
    const spokeCount = Math.max(3, Math.round(p.bolts))
    parts.push({
      geometry: ringGeometryY(p.rimDiameter - 6, p.rimDiameter * 0.72, dishW, seg),
      color: 'accent',
      position: [0, p.offset, 0],
    })
    const spokeSpan = Math.max(12, p.rimDiameter * 0.38 - p.hubDiameter * 0.35)
    for (let i = 0; i < spokeCount; i++) {
      const a = (i * 2 * Math.PI) / spokeCount
      const midR = p.hubDiameter * 0.36 + spokeSpan * 0.45
      parts.push({
        geometry: new T.BoxGeometry(spokeSpan, dishW + 4, Math.max(12, p.rimDiameter * 0.1)),
        color: 'accent',
        position: [midR * Math.cos(a), p.offset, midR * Math.sin(a)],
        rotation: [0, - (a * 180) / Math.PI, 0],
        showEdges: true,
        edgeAngle: 35,
      })
    }

    // Hub + center dust cap + valve stem
    const hubLen = Math.max(24, p.width * 0.42)
    parts.push({
      geometry: new T.CylinderGeometry(p.hubDiameter / 2, p.hubDiameter / 2, hubLen, seg),
      color: '#5f6775',
      position: [0, p.offset, 0],
    })
    parts.push({
      geometry: new T.CylinderGeometry(p.hubDiameter * 0.24, p.hubDiameter * 0.27, 14, seg),
      color: '#2c323d',
      position: [0, p.offset + hubLen * 0.5 + 4, 0],
    })
    parts.push({
      geometry: new T.CylinderGeometry(3.2, 4, 18, 10),
      color: '#d4a64a',
      position: [p.rimDiameter * 0.42, p.offset + 12, 0],
      rotation: [0, 0, -25],
    })

    // Lug bolts & hex nuts
    const bolts = spokeCount
    const pcdR = p.hubDiameter * 0.36
    const boltR = Math.max(3, Math.min(8, p.hubDiameter * 0.08))
    const boltY = p.offset + hubLen * 0.5 + 3
    for (let i = 0; i < bolts; i++) {
      const a = (i * 2 * Math.PI) / bolts
      parts.push({
        geometry: new T.CylinderGeometry(boltR, boltR, 13, 6),
        color: '#dce2ec',
        position: [pcdR * Math.cos(a), boltY, pcdR * Math.sin(a)],
      })
    }
    return parts
  }

  if (type === 'shock') {
    const parts: PartMeshSpec[] = []
    const hz = p.length / 2
    const bore = Math.max(4, p.eyeDiameter * 0.48)
    parts.push({
      geometry: ringGeometryY(p.eyeDiameter, bore, p.eyeWidth, seg),
      color: '#666e7d',
      position: [0, 0, hz],
    })
    parts.push({
      geometry: ringGeometryY(p.eyeDiameter, bore, p.eyeWidth, seg),
      color: '#666e7d',
      position: [0, 0, -hz],
    })
    // Poly bushings in eyes
    for (const sz of [hz, -hz]) {
      parts.push({
        geometry: ringGeometryY(p.eyeDiameter * 0.72, bore, p.eyeWidth + 4, seg),
        color: '#252932',
        position: [0, 0, sz],
      })
    }

    const bodyLen = Math.max(20, p.length * 0.48)
    const bodyTopZ = hz - p.eyeDiameter * 0.42
    parts.push({
      geometry: cylZ(p.bodyDiameter / 2, p.bodyDiameter / 2, bodyLen, seg),
      color: '#383e49',
      position: [0, 0, bodyTopZ - bodyLen / 2],
    })

    // Piggyback oil reservoir next to top eye
    const resD = Math.max(18, p.bodyDiameter * 0.72)
    const resL = Math.max(36, p.length * 0.24)
    const resOffX = p.springDiameter * 0.52 + resD * 0.45
    const resZ = hz - resL * 0.55
    parts.push({
      geometry: cylZ(resD / 2, resD / 2, resL, seg),
      color: '#262b34',
      position: [resOffX, 0, resZ],
    })
    parts.push({
      geometry: cylZ(resD * 0.42, resD * 0.42, 6, 12),
      color: '#d8aa4c',
      position: [resOffX, 0, resZ + resL / 2 + 3],
    })
    parts.push({
      geometry: new T.BoxGeometry(resOffX, p.bodyDiameter * 0.65, 16),
      color: '#576070',
      position: [resOffX * 0.5, 0, hz - p.eyeDiameter * 0.52],
      showEdges: true,
      edgeAngle: 35,
    })

    const rodLen = Math.max(20, p.length * 0.6)
    const rodBotZ = -hz + p.eyeDiameter * 0.42
    parts.push({
      geometry: cylZ(p.rodDiameter / 2, p.rodDiameter / 2, rodLen, seg),
      color: '#dce2ec',
      position: [0, 0, rodBotZ + rodLen / 2],
    })
    // Rubber bump-stop on damper rod
    parts.push({
      geometry: cylZ(p.rodDiameter * 0.95, p.rodDiameter * 1.1, Math.min(24, rodLen * 0.18), seg),
      color: '#20242c',
      position: [0, 0, bodyTopZ - bodyLen - 14],
    })

    // Spring perches + dual threaded preload lock rings
    const springStart = -hz + Math.max(p.eyeDiameter * 0.9, p.length * 0.14)
    const springEnd = hz - Math.max(p.eyeDiameter * 0.9, p.length * 0.14)
    const perchD = p.springDiameter + p.wireDiameter + 6
    parts.push({
      geometry: cylZ(perchD / 2, perchD / 2, 8, seg),
      color: '#5b6373',
      position: [0, 0, springEnd + 4],
    })
    parts.push({
      geometry: cylZ(perchD / 2, perchD / 2, 7, 8),
      color: '#c9d2e0',
      position: [0, 0, springEnd + 12],
    })
    parts.push({
      geometry: cylZ(perchD / 2, perchD / 2, 8, seg),
      color: '#5b6373',
      position: [0, 0, springStart - 4],
    })

    // 3D Helical coil spring
    const coils = Math.max(3, Math.round(p.coils))
    const helixR = p.springDiameter / 2
    const pts: T.Vector3[] = []
    const steps = coils * (fine ? 18 : 12)
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const a = t * coils * Math.PI * 2
      const z = springStart + (springEnd - springStart) * t
      pts.push(new T.Vector3(helixR * Math.cos(a), helixR * Math.sin(a), z))
    }
    const curve = new T.CatmullRomCurve3(pts)
    parts.push({
      geometry: new T.TubeGeometry(curve, steps, p.wireDiameter / 2, fine ? 12 : 8, false),
      color: 'accent',
    })
    if (p.mounts >= 1) {
      const addEyeClevis = (zEye: number, dirSign: 1 | -1) => {
        const earThick = 5
        const earHalfH = Math.max(12, p.eyeDiameter * 0.58)
        const depth = Math.max(earHalfH + 4, 24)
        const boltR = bore * 0.48
        const earGeo = makeRoundedEarGeo(depth, earHalfH, boltR, earThick, seg)
        earGeo.rotateX(Math.PI / 2)
        earGeo.rotateY(dirSign > 0 ? Math.PI / 2 : -Math.PI / 2)
        const innerGap = p.eyeWidth + 4
        const earOffY = innerGap / 2 + earThick / 2
        for (const sy of [-1, 1]) {
          parts.push({
            geometry: earGeo.clone(),
            color: '#c7d0de',
            position: [0, sy * earOffY, zEye],
            showEdges: true,
            edgeAngle: 35,
          })
        }
        earGeo.dispose()
        parts.push({
          geometry: new T.BoxGeometry(earHalfH * 2, innerGap + earThick * 2, 5),
          color: '#9aa4b5',
          position: [0, 0, zEye + dirSign * (depth + 2.5)],
          showEdges: true,
          edgeAngle: 35,
        })
        const boltLen = innerGap + earThick * 2 + 16
        parts.push({
          geometry: new T.CylinderGeometry(boltR, boltR, boltLen, 12),
          color: '#dde3ed',
          position: [0, 0, zEye],
        })
        parts.push({
          geometry: new T.CylinderGeometry(boltR * 1.9, boltR * 1.9, 7, 6),
          color: '#dde3ed',
          position: [0, -(earOffY + earThick / 2 + 4.5), zEye],
        })
        parts.push({
          geometry: new T.CylinderGeometry(boltR * 1.9, boltR * 1.9, 8, 6),
          color: '#dde3ed',
          position: [0, earOffY + earThick / 2 + 5, zEye],
        })
        parts.push({
          geometry: new T.CylinderGeometry(boltR * 1.45, boltR * 1.45, 2.5, 10),
          color: '#4a78c2',
          position: [0, earOffY + earThick / 2 + 9.5, zEye],
        })
      }
      if (p.mounts === 1 || p.mounts === 3) addEyeClevis(hz, 1)
      if (p.mounts === 2 || p.mounts === 3) addEyeClevis(-hz, -1)
    }
    return parts
  }

  if (type === 'engine') {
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

  if (type === 'gearbox') {
    const parts: PartMeshSpec[] = []
    const caseW = p.width * 0.85
    if (p.centerDistance > 0) {
      const endD = Math.min(p.height, p.length - p.centerDistance)
      const hx = p.centerDistance / 2
      parts.push({
        geometry: new T.BoxGeometry(p.centerDistance, caseW * 0.88, endD * 0.78),
        color: 'accent',
        showEdges: true,
        edgeAngle: 35,
      })
      for (const sx of [-1, 1]) {
        parts.push({
          geometry: new T.CylinderGeometry(endD / 2, endD / 2, caseW, seg),
          color: 'accent',
          position: [sx * hx, 0, 0],
        })
        // Sheave pulley flanges + V-belt ribs
        parts.push({
          geometry: new T.CylinderGeometry(endD * 0.44, endD * 0.34, caseW + 10, seg),
          color: '#6e7787',
          position: [sx * hx, 0, 0],
        })
        parts.push({
          geometry: new T.CylinderGeometry(endD * 0.22, endD * 0.22, caseW + 16, 16),
          color: '#252932',
          position: [sx * hx, 0, 0],
        })
      }
      // Visible V-belt top/bottom runs inside housing
      for (const sz of [-1, 1]) {
        parts.push({
          geometry: new T.BoxGeometry(p.centerDistance, Math.max(12, caseW * 0.26), 10),
          color: '#232730',
          position: [0, 0, sz * (endD * 0.36)],
        })
      }
      // Input collar & keyed output shaft
      parts.push({
        geometry: new T.CylinderGeometry(p.shaftDiameter * 0.85, p.shaftDiameter * 0.85, 22, seg),
        color: '#4e5563',
        position: [-hx, -(caseW / 2 + 11), 0],
      })
      parts.push({
        geometry: new T.CylinderGeometry(p.shaftDiameter / 2, p.shaftDiameter / 2, p.shaftLength, seg),
        color: '#dce2ec',
        position: [hx, caseW / 2 + p.shaftLength / 2, 0],
      })
      parts.push({
        geometry: new T.BoxGeometry(4, Math.max(10, p.shaftLength * 0.7), 3),
        color: '#464d5a',
        position: [hx, caseW / 2 + p.shaftLength * 0.55, p.shaftDiameter * 0.44],
      })
    } else {
      parts.push({
        geometry: new T.BoxGeometry(p.length, caseW, p.height),
        color: 'accent',
        showEdges: true,
        edgeAngle: 35,
      })
      // Cooling fins along gearbox side
      for (let i = -2; i <= 2; i++) {
        parts.push({
          geometry: new T.BoxGeometry(p.length * 0.76, caseW + 12, 4),
          color: '#6e7787',
          position: [0, 0, i * (p.height * 0.14)],
          showEdges: true,
          edgeAngle: 35,
        })
      }
      // Oil fill plug on top
      parts.push({
        geometry: cylZ(10, 10, 14, 6),
        color: '#d8aa4c',
        position: [p.length * 0.25, 0, p.height / 2 + 7],
      })
      parts.push({
        geometry: new T.CylinderGeometry(p.shaftDiameter * 0.85, p.shaftDiameter * 0.85, 20, seg),
        color: '#4e5563',
        position: [0, -(caseW / 2 + 10), 0],
      })
      parts.push({
        geometry: new T.CylinderGeometry(p.shaftDiameter / 2, p.shaftDiameter / 2, p.shaftLength, seg),
        color: '#dce2ec',
        position: [0, caseW / 2 + p.shaftLength / 2, 0],
      })
    }
    return parts
  }

  if (type === 'fuel_tank') {
    const parts: PartMeshSpec[] = []
    const bodyGeo = new T.ExtrudeGeometry(roundedRectShape(p.length, p.width, p.cornerRadius), {
      depth: p.height,
      bevelEnabled: false,
      curveSegments: 16,
    })
    bodyGeo.translate(0, 0, -p.height / 2)
    parts.push({ geometry: bodyGeo, color: 'accent', showEdges: true, edgeAngle: 35 })

    // Horizontal weld seam flange
    const seamGeo = new T.ExtrudeGeometry(roundedRectShape(p.length + 6, p.width + 6, p.cornerRadius + 2), {
      depth: 7,
      bevelEnabled: false,
      curveSegments: 14,
    })
    seamGeo.translate(0, 0, -3.5)
    parts.push({ geometry: seamGeo, color: '#3a404d', showEdges: true, edgeAngle: 35 })

    // Filler neck + ribbed cap
    const neckH = p.capHeight * 0.45
    const capH = p.capHeight * 0.55
    parts.push({
      geometry: cylZ(p.capDiameter * 0.39, p.capDiameter * 0.39, neckH, seg),
      color: '#959fae',
      position: [0, 0, p.height / 2 + neckH / 2],
    })
    parts.push({
      geometry: cylZ(p.capDiameter / 2, p.capDiameter / 2, capH, 16),
      color: '#23272f',
      position: [0, 0, p.height / 2 + neckH + capH / 2],
    })
    parts.push({
      geometry: new T.BoxGeometry(p.capDiameter * 0.9, 6, 5),
      color: '#3c4350',
      position: [0, 0, p.height / 2 + p.capHeight + 2],
    })

    // Bottom brass fuel petcock valve
    parts.push({
      geometry: cylZ(7, 7, 22, 16),
      color: '#d8aa4c',
      position: [0, 0, -p.height / 2 - 11],
    })
    parts.push({
      geometry: new T.BoxGeometry(16, 6, 6),
      color: '#e53935',
      position: [6, 0, -p.height / 2 - 13],
    })

    // Side mounting tabs + bolts
    for (const sy of [-1, 1]) {
      parts.push({
        geometry: new T.BoxGeometry(p.length * 0.48, 20, 6),
        color: '#525966',
        position: [0, sy * (p.width / 2 + 10), -p.height * 0.34],
        showEdges: true,
        edgeAngle: 35,
      })
      for (const sx of [-1, 1]) {
        parts.push({
          geometry: cylZ(4, 4, 10, 6),
          color: '#dce2ec',
          position: [sx * (p.length * 0.16), sy * (p.width / 2 + 12), -p.height * 0.34 + 3],
        })
      }
    }
    return parts
  }

  if (type === 'steering') {
    const parts: PartMeshSpec[] = []
    const tubeLen = p.rackWidth * 0.56
    parts.push({
      geometry: new T.CylinderGeometry(14, 14, tubeLen, seg),
      color: '#4e5563',
    })
    parts.push({
      geometry: cylZ(22, 22, 46, seg),
      color: 'accent',
    })

    const bootLen = Math.max(24, p.rackWidth * 0.14)
    const rodLen = Math.max(16, (p.rackWidth - tubeLen) / 2)
    for (const sy of [-1, 1]) {
      // Convoluted rack boot ribs
      for (let r = 0; r < 3; r++) {
        parts.push({
          geometry: new T.CylinderGeometry(16 - r * 1.8, 13 - r * 1.5, bootLen / 3, seg),
          color: '#232730',
          position: [0, sy * (tubeLen / 2 + (r + 0.5) * (bootLen / 3)), 0],
          rotation: [sy > 0 ? 0 : 180, 0, 0],
        })
      }
      parts.push({
        geometry: new T.CylinderGeometry(6, 6, rodLen, 14),
        color: '#c5ccd8',
        position: [0, sy * (tubeLen / 2 + rodLen / 2), 0],
      })
      parts.push({
        geometry: new T.CylinderGeometry(11, 11, 16, 16),
        color: '#5f6775',
        position: [0, sy * (p.rackWidth / 2), 0],
        rotation: [0, 0, 90],
      })
    }

    // Steering column U-joint + shaft along (+cos(a), 0, +sin(a))
    const rad = p.columnAngle * DEG
    const dx = Math.cos(rad)
    const dz = Math.sin(rad)
    const rotY = 90 - p.columnAngle
    parts.push({
      geometry: cylZ(p.shaftDiameter * 0.85, p.shaftDiameter * 0.85, 38, 14),
      color: '#5b6373',
      position: [dx * 19, 0, dz * 19],
      rotation: [0, rotY, 0],
    })
    parts.push({
      geometry: cylZ(p.shaftDiameter / 2, p.shaftDiameter / 2, p.shaftLength, seg),
      color: '#dce2ec',
      position: [dx * (p.shaftLength / 2), 0, dz * (p.shaftLength / 2)],
      rotation: [0, rotY, 0],
    })

    // Steering wheel at top of column + center horn pad + red top marker stripe
    const topX = dx * p.shaftLength
    const topZ = dz * p.shaftLength
    const gripTube = 26
    const majorR = Math.max(20, (p.wheelDiameter - gripTube) / 2)
    parts.push({
      geometry: new T.TorusGeometry(majorR, gripTube / 2, 16, seg),
      color: '#23262e',
      position: [topX, 0, topZ],
      rotation: [0, rotY, 0],
    })
    parts.push({
      geometry: cylZ(28, 28, 24, seg),
      color: '#343944',
      position: [topX, 0, topZ],
      rotation: [0, rotY, 0],
    })
    parts.push({
      geometry: cylZ(16, 16, 28, seg),
      color: 'accent',
      position: [topX, 0, topZ],
      rotation: [0, rotY, 0],
    })
    // 3 spokes
    for (const aDeg of [0, 120, 240]) {
      const a = aDeg * DEG
      const lx = Math.cos(a) * (majorR * 0.5)
      const ly = Math.sin(a) * (majorR * 0.5)
      const wx = topX + lx * Math.cos(rotY * DEG)
      const wz = topZ - lx * Math.sin(rotY * DEG)
      parts.push({
        geometry: new T.BoxGeometry(majorR, 18, 6),
        color: 'accent',
        position: [wx, ly, wz],
        rotation: [0, rotY, aDeg],
      })
    }
    return parts
  }

  if (type === 'cv_joint') {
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

  // Contoured molded kart bucket seat
  if (type === 'seat') {
    const parts: PartMeshSpec[] = []
    const baseZ = -p.backHeight * 0.28
    const cushionL = p.depth * 0.92
    const recRad = p.reclineDeg * DEG
    const shellThick = Math.max(8, p.thickness * 0.24)

    // Smooth XZ spine curve from front knee lip (s=0) -> seat pan -> lumbar -> reclined backrest top (s=1)
    const backStartX = cushionL * 0.36
    const backTopX = backStartX + Math.sin(recRad) * p.backHeight
    const backTopZ = baseZ + Math.cos(recRad) * p.backHeight
    const spineCurve = new T.CatmullRomCurve3([
      new T.Vector3(-cushionL * 0.52, 0, baseZ + p.thickness * 0.45), // front lip up-roll
      new T.Vector3(-cushionL * 0.28, 0, baseZ + p.thickness * 0.14), // thigh depression
      new T.Vector3(cushionL * 0.08, 0, baseZ + p.thickness * 0.08),  // seat pan bottom
      new T.Vector3(backStartX + Math.sin(recRad) * 55, 0, baseZ + p.thickness * 0.45 + 32), // lumbar curve
      new T.Vector3(
        backStartX + Math.sin(recRad) * (p.backHeight * 0.54),
        0,
        baseZ + Math.cos(recRad) * (p.backHeight * 0.54),
      ), // mid back
      new T.Vector3(backTopX, 0, backTopZ), // top arch
    ])

    const rows = fine ? 40 : 28
    const cols = fine ? 28 : 20
    const innerPts: T.Vector3[][] = []
    const outerPts: T.Vector3[][] = []
    const spineDir = new T.Vector3()
    const inNorm = new T.Vector3()

    for (let i = 0; i <= rows; i++) {
      const s = i / rows
      const cPos = spineCurve.getPoint(s)
      spineDir.copy(spineCurve.getTangent(s)).normalize()
      // Forward/upward normal pointing into seat cavity (in XZ plane)
      inNorm.set(-spineDir.z, 0, spineDir.x).normalize()

      // Width taper: wide at hips/thighs, slight waist at ribs, rounded top arch
      const widthMod =
        s < 0.45
          ? 0.94 + 0.06 * Math.sin((s / 0.45) * Math.PI)
          : s < 0.8
            ? 0.94 - 0.1 * Math.sin(((s - 0.45) / 0.35) * Math.PI)
            : 0.92 * Math.cos(((s - 0.8) / 0.2) * (Math.PI * 0.36))
      const halfW = (p.width / 2) * Math.max(0.45, widthMod)

      // Side wrap bolster depth (peaks around thighs/hips & mid-ribs, flattens at top arch)
      const sideWrap =
        s < 0.12
          ? p.thickness * 1.15 * (s / 0.12)
          : s < 0.72
            ? p.thickness * (1.25 + 0.45 * Math.sin(((s - 0.12) / 0.6) * Math.PI))
            : p.thickness * 1.25 * (1 - (s - 0.72) / 0.28)

      const rowIn: T.Vector3[] = []
      const rowOut: T.Vector3[] = []
      for (let j = 0; j <= cols; j++) {
        const u = (j / cols) * 2 - 1 // -1 .. +1
        const au = Math.abs(u)
        const cupForward = Math.pow(au, 2.2) * sideWrap - (1 - au * au) * (p.thickness * 0.2)
        // Slight lip flare outward along Y near very edge for ergonomic roll
        const yPos = u * halfW
        const pIn = cPos.clone().addScaledVector(inNorm, cupForward)
        pIn.y = yPos

        // Lateral outward normal component for flared side wings
        const wingOutY = Math.sign(u) * Math.pow(au, 2.4) * 0.45
        const thickDir = inNorm.clone().multiplyScalar(-1).add(new T.Vector3(0, wingOutY, 0)).normalize()
        const pOut = pIn.clone().addScaledVector(thickDir, shellThick)
        rowIn.push(pIn)
        rowOut.push(pOut)
      }
      innerPts.push(rowIn)
      outerPts.push(rowOut)
    }

    const posArr: number[] = []
    const idxArr: number[] = []
    const stride = cols + 1
    const pushVert = (v: T.Vector3) => posArr.push(v.x, v.y, v.z)
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) pushVert(innerPts[i][j])
    const outerOffset = (rows + 1) * stride
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) pushVert(outerPts[i][j])

    // Inner & outer surfaces
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) {
        const a = i * stride + j
        const b = a + 1
        const c = a + stride
        const d = c + 1
        idxArr.push(a, c, b, b, c, d)
        const oa = outerOffset + a
        const ob = outerOffset + b
        const oc = outerOffset + c
        const od = outerOffset + d
        idxArr.push(oa, ob, oc, ob, od, oc)
      }
    }
    // Stitch perimeter rim (front s=0, top s=rows, left j=0, right j=cols)
    for (let j = 0; j < cols; j++) {
      const a0 = j, b0 = j + 1, oa0 = outerOffset + a0, ob0 = outerOffset + b0
      idxArr.push(a0, b0, oa0, b0, ob0, oa0)
      const r0 = rows * stride + j, r1 = r0 + 1, or0 = outerOffset + r0, or1 = outerOffset + r1
      idxArr.push(r0, or0, r1, r1, or0, or1)
    }
    for (let i = 0; i < rows; i++) {
      const l0 = i * stride, l1 = (i + 1) * stride, ol0 = outerOffset + l0, ol1 = outerOffset + l1
      idxArr.push(l0, ol0, l1, l1, ol0, ol1)
      const r0 = i * stride + cols, r1 = (i + 1) * stride + cols, or0 = outerOffset + r0, or1 = outerOffset + r1
      idxArr.push(r0, r1, or0, r1, or1, or0)
    }

    const shellGeo = new T.BufferGeometry()
    shellGeo.setAttribute('position', new T.Float32BufferAttribute(posArr, 3))
    shellGeo.setIndex(idxArr)
    shellGeo.computeVertexNormals()
    parts.push({ geometry: shellGeo, color: 'accent' })

    // 4 recessed mounting bolts in the seat pan floor
    for (const sx of [-0.24, 0.14]) {
      for (const sy of [-0.22, 0.22]) {
        parts.push({
          geometry: cylZ(8, 8, 6, 12),
          color: '#20242c',
          position: [cushionL * sx, p.width * sy, baseZ + p.thickness * 0.08],
        })
      }
    }
    // Bottom slider rails
    for (const sy of [-1, 1]) {
      parts.push({
        geometry: new T.BoxGeometry(cushionL * 0.85, 22, 18),
        color: '#5c6473',
        position: [0, sy * (p.width * 0.25), baseZ - 9],
        showEdges: true,
        edgeAngle: 35,
      })
    }
    return parts
  }

  if (type === 'pedals') {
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

  if (type === 'brake') {
    const parts: PartMeshSpec[] = []
    const r = p.discDiameter / 2
    const ir = Math.min(r - 12, Math.max(p.boreDiameter / 2 + 8, r * 0.42))
    const ring = new T.Shape()
    ring.absarc(0, 0, r, 0, Math.PI * 2, false)
    const hole = new T.Path()
    hole.absarc(0, 0, ir, 0, Math.PI * 2, true)
    ring.holes.push(hole)
    const discGeo = new T.ExtrudeGeometry(ring, {
      depth: p.discThickness,
      bevelEnabled: false,
      curveSegments: seg,
    })
    discGeo.translate(0, 0, -p.discThickness / 2)
    discGeo.rotateX(Math.PI / 2)
    parts.push({
      geometry: discGeo,
      color: '#cfd6e2',
      showEdges: true,
      edgeAngle: 35,
    })

    // Inner hub hat
    const hatShape = new T.Shape()
    hatShape.absarc(0, 0, ir + 4, 0, Math.PI * 2, false)
    const boreHole = new T.Path()
    boreHole.absarc(0, 0, p.boreDiameter / 2, 0, Math.PI * 2, true)
    hatShape.holes.push(boreHole)
    const hatGeo = new T.ExtrudeGeometry(hatShape, {
      depth: p.discThickness + 12,
      bevelEnabled: false,
      curveSegments: seg,
    })
    hatGeo.translate(0, 0, -(p.discThickness + 12) / 2)
    hatGeo.rotateX(Math.PI / 2)
    parts.push({
      geometry: hatGeo,
      color: '#2c313d',
      showEdges: true,
      edgeAngle: 35,
    })

    // Rotor mounting bolts
    const boltR = (ir + p.boreDiameter / 2) / 2
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6
      parts.push({
        geometry: new T.CylinderGeometry(3.2, 3.2, p.discThickness + 15, 6),
        color: '#dde3ed',
        position: [Math.cos(a) * boltR, 0, Math.sin(a) * boltR],
      })
    }

    // Caliper body straddling disc edge
    const calRad = p.caliperAngle * DEG
    const calDist = r - p.caliperSize * 0.12
    const calW = p.caliperSize
    const calH = p.caliperSize * 0.65
    const calY = Math.max(p.discThickness + 28, p.caliperSize * 0.68)
    parts.push({
      geometry: new T.BoxGeometry(calW, calY, calH),
      color: 'accent',
      position: [Math.cos(calRad) * calDist, 0, Math.sin(calRad) * calDist],
      rotation: [0, -p.caliperAngle + 90, 0],
      showEdges: true,
      edgeAngle: 35,
    })
    // Caliper piston bosses
    for (const sy of [-1, 1]) {
      parts.push({
        geometry: new T.CylinderGeometry(p.caliperSize * 0.2, p.caliperSize * 0.2, 8, 16),
        color: '#b7c0cf',
        position: [Math.cos(calRad) * (calDist - 6), sy * (calY / 2 + 2), Math.sin(calRad) * (calDist - 6)],
      })
    }
    return parts
  }

  if (type === 'battery') {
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

  if (type === 'light') {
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

  if (type === 'a_arm') {
    const parts: PartMeshSpec[] = []
    const sign = p.side === 1 ? -1 : 1
    const mode = Math.round(p.mode)
    const rTube = p.tubeDiameter / 2
    const pivotR = rTube * 1.28
    const bushR = pivotR * 0.82
    const boreR = Math.max(4, rTube * 0.45)
    const outerW = Math.min(46, Math.max(28, p.pivotWidth * 0.24))
    const outerR = rTube * 1.18
    const xAttach = p.pivotWidth * 0.41
    const xOuter = outerW * 0.36

    const addPivotSleeve = (cx: number, cy: number, cz: number, len: number, r: number, color: string) => {
      parts.push({
        geometry: cylX(r, len, seg),
        color,
        position: [cx, cy, cz],
      })
      parts.push({
        geometry: cylX(r * 0.78, len + 6, seg),
        color: '#1b1f27',
        position: [cx, cy, cz],
      })
      parts.push({
        geometry: cylX(boreR, len + 12, 12),
        color: '#cfd6e2',
        position: [cx, cy, cz],
      })
    }

    const addFramePivotMount = (cy: number, cz: number, sleeveLen: number, sleeveR: number, upper: boolean) => {
      if (p.frameMounts < 1) return
      const tabThick = 5
      const halfH = Math.max(14, sleeveR * 1.12)
      const depth = armMountDepth(p, upper)
      const boltR = Math.max(4, boreR * 0.92)
      const earGeo = makeRoundedEarGeo(depth, halfH, boltR, tabThick, seg)
      earGeo.rotateY(-Math.PI / 2)
      earGeo.rotateX(sign > 0 ? -Math.PI / 2 : Math.PI / 2)
      const innerSpan = sleeveLen + 6
      const earOffX = innerSpan / 2 + tabThick / 2
      for (const sx of [-1, 1]) {
        parts.push({
          geometry: earGeo.clone(),
          color: '#c7d0de',
          position: [sx * earOffX, cy, cz],
          showEdges: true,
          edgeAngle: 35,
        })
      }
      earGeo.dispose()
      if (p.frameMounts >= 2) {
        parts.push({
          geometry: new T.BoxGeometry(innerSpan + tabThick * 2, 6, halfH * 2),
          color: '#9aa4b5',
          position: [0, cy - sign * (depth + 3), cz],
          showEdges: true,
          edgeAngle: 35,
        })
      }
      const boltLen = innerSpan + tabThick * 2 + 18
      parts.push({
        geometry: cylX(boltR, boltLen, 12),
        color: '#dde3ed',
        position: [0, cy, cz],
      })
      for (const sx of [-1, 1]) {
        parts.push({
          geometry: cylX(boltR * 1.8, 2.5, 14),
          color: '#b7c0cf',
          position: [sx * (earOffX + tabThick / 2 + 1.5), cy, cz],
        })
      }
      parts.push({
        geometry: cylX(boltR * 1.85, 7.5, 6),
        color: '#dde3ed',
        position: [-(earOffX + tabThick / 2 + 6), cy, cz],
      })
      parts.push({
        geometry: cylX(boltR * 1.85, 8.5, 6),
        color: '#dde3ed',
        position: [earOffX + tabThick / 2 + 6.5, cy, cz],
      })
      parts.push({
        geometry: cylX(boltR * 1.45, 2.8, 12),
        color: '#4a78c2',
        position: [earOffX + tabThick / 2 + 11.5, cy, cz],
      })
    }

    const upperBaseY = mode === 2 ? sign * (p.upperMountOffsetY ?? 0) : 0
    // The clevises belong to the chassis, even while the sleeves turn.
    if (mode !== 1) addFramePivotMount(0, 0, p.pivotWidth, pivotR, false)
    if (mode !== 0) addFramePivotMount(upperBaseY, mode === 2 ? p.armSpacing : 0, p.pivotWidth, pivotR * 0.92, true)
    const lowerStart = parts.length
    // Lower triangular A-arm (modes 0 & 2)
    if (mode === 0 || mode === 2) {
      addPivotSleeve(0, 0, 0, p.pivotWidth, pivotR, 'accent')
      for (const sx of [-1, 1]) {
        const leg = tubeBetween([sx * xAttach, 0, 0], [sx * xOuter, sign * p.reach, 0], rTube, seg)
        parts.push({ geometry: leg.geometry, color: 'accent', position: leg.position })
      }
      addPivotSleeve(0, sign * p.reach, 0, outerW, outerR, 'accent')

      if (p.shockOffset > 0) {
        const syOff = Math.abs(lowerEye(p).y)
        const t = syOff / p.reach
        const xSpan = xAttach * (1 - t) + xOuter * t
        parts.push({
          geometry: cylX(rTube * 0.82, xSpan * 2, seg),
          color: 'accent',
          position: [0, sign * syOff, 0],
        })
        // U-bracket on top of lower arm cross-tube for shock lower eye
        const brBaseZ = lowerEye(p).z - 18
        const brGap = 28
        const brThick = 4
        const brW = 28
        const brH = 26
        parts.push({
          geometry: new T.BoxGeometry(brGap + brThick * 2, brW, brThick),
          color: '#2b303a',
          position: [0, sign * syOff, brBaseZ + brThick / 2],
          showEdges: true,
          edgeAngle: 35,
        })
        for (const sx of [-1, 1]) {
          parts.push({
            geometry: new T.BoxGeometry(brThick, brW, brH),
            color: '#2b303a',
            position: [sx * (brGap / 2 + brThick / 2), sign * syOff, brBaseZ + brH / 2],
            showEdges: true,
            edgeAngle: 35,
          })
        }
        parts.push({
          geometry: cylX(5, brGap + brThick * 2 + 6, 8),
          color: '#dce2ec',
          position: [0, sign * syOff, brBaseZ + brH - 8],
        })
      }
    }

    const upperStart = parts.length
    // Upper U-arm (modes 1 & 2)
    if (mode === 1 || mode === 2) {
      const zUp = mode === 2 ? p.armSpacing : 0
      const uReach = p.upperReach
      const rUp = rTube * 0.9
      const upOuterW = outerW * 0.92
      addPivotSleeve(0, upperBaseY, zUp, p.pivotWidth, pivotR * 0.92, 'accent')

      const uCurve = new T.CatmullRomCurve3([
        new T.Vector3(-xAttach, upperBaseY, zUp),
        new T.Vector3(-xAttach * 0.72, upperBaseY + sign * (uReach * 0.56), zUp),
        new T.Vector3(-upOuterW * 0.44, upperBaseY + sign * (uReach - rUp * 0.25), zUp),
        new T.Vector3(upOuterW * 0.44, upperBaseY + sign * (uReach - rUp * 0.25), zUp),
        new T.Vector3(xAttach * 0.72, upperBaseY + sign * (uReach * 0.56), zUp),
        new T.Vector3(xAttach, upperBaseY, zUp),
      ])
      parts.push({
        geometry: new T.TubeGeometry(uCurve, seg, rUp, Math.max(10, Math.round(seg * 0.55)), false),
        color: 'accent',
      })
      addPivotSleeve(0, upperBaseY + sign * uReach, zUp, upOuterW, outerR * 0.92, 'accent')
    }

    const uprightStart = parts.length
    // Steering knuckle with upper/lower clevis forks ("рожки"), steering arm & 4x110 hub
    if (mode === 2 && p.withHub >= 1) {
      const { kH, kDY } = wishboneKnuckleDims(p)
      const lowY = sign * p.reach
      const upY = lowY + sign * kDY
      const zUp = kH
      const forkThick = 5
      const forkD = outerR * 2.1
      const clevisColor = '#b9a25e' // gold-zinc passivated steel

      const addClevisFork = (cy: number, cz: number, innerGap: number) => {
        const halfSpan = innerGap / 2 + forkThick / 2
        for (const sx of [-1, 1]) {
          parts.push({
            geometry: new T.BoxGeometry(forkThick, forkD, forkD * 1.15),
            color: clevisColor,
            position: [sx * halfSpan, cy, cz],
            showEdges: true,
            edgeAngle: 35,
          })
        }
        // Clevis bridge facing outward
        parts.push({
          geometry: new T.BoxGeometry(innerGap + forkThick * 2, forkThick * 1.4, forkD),
          color: clevisColor,
          position: [0, cy + sign * (outerR + forkThick * 0.6), cz],
          showEdges: true,
          edgeAngle: 35,
        })
        parts.push({
          geometry: cylX(5.5, innerGap + forkThick * 2 + 10, 6),
          color: '#dce2ec',
          position: [0, cy, cz],
        })
      }

      addClevisFork(lowY, 0, outerW + 4)
      addClevisFork(upY, zUp, outerW * 0.92 + 4)

      // Kingpin spine connecting lower and upper clevis bridges
      const spineR = Math.max(10, rTube * 0.58)
      const spineLow: Coord = [0, lowY + sign * (outerR + forkThick * 0.8), 0]
      const spineUp: Coord = [0, upY + sign * (outerR + forkThick * 0.8), zUp]
      const spine = tubeBetween(spineLow, spineUp, spineR, seg)
      parts.push({ geometry: spine.geometry, color: clevisColor, position: spine.position })

      const spineAt = (t: number): Coord => [
        0,
        spineLow[1] * (1 - t) + spineUp[1] * t,
        zUp * t,
      ]

      // Steering arm ("сошка") welded onto kingpin spine toward rear (+X)
      const armOrigin = spineAt(0.36)
      const armTip: Coord = steeringTip(p).toArray()
      parts.push({
        geometry: cylZ(spineR + 3, spineR + 3, 20, seg),
        color: clevisColor,
        position: armOrigin,
      })
      const stArm = tubeBetween(armOrigin, armTip, 8.5, 12)
      parts.push({ geometry: stArm.geometry, color: clevisColor, position: stArm.position })
      parts.push({
        geometry: cylZ(12, 12, 12, 12),
        color: clevisColor,
        position: armTip,
      })

      // Spindle boss + shaft + 4x110 flange hub (150-A) anchored directly on kingpin spine
      const hubOrigin = spineAt(0.45)
      const hubZ = hubOrigin[2]
      const spindleLen = p.hubLength
      const hubFaceY = hubOrigin[1] + sign * spindleLen
      parts.push({
        geometry: new T.BoxGeometry(28, spineR * 2 + 8, 32),
        color: clevisColor,
        position: hubOrigin,
        showEdges: true,
        edgeAngle: 35,
      })
      parts.push({
        geometry: new T.CylinderGeometry(14, 17, spindleLen, seg),
        color: clevisColor,
        position: [0, hubOrigin[1] + sign * (spindleLen / 2), hubZ],
      })
      // 4-bolt hub barrel + flange (PCD 110 -> R = 55)
      parts.push({
        geometry: new T.CylinderGeometry(28, 30, 28, seg),
        color: '#20242c',
        position: [0, hubFaceY - sign * 6, hubZ],
      })
      const flangeGeo = new T.CylinderGeometry(64, 64, 10, seg)
      parts.push({
        geometry: flangeGeo,
        color: '#20242c',
        position: [0, hubFaceY, hubZ],
      })
      // 4 wheel studs on PCD 110 mm
      const pcdR = 55
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + Math.PI / 4
        parts.push({
          geometry: new T.CylinderGeometry(5, 5, 22, 6),
          color: '#dce2ec',
          position: [pcdR * Math.cos(a), hubFaceY + sign * 6, hubZ + pcdR * Math.sin(a)],
        })
      }
      // Central spindle castle nut
      parts.push({
        geometry: new T.CylinderGeometry(12, 12, 14, 6),
        color: '#d8b45c',
        position: [0, hubFaceY + sign * 10, hubZ],
      })
    }

    for (let i = lowerStart; i < parts.length; i++) {
      parts[i].motion = i < upperStart ? 'lower' : i < uprightStart ? 'upper' : 'upright'
    }
    const staticPose = wishboneStaticPose(p)
    if (staticPose) {
      const pos = new T.Vector3()
      const quat = new T.Quaternion()
      const scl = new T.Vector3()
      const euler = new T.Euler()
      for (let i = lowerStart; i < parts.length; i++) {
        const spec = parts[i]
        const mat = spec.motion && staticPose[spec.motion]
        if (!mat) continue
        const p0 = spec.position ? new T.Vector3(...spec.position) : new T.Vector3()
        const q0 = spec.rotation
          ? new T.Quaternion().setFromEuler(
              new T.Euler(spec.rotation[0] * DEG, spec.rotation[1] * DEG, spec.rotation[2] * DEG, 'XYZ'),
            )
          : new T.Quaternion()
        const m = mat.clone().multiply(new T.Matrix4().compose(p0, q0, new T.Vector3(1, 1, 1)))
        m.decompose(pos, quat, scl)
        euler.setFromQuaternion(quat, 'XYZ')
        spec.position = [pos.x, pos.y, pos.z]
        spec.rotation = [euler.x / DEG, euler.y / DEG, euler.z / DEG]
      }
    }
    // Keep bushR referenced cleanly
    void bushR
    return parts
  }

  // bracket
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
