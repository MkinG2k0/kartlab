import {
  anchorIndices,
  base,
  bindNodesAt,
  coincidentNodes,
  empty,
  mirrorPart,
  pinAt,
  rolledUp,
  sanitizePins,
  uid,
  type Coord,
  type Part,
  type PinGroup,
  type Project,
  type RouteKind,
  type SceneObjectType,
} from './model'
import { smoothKnot } from './pen'
import { autoBindObjectLinks } from './objectLinks'
import { getRoutePreset, routeProfile } from './routes'
import { createSceneObject, mirrorSceneObject } from './sceneObjects'
import { resolveSkidPlateFrame } from './skidPlate'

type FrameOpts = {
  w?: number
  h?: number
  t?: number
  round?: boolean
  color?: string
  rollDeg?: number
  mirror?: boolean
}

type ContourOpts = FrameOpts & {
  closed?: boolean
  smoothIndices?: number[]
}

type ObjectOpts = {
  pos?: Coord
  rot?: Coord
  params?: Record<string, number>
  color?: string
  opacity?: number
  mirror?: boolean
  sourcePartNames?: string[]
}

function createBuilder(projectName: string) {
  const p = empty(projectName)
  p.objects = []
  p.joints = [{ mode: 'auto', gap: 0, caps: false }]

  let groupId = ''
  const groupsByName = new Map<string, string>()

  function section(name: string) {
    const existing = groupsByName.get(name)
    if (existing) {
      groupId = existing
      return
    }
    groupId = uid()
    groupsByName.set(name, groupId)
    p.groups[groupId] = name
  }

  function pushPart(part: Part, opts: { rollDeg?: number; mirror?: boolean } = {}) {
    if (opts.rollDeg) {
      part.up = rolledUp({ ...part, up: undefined }, opts.rollDeg)
    }
    p.parts.push(part)
    if (opts.mirror) {
      const twin = mirrorPart(part, 1, [0, 0, 0])
      if (twin) {
        part.mirror = { peer: twin.id, axis: 1, origin: [0, 0, 0] }
        twin.mirror = { peer: part.id, axis: 1, origin: [0, 0, 0] }
        p.parts.push(twin)
      }
    }
  }

  function line(name: string, start: Coord, end: Coord, opts: FrameOpts = {}) {
    const round = opts.round ?? false
    const w = opts.w ?? base.w
    const h = round ? w : (opts.h ?? w)
    const part: Part = {
      ...base,
      id: uid(),
      name,
      group: groupId || undefined,
      round,
      w,
      h,
      t: opts.t ?? base.t,
      color: opts.color ?? base.color,
      pts: [start, end],
    }
    pushPart(part, opts)
  }

  function bezierPart(name: string, start: Coord, c1: Coord, c2: Coord, end: Coord, opts: FrameOpts = {}) {
    const round = opts.round ?? true
    const w = opts.w ?? base.w
    const h = round ? w : (opts.h ?? w)
    const part: Part = {
      ...base,
      id: uid(),
      name,
      group: groupId || undefined,
      round,
      w,
      h,
      t: opts.t ?? base.t,
      color: opts.color ?? base.color,
      pts: [start, c1, c2, end],
    }
    pushPart(part, opts)
  }

  function contour(name: string, pts: Coord[], opts: ContourOpts = {}) {
    const round = opts.round ?? false
    const w = opts.w ?? base.w
    const h = round ? w : (opts.h ?? w)
    const knots = pts.map(() => ({}))
    const part: Part = {
      ...base,
      id: uid(),
      name,
      group: groupId || undefined,
      round,
      w,
      h,
      t: opts.t ?? base.t,
      color: opts.color ?? base.color,
      pts,
      knots,
      closed: opts.closed || undefined,
    }
    if (opts.smoothIndices?.length) {
      part.knots = knots.map((k, idx) => (opts.smoothIndices!.includes(idx) ? smoothKnot(part, idx) : k))
    }
    pushPart(part, opts)
  }

  function route(
    name: string,
    kind: RouteKind,
    pts: Coord[],
    opts: { w?: number; color?: string; smoothIndices?: number[]; mirror?: boolean } = {},
  ) {
    const preset = getRoutePreset(kind)
    const prof = routeProfile(kind, opts.w ?? preset.defaultDiameter, opts.color ?? preset.defaultColor)
    const knots = pts.map(() => ({}))
    const part: Part = {
      ...prof,
      id: uid(),
      name,
      group: groupId || undefined,
      route: kind,
      pts,
      knots,
    }
    if (opts.smoothIndices?.length) {
      part.knots = knots.map((k, idx) => (opts.smoothIndices!.includes(idx) ? smoothKnot(part, idx) : k))
    }
    pushPart(part, { mirror: opts.mirror })
  }

  function object(type: SceneObjectType, name: string, opts: ObjectOpts = {}) {
    const objs = p.objects!
    const sourcePartIds = opts.sourcePartNames?.length
      ? opts.sourcePartNames
          .map((pn) => p.parts.find((pt) => pt.name === pn)?.id)
          .filter((id): id is string => Boolean(id))
      : undefined
    const obj = createSceneObject(type, objs, {
      name,
      pos: opts.pos,
      rot: opts.rot,
      params: opts.params,
      color: opts.color,
      opacity: opts.opacity,
      group: groupId || undefined,
      sourcePartIds: sourcePartIds?.length ? sourcePartIds : undefined,
    })
    if (obj.type === 'skid_plate' && obj.sourcePartIds?.length) {
      const fr = resolveSkidPlateFrame(obj, p.parts)
      obj.pos = fr.origin
      obj.rot = fr.rot
    }
    objs.push(obj)
    if (opts.mirror && !obj.sourcePartIds?.length) {
      const twin = mirrorSceneObject(obj, 1, [0, 0, 0])
      if (twin) {
        obj.mirror = { peer: twin.id, axis: 1, origin: [0, 0, 0] }
        twin.mirror = { peer: obj.id, axis: 1, origin: [0, 0, 0] }
        objs.push(twin)
      }
    }
  }

  function finish(pinTolerance = 1.0): Project {
    let curParts = p.parts
    let curPins: PinGroup[] = []
    for (const candidate of curParts) {
      const live = curParts.find((x) => x.id === candidate.id)
      if (!live || live.hidden) continue
      for (const idx of anchorIndices(live)) {
        const found = coincidentNodes(curParts, live.pts[idx], pinTolerance)
        if (found.length < 2) continue
        const existingGroup = pinAt(curPins, live.id, idx)
        if (
          existingGroup &&
          found.every((f) => existingGroup.nodes.some((n) => n.part === f.part && n.index === f.index))
        ) {
          continue
        }
        const res = bindNodesAt(curParts, curPins, live.id, idx, pinTolerance)
        if (res.count >= 2) {
          curParts = res.parts
          curPins = res.pins
        }
      }
    }
    p.parts = curParts
    const cleanPins = sanitizePins(curParts, curPins)
    if (cleanPins.length) p.pins = cleanPins
    const linkRes = autoBindObjectLinks(p.objects ?? [], curParts, undefined, 60)
    if (linkRes.links.length) p.links = linkRes.links
    return p
  }

  return { section, line, bezier: bezierPart, contour, route, object, finish }
}

function buildArachnid(): Project {
  const b = createBuilder('Arachnid 01')

  b.section('Основание')
  b.contour(
    'Контур основания',
    [
      [-960, -165, 180],
      [-960, 165, 180],
      [-680, 165, 180],
      [-150, 340, 180],
      [380, 340, 180],
      [520, 240, 180],
      [920, 240, 180],
      [920, -240, 180],
      [520, -240, 180],
      [380, -340, 180],
      [-150, -340, 180],
      [-680, -165, 180],
    ],
    { closed: true, w: 30, h: 30, t: 2, round: false, color: '#ffbe18' },
  )
  b.line('Поперечина передняя', [-680, -165, 180], [-680, 165, 180], { w: 30, color: '#ffbe18' })
  b.line('Поперечина педальная', [-150, -340, 180], [-150, 340, 180], { w: 30, color: '#ffbe18' })
  b.line('Поперечина за сиденьем', [380, -340, 180], [380, 340, 180], { w: 30, color: '#ffbe18' })
  b.line('Поперечина моторная передняя', [520, -240, 180], [520, 240, 180], { w: 30, color: '#ffbe18' })
  b.line('Поперечина подмоторная', [720, -240, 180], [720, 240, 180], { w: 30, color: '#ffbe18' })
  b.line('Салазка сиденья', [-150, 110, 180], [380, 110, 180], { w: 30, color: '#ffbe18', mirror: true })
  b.object('skid_plate', 'Защитная пластина днища', {
    sourcePartNames: ['Контур основания'],
    params: {
      thickness: 3,
      margin: 5,
      mount: -1,
      normalOffset: 0,
      cornerRadius: 12,
      ribStyle: 1,
      ribHeight: 1.5,
      ribPitch: 48,
    },
    color: '#8f9bb0',
  })
  b.object('plate', 'Плита двигателя', {
    pos: [655, 0, 196],
    params: { w: 270, d: 440, thickness: 5, cornerRadius: 14, holeDiameter: 0 },
    color: '#c7d0de',
  })

  b.section('Каркас и дуга')
  b.contour(
    'Верхний пояс борта',
    [
      [-960, 165, 290],
      [-820, 165, 480],
      [-520, 215, 440],
      [-150, 340, 340],
      [380, 340, 340],
      [440, 310, 620],
    ],
    { w: 40, h: 25, t: 2, round: false, rollDeg: 15, color: '#ffbe18', smoothIndices: [1, 2, 3, 4], mirror: true },
  )
  b.line('Носовая стойка', [-960, 165, 180], [-960, 165, 290], { w: 30, color: '#ffbe18', mirror: true })
  b.line('Опора верхнего рычага', [-960, 165, 290], [-731.333, 165, 290], { w: 30, color: '#ffbe18', mirror: true })
  b.line('Стойка башни амортизатора', [-680, 165, 180], [-820, 165, 480], { w: 30, color: '#ffbe18', mirror: true })
  b.line('Стойка кокпита передняя', [-150, 340, 180], [-150, 340, 340], { w: 30, color: '#ffbe18', mirror: true })
  b.line('Стойка кокпита задняя', [380, 340, 180], [380, 340, 340], { w: 30, color: '#ffbe18', mirror: true })
  b.line('Стойка дуги безопасности', [520, 240, 180], [440, 310, 620], { w: 30, color: '#ffbe18', mirror: true })
  b.line('Верхняя носовая балка', [-960, -165, 290], [-960, 165, 290], { w: 30, color: '#ffbe18' })
  b.line('Перемычка башен амортизаторов', [-820, -165, 480], [-820, 165, 480], {
    w: 32,
    t: 2.5,
    round: true,
    color: '#f2543e',
  })
  b.line('Распорка рулевой колонки', [-520, -215, 440], [-520, 215, 440], {
    w: 28,
    t: 2,
    round: true,
    color: '#57627a',
  })
  b.contour(
    'Главная дуга безопасности',
    [
      [440, -310, 620],
      [480, -210, 960],
      [480, 210, 960],
      [440, 310, 620],
    ],
    { w: 32, t: 2.5, round: true, color: '#f2543e', smoothIndices: [1, 2] },
  )
  b.line('Поперечина ремней безопасности', [440, -310, 620], [440, 310, 620], {
    w: 28,
    t: 2,
    round: true,
    color: '#f2543e',
  })
  b.line('Задний раскос дуги', [480, 210, 960], [920, 240, 180], {
    w: 28,
    t: 2,
    round: true,
    color: '#f2543e',
    mirror: true,
  })
  b.line('Передний подкос дуги', [480, 210, 960], [-150, 340, 340], {
    w: 28,
    t: 2,
    round: true,
    color: '#f2543e',
    mirror: true,
  })
  b.bezier('Передний бампер (Безье)', [-960, -165, 290], [-1120, -130, 210], [-1120, 130, 210], [-960, 165, 290], {
    w: 28,
    t: 2,
    round: true,
    color: '#57627a',
  })
  b.contour(
    'Задний защитный отбойник',
    [
      [920, -240, 180],
      [970, -200, 420],
      [970, 200, 420],
      [920, 240, 180],
    ],
    { w: 28, t: 2, round: true, color: '#57627a', smoothIndices: [1, 2] },
  )

  b.section('Подвеска и колёса')
  b.object('a_arm', 'Передний рычаг подвески', {
    pos: [-820, 165, 180],
    params: {
      mode: 2,
      reach: 200,
      upperReach: 175,
      pivotWidth: 190,
      armSpacing: 110,
      tubeDiameter: 22,
      shockOffset: 115,
      withHub: 1,
      side: 0,
    },
    color: '#3a4250',
    mirror: true,
  })
  b.object('bracket', 'Кронштейн амортизатора верхний', {
    pos: [-820, 165, 466],
    rot: [180, 0, 90],
    params: { width: 46, height: 54, thickness: 5, holeDiameter: 12, gap: 26 },
    color: '#c7d0de',
    mirror: true,
  })
  b.object('shock', 'Передний амортизатор', {
    pos: [-820, 222.5, 314.6],
    rot: [26.6, 0, 90],
    params: {
      length: 258,
      springDiameter: 62,
      wireDiameter: 8,
      coils: 8,
      bodyDiameter: 38,
      rodDiameter: 14,
      eyeDiameter: 24,
      eyeWidth: 24,
    },
    color: '#f2543e',
    mirror: true,
  })
  b.object('wheel', 'Переднее колесо', {
    pos: [-820, 445, 230],
    params: { diameter: 460, width: 180, rimDiameter: 190, hubDiameter: 90, offset: -26, bolts: 4 },
    color: '#ffbe18',
    mirror: true,
  })
  b.object('brake', 'Передний тормоз', {
    pos: [-820, 388, 229.5],
    params: { discDiameter: 190, discThickness: 6, boreDiameter: 46, caliperSize: 56, caliperAngle: 135 },
    color: '#f2543e',
    mirror: true,
  })
  b.object('rear_axle', 'Задний вал', {
    pos: [880, 0, 240],
    params: {
      length: 920,
      shaftDiameter: 28,
      sprocketPos: 165,
      sprocketDiameter: 170,
      sprocketTeeth: 42,
      sprocketThickness: 6,
      brakePos: -180,
      discDiameter: 160,
      discThickness: 6,
      caliperSize: 52,
      caliperAngle: 45,
      bearingSpan: 0,
    },
    color: '#f2543e',
  })
  b.object('bracket', 'Опора подшипника оси', {
    pos: [880, 240, 195],
    params: { width: 56, height: 66, thickness: 6, holeDiameter: 28, gap: 0 },
    color: '#c7d0de',
    mirror: true,
  })
  b.object('wheel', 'Заднее колесо', {
    pos: [880, 460, 240],
    params: { diameter: 480, width: 220, rimDiameter: 200, hubDiameter: 100, offset: 0, bolts: 4 },
    color: '#ffbe18',
    mirror: true,
  })

  b.section('Кокпит и управление')
  b.object('seat', 'Сиденье пилота', {
    pos: [120, 0, 370],
    params: { width: 400, depth: 420, backHeight: 560, reclineDeg: 18, thickness: 56 },
    color: '#57627a',
  })
  b.object('pedals', 'Педальный узел', {
    pos: [-650, 0, 195],
    params: { pedalsCount: 2, width: 220, pedalHeight: 210, baseDepth: 150, angleDeg: 22, masterCyl: 1 },
    color: '#ffbe18',
  })
  b.object('steering', 'Рулевое управление', {
    pos: [-780, 0, 270],
    params: { rackWidth: 340, shaftLength: 520, wheelDiameter: 280, columnAngle: 26, shaftDiameter: 18 },
    color: '#ffbe18',
  })
  b.object('light', 'Передняя фара', {
    pos: [-960, 110, 305],
    rot: [0, 0, 180],
    params: { style: 0, width: 95, height: 95, depth: 68, mountHeight: 24 },
    color: '#ffbe18',
    mirror: true,
  })

  b.section('Силовая установка')
  b.object('engine', 'Двигатель', {
    pos: [680, -35, 354],
    params: { length: 310, width: 290, height: 310, shaftDiameter: 20, shaftLength: 65, cylinderTilt: 25 },
    color: '#f2543e',
  })
  b.object('gearbox', 'Вариатор CVT', {
    pos: [750, 164, 286],
    params: { length: 240, width: 130, height: 160, centerDistance: 140, shaftDiameter: 20, shaftLength: 55 },
    color: '#78b9fa',
  })
  b.object('fuel_tank', 'Топливный бак', {
    pos: [570, 0, 695],
    params: { length: 250, width: 220, height: 150, cornerRadius: 24, capDiameter: 48, capHeight: 26 },
    color: '#44d0a6',
  })
  b.object('battery', 'Аккумулятор', {
    pos: [490, -170, 195],
    params: { length: 190, width: 125, height: 165, terminalHeight: 20, holdDown: 1 },
    color: '#78b9fa',
  })

  b.section('Магистрали и электрика')
  b.route(
    'Тормозной шланг задний',
    'brake_hose',
    [
      [-838, -48.4, 247],
      [-400, -310, 200],
      [400, -310, 200],
      [940.1, -180, 300.1],
    ],
    { w: 10, color: '#c7d0de', smoothIndices: [1, 2] },
  )
  b.route(
    'Топливный шланг',
    'fuel_hose',
    [
      [570, 0, 620],
      [600, -60, 520],
      [680, -100, 420],
    ],
    { w: 12, color: '#ffbe18', smoothIndices: [1] },
  )
  b.route(
    'Трос газа',
    'cable',
    [
      [-580, 50, 240],
      [-100, 140, 205],
      [450, 140, 210],
      [680, -120, 390],
    ],
    { w: 7, color: '#44d0a6', smoothIndices: [1, 2] },
  )
  b.route(
    'Питание фар (провод)',
    'wire',
    [
      [425.4, -135, 380],
      [-150, -310, 320],
      [-750, -165, 340],
      [-922.6, -110, 376.5],
    ],
    { w: 5, color: '#f2543e', smoothIndices: [1, 2] },
  )

  return b.finish()
}

function buildSprintKart(): Project {
  const b = createBuilder('Sprint Kart')

  b.section('Рама (шасси)')
  b.contour(
    'Главный лонжерон шасси',
    [
      [-680, 160, 60],
      [-540, 290, 60],
      [-260, 210, 60],
      [200, 250, 60],
      [520, 250, 60],
    ],
    { w: 32, t: 2, round: true, color: '#78b9fa', smoothIndices: [1, 2, 3], mirror: true },
  )
  b.bezier('Перемычка носовая (Безье)', [-680, -160, 60], [-760, -90, 60], [-760, 90, 60], [-680, 160, 60], {
    w: 32,
    t: 2,
    round: true,
    color: '#78b9fa',
  })
  b.line('Поперечина передняя', [-540, -290, 60], [-540, 290, 60], { w: 32, t: 2, round: true, color: '#78b9fa' })
  b.line('Поперечина талии', [-260, -210, 60], [-260, 210, 60], { w: 32, t: 2, round: true, color: '#78b9fa' })
  b.line('Поперечина средняя', [200, -250, 60], [200, 250, 60], { w: 32, t: 2, round: true, color: '#78b9fa' })
  b.line('Поперечина задняя', [520, -250, 60], [520, 250, 60], { w: 32, t: 2, round: true, color: '#78b9fa' })
  b.contour(
    'Стойка рулевой колонки',
    [
      [-260, -210, 60],
      [-260, -80, 340],
      [-260, 80, 340],
      [-260, 210, 60],
    ],
    { w: 25, t: 1.5, round: true, color: '#78b9fa', smoothIndices: [1, 2] },
  )
  b.contour(
    'Подкос сиденья',
    [
      [200, 250, 60],
      [310, 175, 280],
      [520, 250, 60],
    ],
    { w: 22, t: 1.5, round: true, color: '#78b9fa', smoothIndices: [1], mirror: true },
  )
  b.object('plate', 'Пол шасси', {
    pos: [-240, 0, 42],
    params: { w: 580, d: 340, thickness: 4, cornerRadius: 22, holeDiameter: 0 },
    color: '#57627a',
    opacity: 0.9,
  })

  b.section('Боковая защита и бамперы')
  b.contour(
    'Боковая защита (нерф-бар)',
    [
      [-260, 210, 60],
      [-230, 445, 95],
      [200, 445, 95],
      [200, 250, 60],
    ],
    { w: 25, t: 1.5, round: true, color: '#c7d0de', smoothIndices: [1, 2], mirror: true },
  )
  b.contour(
    'Передний отбойник',
    [
      [-680, -160, 60],
      [-745, -140, 190],
      [-745, 140, 190],
      [-680, 160, 60],
    ],
    { w: 25, t: 1.5, round: true, color: '#57627a', smoothIndices: [1, 2] },
  )
  b.contour(
    'Задний отбойник (замкнутый)',
    [
      [620, -440, 100],
      [620, 440, 100],
      [690, 440, 240],
      [690, -440, 240],
    ],
    { closed: true, w: 25, t: 1.5, round: true, color: '#57627a', smoothIndices: [0, 1, 2, 3] },
  )
  b.line('Кронштейн заднего отбойника', [520, 250, 60], [620, 250, 100], {
    w: 25,
    t: 1.5,
    round: true,
    color: '#57627a',
    mirror: true,
  })

  b.section('Ходовая и колёса')
  b.object('wheel', 'Переднее колесо', {
    pos: [-540, 425, 130],
    params: { diameter: 260, width: 130, rimDiameter: 130, hubDiameter: 65, offset: -12, bolts: 3 },
    color: '#78b9fa',
    mirror: true,
  })
  b.object('wheel', 'Заднее колесо', {
    pos: [520, 470, 140],
    params: { diameter: 280, width: 195, rimDiameter: 140, hubDiameter: 75, offset: 0, bolts: 3 },
    color: '#78b9fa',
    mirror: true,
  })
  b.object('rear_axle', 'Задний вал', {
    pos: [520, 0, 140],
    params: {
      length: 920,
      shaftDiameter: 40,
      sprocketPos: 185,
      sprocketDiameter: 170,
      sprocketTeeth: 40,
      sprocketThickness: 6,
      brakePos: -140,
      discDiameter: 165,
      discThickness: 6,
      caliperSize: 50,
      caliperAngle: 45,
      bearingSpan: 0,
    },
    color: '#f2543e',
  })
  b.object('cylinder', 'Поворотный кулак (втулка)', {
    pos: [-540, 305, 95],
    params: { diameter: 32, height: 75, innerDiameter: 18, segments: 32 },
    color: '#c7d0de',
    mirror: true,
  })
  b.object('torus', 'Защита звёздочки и цепи', {
    pos: [520, 335, 140],
    rot: [90, 0, 0],
    params: { outerDiameter: 165, tubeDiameter: 14, radialSegments: 16, tubularSegments: 40 },
    color: '#ffbe18',
  })
  b.object('prism', 'Шестигранный фиксатор оси', {
    pos: [520, 365, 140],
    rot: [90, 0, 0],
    params: { sides: 6, diameter: 60, height: 24, innerDiameter: 40 },
    color: '#ffbe18',
    mirror: true,
  })
  b.object('bracket', 'Кронштейн подшипника оси', {
    pos: [520, 250, 76],
    params: { width: 56, height: 85, thickness: 6, holeDiameter: 40, gap: 0 },
    color: '#c7d0de',
    mirror: true,
  })

  b.section('Кокпит и управление')
  b.object('seat', 'Ковш пилота', {
    pos: [90, 0, 228],
    params: { width: 370, depth: 390, backHeight: 480, reclineDeg: 28, thickness: 40 },
    color: '#57627a',
  })
  b.object('pedals', 'Педальный узел', {
    pos: [-550, 0, 76],
    params: { pedalsCount: 2, width: 200, pedalHeight: 185, baseDepth: 140, angleDeg: 24, masterCyl: 1 },
    color: '#ffbe18',
  })
  b.object('steering', 'Рулевое управление', {
    pos: [-520, 0, 135],
    params: { rackWidth: 260, shaftLength: 390, wheelDiameter: 290, columnAngle: 36, shaftDiameter: 18 },
    color: '#ffbe18',
  })

  b.section('Силовая установка')
  b.object('plate', 'Плита двигателя', {
    pos: [270, 250, 78],
    params: { w: 215, d: 180, thickness: 6, cornerRadius: 10, holeDiameter: 0 },
    color: '#c7d0de',
  })
  b.object('engine', 'Двигатель 2-тактный', {
    pos: [270, 250, 192],
    params: { length: 230, width: 190, height: 220, shaftDiameter: 20, shaftLength: 45, cylinderTilt: 20 },
    color: '#f2543e',
  })
  b.object('fuel_tank', 'Топливный бак', {
    pos: [-340, 0, 141],
    params: { length: 200, width: 150, height: 125, cornerRadius: 20, capDiameter: 44, capHeight: 24 },
    color: '#44d0a6',
  })
  b.object('battery', 'Аккумулятор (стартер)', {
    pos: [240, -270, 76],
    params: { length: 165, width: 110, height: 145, terminalHeight: 18, holdDown: 1 },
    color: '#78b9fa',
  })

  b.section('Магистрали и охлаждение')
  b.route(
    'Тормозной шланг задний',
    'brake_hose',
    [
      [-733, -44, 128],
      [-400, -210, 78],
      [200, -220, 78],
      [581.3, -140, 201.3],
    ],
    { w: 8, color: '#c7d0de', smoothIndices: [1, 2] },
  )
  b.route(
    'Топливный шланг',
    'fuel_hose',
    [
      [-340, 0, 78.5],
      [-150, 200, 72],
      [100, 240, 95],
      [270, 150, 195],
    ],
    { w: 10, color: '#ffbe18', smoothIndices: [1, 2] },
  )
  b.route(
    'Шланг охлаждения ОЖ',
    'coolant_hose',
    [
      [60, -360, 140],
      [320, -330, 175],
      [380, 0, 210],
      [300, 250, 240],
    ],
    { w: 22, color: '#78b9fa', smoothIndices: [1, 2] },
  )
  b.route(
    'Трос газа',
    'cable',
    [
      [-490, 45, 105],
      [-210, 165, 78],
      [80, 215, 82],
      [270, 165, 175],
    ],
    { w: 6, color: '#44d0a6', smoothIndices: [1, 2] },
  )
  b.route(
    'Провод зажигания и стартера',
    'wire',
    [
      [183.9, -239.2, 239],
      [290, -220, 160],
      [330, 0, 120],
      [270, 120, 160],
    ],
    { w: 5, color: '#f2543e', smoothIndices: [1, 2] },
  )

  return b.finish()
}

function buildCrossBuggy(): Project {
  const b = createBuilder('Cross Buggy')

  b.section('Каркас безопасности')
  b.contour(
    'Главная дуга каркаса',
    [
      [-880, 175, 510],
      [-520, 250, 620],
      [-120, 290, 1130],
      [440, 290, 1130],
      [520, 330, 640],
      [520, 330, 200],
    ],
    { w: 38, t: 2.5, round: true, color: '#f2543e', smoothIndices: [1, 2, 3, 4], mirror: true },
  )
  b.line('Носовая стойка передняя', [-1010, 175, 200], [-1010, 175, 325], {
    w: 32,
    t: 2,
    round: true,
    color: '#f2543e',
    mirror: true,
  })
  b.line('Опора верхнего переднего рычага', [-1010, 175, 325], [-760.65, 175, 325], {
    w: 32,
    t: 2,
    round: true,
    color: '#f2543e',
    mirror: true,
  })
  b.line('Стойка передней башни аморта', [-680, 175, 200], [-880, 175, 510], {
    w: 32,
    t: 2,
    round: true,
    color: '#f2543e',
    mirror: true,
  })
  b.line('Носовая верхняя поперечина', [-1010, -175, 325], [-1010, 175, 325], {
    w: 32,
    t: 2,
    round: true,
    color: '#f2543e',
  })
  b.line('Перемычка передних башен', [-880, -175, 510], [-880, 175, 510], {
    w: 38,
    t: 2.5,
    round: true,
    color: '#f2543e',
  })
  b.line('Поперечина торпедо', [-520, -250, 620], [-520, 250, 620], { w: 32, t: 2, round: true, color: '#f2543e' })
  b.line('Передняя поперечина крыши', [-120, -290, 1130], [-120, 290, 1130], {
    w: 38,
    t: 2.5,
    round: true,
    color: '#f2543e',
  })
  b.line('Задняя поперечина крыши', [440, -290, 1130], [440, 290, 1130], {
    w: 38,
    t: 2.5,
    round: true,
    color: '#f2543e',
  })
  b.line('V-раскос крыши', [-120, 290, 1130], [440, 0, 1130], {
    w: 28,
    t: 2,
    round: true,
    color: '#f2543e',
    mirror: true,
  })
  b.line('Поперечина ремней безопасности', [520, -330, 640], [520, 330, 640], {
    w: 32,
    t: 2,
    round: true,
    color: '#f2543e',
  })
  b.line('Диагональ дуги безопасности', [520, -330, 640], [440, 290, 1130], {
    w: 28,
    t: 2,
    round: true,
    color: '#f2543e',
  })
  b.line('Передняя стойка порога', [-520, 250, 620], [-520, 250, 360], {
    w: 32,
    t: 2,
    round: true,
    color: '#f2543e',
    mirror: true,
  })
  b.line('Раскос передней стойки', [-520, 250, 360], [-680, 175, 200], {
    w: 32,
    t: 2,
    round: true,
    color: '#f2543e',
    mirror: true,
  })
  b.line('Средняя стойка порога', [-160, 360, 360], [-160, 360, 200], {
    w: 32,
    t: 2,
    round: true,
    color: '#f2543e',
    mirror: true,
  })
  b.line('Боковая защита двери', [520, 330, 640], [-160, 360, 360], {
    w: 28,
    t: 2,
    round: true,
    color: '#f2543e',
    mirror: true,
  })
  b.contour(
    'Задняя башня подвески (арка)',
    [
      [740, -195, 200],
      [940, -195, 580],
      [940, 195, 580],
      [740, 195, 200],
    ],
    { w: 32, t: 2, round: true, color: '#f2543e' },
  )
  b.line('Задняя угловая стойка', [1080, 195, 200], [1080, 195, 340], {
    w: 32,
    t: 2,
    round: true,
    color: '#f2543e',
    mirror: true,
  })
  b.line('Опора верхнего заднего рычага', [1080, 195, 340], [813.68, 195, 340], {
    w: 32,
    t: 2,
    round: true,
    color: '#f2543e',
    mirror: true,
  })
  b.line('Верхний задний подкос крыши', [440, 290, 1130], [940, 195, 580], {
    w: 32,
    t: 2,
    round: true,
    color: '#f2543e',
    mirror: true,
  })
  b.line('Средний задний раскос', [520, 330, 640], [940, 195, 580], {
    w: 28,
    t: 2,
    round: true,
    color: '#f2543e',
    mirror: true,
  })

  b.section('Шасси и основание')
  b.contour(
    'Рама основания (замкнутая)',
    [
      [-1010, -175, 200],
      [-1010, 175, 200],
      [-680, 175, 200],
      [-160, 360, 200],
      [520, 330, 200],
      [740, 195, 200],
      [1080, 195, 200],
      [1080, -195, 200],
      [740, -195, 200],
      [520, -330, 200],
      [-160, -360, 200],
      [-680, -175, 200],
    ],
    { closed: true, w: 40, h: 25, t: 2, round: false, color: '#57627a' },
  )
  b.contour(
    'Боковой порог (развёрнутый 40×25)',
    [
      [-520, 250, 360],
      [-160, 360, 360],
      [520, 330, 360],
    ],
    { w: 40, h: 25, t: 2, round: false, rollDeg: 30, color: '#57627a', mirror: true },
  )
  b.line('Поперечина передней оси', [-680, -175, 200], [-680, 175, 200], {
    w: 40,
    h: 25,
    t: 2,
    round: false,
    color: '#57627a',
  })
  b.line('Поперечина кокпита передняя', [-160, -360, 200], [-160, 360, 200], {
    w: 40,
    h: 25,
    t: 2,
    round: false,
    color: '#57627a',
  })
  b.line('Поперечина кокпита задняя', [520, -330, 200], [520, 330, 200], {
    w: 40,
    h: 25,
    t: 2,
    round: false,
    color: '#57627a',
  })
  b.line('Поперечина моторного отсека', [740, -195, 200], [740, 195, 200], {
    w: 40,
    h: 25,
    t: 2,
    round: false,
    color: '#57627a',
  })
  b.line('Салазка сиденья', [-160, 115, 200], [520, 115, 200], {
    w: 30,
    h: 30,
    t: 2,
    round: false,
    color: '#57627a',
    mirror: true,
  })

  b.section('Защита и обвес')
  b.contour(
    'Передний силовой бампер',
    [
      [-1010, -175, 200],
      [-1140, -155, 330],
      [-1140, 155, 330],
      [-1010, 175, 200],
    ],
    { w: 32, t: 2, round: true, color: '#57627a', smoothIndices: [1, 2] },
  )
  b.contour(
    'Задний силовой бампер',
    [
      [1080, -195, 200],
      [1170, -165, 350],
      [1170, 165, 350],
      [1080, 195, 200],
    ],
    { w: 32, t: 2, round: true, color: '#57627a', smoothIndices: [1, 2] },
  )
  b.object('light', 'LED-балка на крыше', {
    pos: [-120, 0, 1149],
    rot: [0, 0, 180],
    params: { style: 2, width: 440, height: 64, depth: 65, mountHeight: 24 },
    color: '#ffbe18',
  })
  b.object('light', 'Фара бамперная (прямоуг.)', {
    pos: [-1140, 95, 346],
    rot: [0, 0, 180],
    params: { style: 1, width: 110, height: 68, depth: 65, mountHeight: 22 },
    color: '#ffbe18',
    mirror: true,
  })
  b.object('skid_plate', 'Защитная пластина днища', {
    sourcePartNames: ['Рама основания (замкнутая)'],
    params: {
      thickness: 4,
      margin: 4,
      mount: -1,
      normalOffset: 0,
      cornerRadius: 10,
      ribStyle: 2,
      ribHeight: 2,
      ribPitch: 55,
    },
    color: '#57627a',
  })
  b.object('plate', 'Защита днища передняя', {
    pos: [-1040, 0, 235],
    rot: [0, -32, 0],
    params: { w: 260, d: 280, thickness: 5, cornerRadius: 16, holeDiameter: 0 },
    color: '#c7d0de',
    opacity: 0.9,
  })
  b.object('plate', 'Моторный щит (перегородка)', {
    pos: [515, 0, 420],
    rot: [0, 90, 0],
    params: { w: 380, d: 540, thickness: 5, cornerRadius: 20, holeDiameter: 0 },
    color: '#57627a',
    opacity: 0.72,
  })

  b.section('Подвеска и привод')
  b.object('a_arm', 'Передний рычаг подвески', {
    pos: [-880, 175, 200],
    params: {
      mode: 2,
      reach: 225,
      upperReach: 200,
      pivotWidth: 210,
      armSpacing: 125,
      tubeDiameter: 22,
      shockOffset: 125,
      withHub: 1,
      side: 0,
    },
    color: '#3a4250',
    mirror: true,
  })
  b.object('bracket', 'Кронштейн переднего аморта верхний', {
    pos: [-880, 175, 493],
    rot: [180, 0, 90],
    params: { width: 48, height: 56, thickness: 5, holeDiameter: 12, gap: 26 },
    color: '#c7d0de',
    mirror: true,
  })
  b.object('shock', 'Передний амортизатор', {
    pos: [-880, 237.5, 337.5],
    rot: [28, 0, 90],
    params: {
      length: 267,
      springDiameter: 64,
      wireDiameter: 8,
      coils: 9,
      bodyDiameter: 40,
      rodDiameter: 14,
      eyeDiameter: 24,
      eyeWidth: 24,
    },
    color: '#ffbe18',
    mirror: true,
  })
  b.object('wheel', 'Переднее колесо', {
    pos: [-880, 486, 256],
    params: { diameter: 512, width: 195, rimDiameter: 210, hubDiameter: 100, offset: -32, bolts: 4 },
    color: '#f2543e',
    mirror: true,
  })
  b.object('brake', 'Передний тормоз', {
    pos: [-880, 422, 256.3],
    params: { discDiameter: 205, discThickness: 6, boreDiameter: 48, caliperSize: 56, caliperAngle: 135 },
    color: '#f2543e',
    mirror: true,
  })
  b.object('a_arm', 'Задний рычаг IRS', {
    pos: [940, 195, 200],
    params: {
      mode: 2,
      reach: 235,
      upperReach: 210,
      pivotWidth: 220,
      armSpacing: 145,
      tubeDiameter: 24,
      shockOffset: 135,
      withHub: 0,
      side: 0,
    },
    color: '#3a4250',
    mirror: true,
  })
  b.object('bracket', 'Кронштейн заднего аморта верхний', {
    pos: [940, 195, 566],
    rot: [180, 0, 90],
    params: { width: 48, height: 56, thickness: 5, holeDiameter: 12, gap: 26 },
    color: '#c7d0de',
    mirror: true,
  })
  b.object('shock', 'Задний амортизатор', {
    pos: [940, 262.5, 374.9],
    rot: [23.8, 0, 90],
    params: {
      length: 335,
      springDiameter: 68,
      wireDiameter: 8.5,
      coils: 10,
      bodyDiameter: 42,
      rodDiameter: 16,
      eyeDiameter: 26,
      eyeWidth: 24,
    },
    color: '#ffbe18',
    mirror: true,
  })
  b.object('wheel', 'Заднее колесо', {
    pos: [940, 505, 267],
    params: { diameter: 534, width: 240, rimDiameter: 225, hubDiameter: 110, offset: -35, bolts: 4 },
    color: '#f2543e',
    mirror: true,
  })
  b.object('brake', 'Задний тормоз', {
    pos: [940, 445, 265.3],
    params: { discDiameter: 220, discThickness: 6, boreDiameter: 50, caliperSize: 60, caliperAngle: 45 },
    color: '#f2543e',
    mirror: true,
  })
  b.object('cv_joint', 'Приводной вал со ШРУС', {
    pos: [940, 256, 265],
    params: { jointDiameter: 82, jointLength: 85, shaftDiameter: 26, shaftLength: 360, articulationDeg: 4 },
    color: '#a68afc',
    mirror: true,
  })

  b.section('Силовая установка')
  b.object('gearbox', 'Редуктор задней оси', {
    pos: [940, 0, 265],
    params: { length: 210, width: 150, height: 165, centerDistance: 0, shaftDiameter: 22, shaftLength: 35 },
    color: '#78b9fa',
  })
  b.object('engine', 'Двигатель (4-тактный)', {
    pos: [690, 0, 355],
    params: { length: 310, width: 290, height: 310, shaftDiameter: 22, shaftLength: 55, cylinderTilt: 25 },
    color: '#f2543e',
  })
  b.object('fuel_tank', 'Топливный бак', {
    pos: [610, 0, 720],
    params: { length: 260, width: 220, height: 155, cornerRadius: 24, capDiameter: 50, capHeight: 28 },
    color: '#44d0a6',
  })
  b.object('battery', 'Аккумулятор (бортовая сеть)', {
    pos: [550, -230, 213],
    params: { length: 185, width: 125, height: 165, terminalHeight: 20, holdDown: 1 },
    color: '#78b9fa',
  })
  b.object('box', 'Радиатор охлаждения', {
    pos: [540, 0, 940],
    rot: [0, 18, 0],
    params: { w: 60, d: 340, h: 220 },
    color: '#78b9fa',
  })
  b.object('cone', 'Мегафон глушителя (конус)', {
    pos: [940, -140, 495],
    rot: [0, 78, 0],
    params: { bottomDiameter: 40, topDiameter: 88, height: 220, segments: 32 },
    color: '#c7d0de',
  })

  b.section('Кокпит и управление')
  b.object('seat', 'Ковш раллийный', {
    pos: [140, 0, 395],
    params: { width: 410, depth: 430, backHeight: 580, reclineDeg: 18, thickness: 60 },
    color: '#57627a',
  })
  b.object('pedals', 'Педальный узел (3 педали)', {
    pos: [-660, 0, 212],
    params: { pedalsCount: 3, width: 255, pedalHeight: 215, baseDepth: 155, angleDeg: 22, masterCyl: 1 },
    color: '#ffbe18',
  })
  b.object('steering', 'Рулевая колонка и рейка', {
    pos: [-770, 0, 310],
    params: { rackWidth: 360, shaftLength: 560, wheelDiameter: 290, columnAngle: 28, shaftDiameter: 18 },
    color: '#ffbe18',
  })
  b.object('capsule', 'Огнетушитель', {
    pos: [240, 265, 290],
    rot: [0, 65, 0],
    params: { diameter: 90, length: 290, segments: 24 },
    color: '#f2543e',
  })
  b.object('cylinder', 'Рычаг КПП (стойка)', {
    pos: [-145, 235, 335],
    rot: [0, 12, 0],
    params: { diameter: 14, height: 250, innerDiameter: 0, segments: 16 },
    color: '#c7d0de',
  })
  b.object('sphere', 'Рукоятка секвентальной КПП', {
    pos: [-120, 235, 465],
    params: { diameter: 46, segments: 24 },
    color: '#ffbe18',
  })

  b.section('Магистрали и жгуты')
  b.route(
    'Передний тормозной шланг',
    'brake_hose',
    [
      [-850.5, 0, 264],
      [-880, 190, 260],
      [-955.1, 422, 331.4],
    ],
    { w: 10, color: '#c7d0de', smoothIndices: [1], mirror: true },
  )
  b.route(
    'Задний тормозной шланг',
    'brake_hose',
    [
      [-850.5, 0, 264],
      [-400, -330, 225],
      [520, -300, 225],
      [1020.6, -445, 345.9],
    ],
    { w: 10, color: '#c7d0de', smoothIndices: [1, 2] },
  )
  b.route(
    'Жгут проводки к люстре',
    'harness',
    [
      [487.1, -195, 398],
      [200, -310, 230],
      [-490, -245, 620],
      [-150, -280, 1110],
      [-84.2, 0, 1205],
    ],
    { w: 14, color: '#57627a', smoothIndices: [1, 2, 3] },
  )
  b.route(
    'Патрубок охлаждения радиатора',
    'coolant_hose',
    [
      [540, 120, 880],
      [640, 130, 620],
      [690, 80, 440],
    ],
    { w: 28, color: '#78b9fa', smoothIndices: [1] },
  )
  b.route(
    'Топливный шланг',
    'fuel_hose',
    [
      [610, 0, 642.5],
      [640, -70, 540],
      [690, -100, 440],
    ],
    { w: 12, color: '#ffbe18', smoothIndices: [1] },
  )
  b.route(
    'Трос газа и сцепления',
    'cable',
    [
      [-580, 60, 250],
      [-120, 160, 215],
      [520, 160, 220],
      [690, -110, 400],
    ],
    { w: 7, color: '#44d0a6', smoothIndices: [1, 2] },
  )
  b.route(
    'Провод передних фар',
    'wire',
    [
      [-520, 240, 580],
      [-850, 175, 360],
      [-1104.2, 95, 402],
    ],
    { w: 5, color: '#f2543e', smoothIndices: [1], mirror: true },
  )

  return b.finish()
}

export const templates: Project[] = [buildArachnid(), buildSprintKart(), buildCrossBuggy()]
