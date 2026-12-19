import {
  base,
  type BuiltinObjectType,
  type Coord,
  type CustomObjectDef,
  type CustomParamDef,
  type CustomSnapPoint,
  type CustomSubObject,
  type ParamBinding,
  type ParamBindingTargetProp,
  type Part,
} from '../model/model'
import { rearSwingarmLayout } from './assemblies/rearSwingarm'
import { createSampleSuspensionDef } from './customObjects'
import { getCatalogEntry } from './sceneObjects'

function assembly(id: string, name: string, shortDesc: string, defaultColor: string): CustomObjectDef & { snapPoints: CustomSnapPoint[] } {
  return {
    id: 'preset-' + id,
    name,
    shortDesc,
    defaultColor,
    date: 0,
    items: [],
    parts: [],
    paramDefs: [],
    bindings: [],
    snapPoints: [],
  }
}

function item(
  id: string, name: string, type: BuiltinObjectType, pos: Coord,
  params: Record<string, number> = {}, rot: Coord = [0, 0, 0], color = 'accent',
): CustomSubObject {
  return { id, name, type, pos, rot, params: { ...getCatalogEntry(type).defaults, ...params }, color }
}

const snap = (id: string, label: string, pos: Coord): CustomSnapPoint => ({ id, label, pos })

function tube(id: string, name: string, pts: Coord[], w = 30): Part {
  return { ...base, id, name, pts, w, h: w, color: 'accent' }
}

function number(key: string, label: string, defaultValue: number, min: number, max: number, step = 5, unit = 'мм'): CustomParamDef {
  return { key, label, kind: 'number', defaultValue, min, max, step, unit }
}

function toggle(key: string, label: string): CustomParamDef {
  return { key, label, kind: 'toggle', defaultValue: 1, min: 0, max: 1, integer: true, step: 1 }
}

function bind(
  paramKey: string, targetKind: ParamBinding['targetKind'], targetId: string,
  targetProp: ParamBindingTargetProp, mode: ParamBinding['mode'] = 'set', scale = 1,
): ParamBinding {
  return { id: [paramKey, targetKind, targetId, targetProp].join('-'), paramKey, targetKind, targetId, targetProp, mode, scale }
}

const sides = [['left', 'Левый', -1], ['right', 'Правый', 1]] as const

function rearModule(): CustomObjectDef {
  const d = assembly('rear-drive', 'Задний модуль с мотором', 'Маятник, вал, пара амортизаторов, двигатель и вариатор', '#ffbe18')
  const swing = item('swing', 'Маятник', 'rear_swingarm', [0, 0, 0], {
    length: 580, pivotSpan: 560, rearWidth: 560, axleOffset: 475, dropZ: 0, shockOffset: 370,
  })
  const { axlePosX, axleZ } = rearSwingarmLayout(swing.params)
  const motor = item('motor', 'Двигатель', 'engine', [165, -70, 180])
  const motorShaftZ = motor.pos[2] - motor.params.height * 0.22
  const cvt = item('cvt', 'Вариатор', 'gearbox', [240, 110, motorShaftZ])
  const sprocketPos = cvt.pos[1] + cvt.params.width * 0.425 + cvt.params.shaftLength / 2
  d.items = [
    swing, motor, cvt,
    item('axle', 'Вал со звездой и тормозом', 'rear_axle', [axlePosX, 0, axleZ], { length: 1000, sprocketPos, bearingSpan: 0 }, [0, 0, 0], '#cbd5e1'),
    item('tray', 'Мотоплощадка', 'box', [165, -70, 17], { w: 285, d: 275, h: 8 }, [0, 0, 0], '#475569'),
  ]
  d.snapPoints = [snap('pivot', 'Ось шарнира маятника', [0, 0, 0]), snap('axle', 'Ось заднего вала', [axlePosX, 0, axleZ])]
  d.paramDefs = [number('axleLength', 'Длина заднего вала', 1000, 820, 1300, 10), toggle('wheels', 'Показывать колёса')]
  d.bindings = [bind('axleLength', 'item', 'axle', 'param:length')]
  for (const [side, label, sign] of sides) {
    const shockLength = 310
    const inclination = -26
    const rad = inclination * Math.PI / 180
    const lower: Coord = [370, sign * 280, 31.875]
    const vector: Coord = [shockLength * Math.sin(rad), 0, shockLength * Math.cos(rad)]
    d.items.push(
      item('shock-' + side, label + ' амортизатор', 'shock', [lower[0] + vector[0] / 2, lower[1], lower[2] + vector[2] / 2], { length: shockLength, mounts: 1 }, [0, inclination, 0], '#f97316'),
      item('wheel-' + side, sign < 0 ? 'Левое колесо' : 'Правое колесо', 'wheel', [axlePosX, sign * 500, axleZ], { offset: 0 }, [0, 0, sign < 0 ? 180 : 0], '#cbd5e1'),
    )
    d.snapPoints.push(snap('top-' + side, label + ' верхний шарнир', [lower[0] + vector[0], lower[1], lower[2] + vector[2]]))
    d.bindings.push(
      bind('axleLength', 'item', 'wheel-' + side, 'posY', 'set', sign * 0.5),
      bind('wheels', 'item', 'wheel-' + side, 'visible'),
    )
  }
  return d
}

function frontDampers(): CustomObjectDef {
  const d = assembly('front-dampers', 'Передние амортизаторы с поперечиной', 'Пара койловеров с креплениями; настраиваются разнос и длина', '#3fb9fa')
  d.parts.push(tube('cross', 'Верхняя поперечина', [[0, -235, 320], [0, 235, 320]], 35))
  d.paramDefs = [number('span', 'Разнос амортизаторов', 470, 340, 620), number('length', 'Длина по осям', 300, 240, 380)]
  d.bindings = [
    bind('span', 'part', 'cross', 'pt:0:y', 'set', -0.5),
    bind('span', 'part', 'cross', 'pt:1:y', 'set', 0.5),
    bind('length', 'part', 'cross', 'allPtsZ', 'delta'),
  ]
  for (const [side, label, sign] of sides) {
    const id = 'shock-' + side
    d.items.push(item(id, label + ' амортизатор', 'shock', [0, sign * 235, 150], { length: 300, mounts: 3 }))
    d.snapPoints.push(snap('bottom-' + side, label + ' нижний шарнир', [0, sign * 235, 0]))
    d.bindings.push(
      bind('span', 'item', id, 'posY', 'set', sign * 0.5),
      bind('span', 'snapPoint', 'bottom-' + side, 'posY', 'set', sign * 0.5),
      bind('length', 'item', id, 'param:length'),
      bind('length', 'item', id, 'posZ', 'set', 0.5),
    )
  }
  return d
}

function frontCorner(): CustomObjectDef {
  const d = createSampleSuspensionDef()
  const shockOffset = 'min(reach * 165 / 290, reach - 1.5 * tubeDiameter)'
  // Keep the coilover seated on the lower eye while changing either reach or length.
  const bindings = d.bindings.filter((b) => !(b.targetId === 'shock' && b.targetProp === 'posY'))
  bindings.push(
    { ...bind('reach', 'item', 'lower_arm', 'param:shockOffset', 'expr'), expr: shockOffset },
    { ...bind('reach', 'item', 'shock', 'posY', 'expr'), expr: shockOffset + ' - shockLength * sind(22) / 2' },
    { ...bind('shockLength', 'item', 'shock', 'posZ', 'expr'), expr: '18 + 0.41 * tubeDiameter + shockLength * cosd(22) / 2' },
  )
  return {
    ...d,
    id: 'preset-front-wishbones',
    date: 0,
    name: 'Передняя подвеска на А-рычагах',
    shortDesc: 'Один угол подвески с амортизатором, тормозом и колесом',
    items: d.items.map((it) => {
      const normalized = { ...it, params: { ...getCatalogEntry(it.type).defaults, ...it.params } }
      if (it.id !== 'shock') return normalized
      const angle = 22 * Math.PI / 180
      return { ...normalized, pos: [0, 165 - 155 * Math.sin(angle), 28.25 + 155 * Math.cos(angle)], rot: [22, 0, 0] }
    }),
    bindings: bindings.map((b, i) => ({ ...b, id: 'front-corner-bind-' + i })),
  }
}

function steeringModule(): CustomObjectDef {
  const d = assembly('steering-column', 'Рулевая колонка с опорами', 'Рейка, вал, руль, поперечина и две опоры рейки', '#60a5fa')
  d.items.push(item('rack', 'Рейка с колонкой', 'steering', [0, 0, 32], { rackWidth: 360, wheelDiameter: 300 }))
  d.parts.push(tube('cross', 'Поперечина рейки', [[0, -205, 0], [0, 205, 0]]))
  d.paramDefs = [number('rackWidth', 'Ширина рейки', 360, 280, 500), number('wheelDiameter', 'Диаметр руля', 300, 220, 380)]
  d.bindings = [bind('rackWidth', 'item', 'rack', 'param:rackWidth'), bind('wheelDiameter', 'item', 'rack', 'param:wheelDiameter')]
  for (const [side, label, sign] of sides) {
    d.items.push(item('support-' + side, label + ' упор', 'box', [0, sign * 70, 18], { w: 42, d: 28, h: 12 }, [0, 0, 0], '#94a3b8'))
    d.snapPoints.push(snap('end-' + side, label + ' конец рейки', [0, sign * 180, 32]))
    d.bindings.push(bind('rackWidth', 'snapPoint', 'end-' + side, 'posY', 'set', sign * 0.5))
  }
  return d
}

function pedalModule(): CustomObjectDef {
  const d = assembly('pedal-tray', 'Педальный блок на площадке', 'Газ, тормоз и основание с общими настройками педалей', '#34d399')
  d.items = [
    item('tray', 'Основание', 'box', [18, 0, -18], { w: 230, d: 310, h: 8 }, [0, 0, 0], '#475569'),
    item('gas', 'Педаль газа', 'kart_pedal', [0, 85, 0]),
    item('brake', 'Педаль тормоза', 'kart_pedal', [0, -85, 0], { mirror: 1 }),
  ]
  d.parts.push(tube('cross', 'Поперечина площадки', [[16, -150, -32], [16, 150, -32]], 20))
  d.snapPoints = [snap('gas', 'Ось педали газа', [0, 85, 0]), snap('brake', 'Ось педали тормоза', [0, -85, 0])]
  d.paramDefs = [number('span', 'Разнос педалей', 170, 120, 220), number('height', 'Высота педалей', 175, 130, 220)]
  for (const [id, sign] of [['brake', -1], ['gas', 1]] as const) {
    d.bindings.push(
      bind('span', 'item', id, 'posY', 'set', sign * 0.5),
      bind('span', 'snapPoint', id, 'posY', 'set', sign * 0.5),
      bind('height', 'item', id, 'param:height'),
    )
  }
  return d
}

function seatModule(): CustomObjectDef {
  const d = assembly('seat-cradle', 'Ковш с подрамником', 'Сиденье, продольные салазки и поперечины', '#f87171')
  d.items.push(item('seat', 'Ковш пилота', 'seat', [0, 0, 192], { backHeight: 580 }))
  d.parts = [
    tube('cross-front', 'Передняя поперечина', [[-160, -195, 0], [-160, 195, 0]], 25),
    tube('cross-rear', 'Задняя поперечина', [[160, -195, 0], [160, 195, 0]], 25),
  ]
  d.paramDefs = [number('railSpan', 'Разнос салазок', 230, 160, 310), number('recline', 'Наклон спинки', 18, 5, 35, 1, '°')]
  d.bindings = [bind('recline', 'item', 'seat', 'param:reclineDeg')]
  for (const [side, label, sign] of sides) {
    d.parts.push(tube('rail-' + side, label + ' полоз', [[-175, sign * 115, 20], [175, sign * 115, 20]], 20))
    d.bindings.push(bind('railSpan', 'part', 'rail-' + side, 'allPtsY', 'delta', sign * 0.5))
  }
  d.snapPoints = [snap('base', 'Центр подрамника', [0, 0, 0])]
  return d
}

/** Starter scenes for layout only. No preset is a verified part or a fabrication plan. */
export function createAssemblyPresets(): CustomObjectDef[] {
  return [rearModule(), frontDampers(), frontCorner(), steeringModule(), pedalModule(), seatModule()]
}
