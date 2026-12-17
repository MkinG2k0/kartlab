import * as T from 'three'
import type { AssemblyType, Coord, ObjectCategory, SceneObjectType } from './model'

export type ParamDef = {
  key: string
  label: string
  unit?: string
  min: number
  max: number
  sliderMin?: number
  sliderMax?: number
  step?: number
  integer?: boolean
  hint?: string
}

export type ObjectCatalogEntry = {
  type: SceneObjectType
  category: ObjectCategory
  label: string
  shortDesc: string
  defaultName: string
  defaultColor: string
  defaults: Record<string, number>
  fields: ParamDef[]
}

export type PartMeshSpec = {
  geometry: T.BufferGeometry
  color: string // hex or 'accent'
  position?: Coord
  rotation?: Coord // degrees Euler XYZ
  showEdges?: boolean
  edgeAngle?: number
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
    defaults: {
      length: 320,
      springDiameter: 64,
      wireDiameter: 8,
      coils: 9,
      bodyDiameter: 40,
      rodDiameter: 14,
      eyeDiameter: 26,
      eyeWidth: 24,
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
    ],
  },
  {
    type: 'engine',
    category: 'object',
    label: 'Двигатель',
    shortDesc: 'Картер, цилиндр с рёбрами и вал отбора',
    defaultName: 'Двигатель',
    defaultColor: '#f2543e',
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
  {
    type: 'gearbox',
    category: 'object',
    label: 'Коробка / Вариатор',
    shortDesc: 'Редуктор или вариатор с входным/выходным валом',
    defaultName: 'Коробка',
    defaultColor: '#78b9fa',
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
    defaults: {
      mode: 2,
      reach: 190,
      upperReach: 165,
      pivotWidth: 185,
      armSpacing: 110,
      tubeDiameter: 22,
      shockOffset: 105,
      withHub: 1,
      side: 0,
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
        key: 'side',
        label: 'Сторона (0/1)',
        min: 0,
        max: 1,
        integer: true,
        step: 1,
        hint: '0 = правая (+Y), 1 = левая (−Y)',
      },
    ],
  },
]

export function validateAssemblyParams(type: AssemblyType, p: Record<string, number>): string | null {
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
    if (p.mode === 2 && Math.abs(p.reach - p.upperReach) > p.armSpacing * 1.2)
      return 'Слишком большая разница между верхним и нижним рычагом для заданного разноса'
  }
  return null
}

export function assemblySize(type: AssemblyType, p: Record<string, number>): Coord {
  switch (type) {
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
            : Math.max(p.reach, p.upperReach) + (p.withHub >= 1 ? 58 : 18)
      const h = p.mode === 2 ? p.armSpacing + p.tubeDiameter * 2.5 : p.tubeDiameter * 2.5
      return [Math.max(p.pivotWidth, p.tubeDiameter * 2), maxReach + p.tubeDiameter, h]
    }
  }
}

export function assemblySnapPoints(type: AssemblyType, p: Record<string, number>): { offset: T.Vector3; label: string }[] {
  switch (type) {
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
        pts.push({
          offset: new T.Vector3(-p.baseDepth / 2 - 125, -p.width * 0.14, 52),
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
        { offset: new T.Vector3(0, 0, p.height - p.width * 0.38), label: 'Ось болта' },
        { offset: new T.Vector3(0, 0, 0), label: 'База сварки' },
      ]
    case 'a_arm': {
      const sign = p.side === 1 ? -1 : 1
      if (p.mode === 0) {
        const pts: { offset: T.Vector3; label: string }[] = [
          { offset: new T.Vector3(0, 0, 0), label: 'Ось к раме' },
          { offset: new T.Vector3(0, sign * p.reach, 0), label: 'Внешняя ось' },
        ]
        if (p.shockOffset > 0) {
          pts.push({ offset: new T.Vector3(0, sign * p.shockOffset, p.tubeDiameter * 0.9), label: 'Ухо аморта' })
        }
        return pts
      }
      if (p.mode === 1) {
        return [
          { offset: new T.Vector3(0, 0, 0), label: 'Ось к раме' },
          { offset: new T.Vector3(0, sign * p.upperReach, 0), label: 'Внешняя ось' },
        ]
      }
      const pts: { offset: T.Vector3; label: string }[] = [
        { offset: new T.Vector3(0, 0, 0), label: 'Крепление низ' },
        { offset: new T.Vector3(0, 0, p.armSpacing), label: 'Крепление верх' },
      ]
      if (p.shockOffset > 0) {
        pts.push({ offset: new T.Vector3(0, sign * p.shockOffset, p.tubeDiameter * 0.9), label: 'Ухо аморта' })
      }
      const outerR = (p.tubeDiameter / 2) * 1.18
      const spineLowY = p.reach + outerR + 4
      const spineUpY = p.upperReach + outerR + 4
      const hubOriginY = spineLowY * 0.55 + spineUpY * 0.45
      pts.push({ offset: new T.Vector3(0, sign * hubOriginY, p.armSpacing * 0.45), label: 'Ось кулака' })
      if (p.withHub >= 1) {
        const spindleLen = Math.max(44, Math.abs(p.reach - p.upperReach) * 0.55 + 34)
        pts.push({
          offset: new T.Vector3(0, sign * (hubOriginY + spindleLen), p.armSpacing * 0.45),
          label: 'Ступица 4×110',
        })
      }
      return pts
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

export function buildAssemblyParts(
  type: AssemblyType,
  p: Record<string, number>,
  fine = false,
): PartMeshSpec[] {
  const seg = fine ? 40 : 26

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

    // 2 upper shoulder harness slots (like on the kart seat photo)
    const shoulderDist = p.backHeight * 0.76
    const shPt = spineCurve.getPoint(0.84)
    for (const sy of [-1, 1]) {
      parts.push({
        geometry: new T.BoxGeometry(shellThick + 12, 26, Math.max(54, p.backHeight * 0.11)),
        color: '#17191f',
        position: [shPt.x - shellThick * 0.4, sy * (p.width * 0.2), shPt.z],
        rotation: [0, p.reclineDeg, 0],
        showEdges: true,
        edgeAngle: 35,
      })
    }
    // 2 lap-belt side slots on hip wings
    const lapPt = spineCurve.getPoint(0.42)
    for (const sy of [-1, 1]) {
      parts.push({
        geometry: new T.BoxGeometry(58, shellThick + 12, 22),
        color: '#17191f',
        position: [lapPt.x, sy * (p.width * 0.46), lapPt.z + shoulderDist * 0.08],
        rotation: [0, -15, 0],
        showEdges: true,
        edgeAngle: 35,
      })
    }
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
    // Pivot cross-tube & end brackets
    parts.push({
      geometry: new T.CylinderGeometry(9, 9, p.width * 0.92, seg),
      color: '#6b7588',
      position: [-p.baseDepth * 0.28, 0, 32],
    })
    for (const sy of [-1, 1]) {
      parts.push({
        geometry: new T.BoxGeometry(46, 6, 46),
        color: '#4e5666',
        position: [-p.baseDepth * 0.28, sy * (p.width * 0.44), 26],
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
      const armPivotX = -p.baseDepth * 0.28
      const armPivotZ = 32
      const cx = armPivotX + Math.sin(tiltRad) * (armLen * 0.5)
      const cz = armPivotZ + Math.cos(tiltRad) * (armLen * 0.5)
      parts.push({
        geometry: new T.BoxGeometry(16, 10, armLen),
        color: '#9aa4b5',
        position: [cx, py, cz],
        rotation: [0, p.angleDeg, 0],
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
          armPivotX + Math.sin(tiltRad) * padDist - Math.cos(tiltRad) * 9,
          py,
          armPivotZ + Math.cos(tiltRad) * padDist + Math.sin(tiltRad) * 9,
        ],
        rotation: [0, p.angleDeg, 0],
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
      const rodGeo = new T.CylinderGeometry(4.5, 4.5, 55, 12)
      rodGeo.rotateZ(Math.PI / 2)
      parts.push({
        geometry: rodGeo,
        color: '#7c8596',
        position: [-p.baseDepth * 0.36, brakeY, mcZ],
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

    // Lower triangular A-arm (modes 0 & 2)
    if (mode === 0 || mode === 2) {
      addPivotSleeve(0, 0, 0, p.pivotWidth, pivotR, 'accent')
      for (const sx of [-1, 1]) {
        const leg = tubeBetween([sx * xAttach, 0, 0], [sx * xOuter, sign * p.reach, 0], rTube, seg)
        parts.push({ geometry: leg.geometry, color: 'accent', position: leg.position })
      }
      addPivotSleeve(0, sign * p.reach, 0, outerW, outerR, 'accent')

      if (p.shockOffset > 0) {
        const syOff = Math.min(Math.max(p.shockOffset, rTube * 1.8), p.reach - outerR * 1.4)
        const t = syOff / p.reach
        const xSpan = xAttach * (1 - t) + xOuter * t
        parts.push({
          geometry: cylX(rTube * 0.82, xSpan * 2, seg),
          color: 'accent',
          position: [0, sign * syOff, 0],
        })
        // U-bracket on top of lower arm cross-tube for shock lower eye
        const brBaseZ = rTube * 0.85
        const brGap = 22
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

    // Upper U-arm (modes 1 & 2)
    if (mode === 1 || mode === 2) {
      const zUp = mode === 2 ? p.armSpacing : 0
      const uReach = p.upperReach
      const rUp = rTube * 0.9
      const upOuterW = outerW * 0.92
      addPivotSleeve(0, 0, zUp, p.pivotWidth, pivotR * 0.92, 'accent')

      const uCurve = new T.CatmullRomCurve3([
        new T.Vector3(-xAttach, 0, zUp),
        new T.Vector3(-xAttach * 0.72, sign * (uReach * 0.56), zUp),
        new T.Vector3(-upOuterW * 0.44, sign * (uReach - rUp * 0.25), zUp),
        new T.Vector3(upOuterW * 0.44, sign * (uReach - rUp * 0.25), zUp),
        new T.Vector3(xAttach * 0.72, sign * (uReach * 0.56), zUp),
        new T.Vector3(xAttach, 0, zUp),
      ])
      parts.push({
        geometry: new T.TubeGeometry(uCurve, seg, rUp, Math.max(10, Math.round(seg * 0.55)), false),
        color: 'accent',
      })
      addPivotSleeve(0, sign * uReach, zUp, upOuterW, outerR * 0.92, 'accent')
    }

    // Steering knuckle with upper/lower clevis forks ("рожки"), steering arm & 4x110 hub
    if (mode === 2 && p.withHub >= 1) {
      const lowY = sign * p.reach
      const upY = sign * p.upperReach
      const zUp = p.armSpacing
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
      const armTip: Coord = [68, armOrigin[1] - sign * 16, armOrigin[2]]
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
      const spindleLen = Math.max(44, Math.abs(lowY - upY) * 0.55 + 34)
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
