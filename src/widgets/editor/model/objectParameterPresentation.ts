import type { SceneObjectType } from '@/entities/project'
import { plateHoleSlots } from '@/entities/project/catalog'

type GroupDefinition = {
  id: string
  title: string
  keys: string[]
}

const primary = (...keys: string[]): GroupDefinition => ({ id: 'main', title: 'Основное', keys })
const group = (id: string, title: string, ...keys: string[]): GroupDefinition => ({ id, title, keys })

const groups: Record<Exclude<SceneObjectType, 'custom'>, GroupDefinition[]> = {
  box: [primary('w', 'd', 'h')],
  cylinder: [
    primary('diameter', 'height'),
    group('bore', 'Отверстие', 'innerDiameter'),
    group('detail', 'Детализация', 'segments'),
  ],
  torus: [
    primary('outerDiameter', 'tubeDiameter'),
    group('detail', 'Детализация', 'radialSegments', 'tubularSegments'),
  ],
  sphere: [primary('diameter'), group('detail', 'Детализация', 'segments')],
  cone: [primary('bottomDiameter', 'topDiameter', 'height'), group('detail', 'Детализация', 'segments')],
  capsule: [primary('diameter', 'length'), group('detail', 'Детализация', 'segments')],
  prism: [primary('sides', 'diameter', 'height'), group('bore', 'Отверстие', 'innerDiameter')],
  plate: [
    primary('w', 'd', 'thickness'),
    group('shape', 'Форма и отверстие', 'cornerRadius', 'holeDiameter'),
    ...plateHoleSlots.map((i) => group(
      'hole' + i, 'Монтажное отверстие ' + i, `hole${i}Diameter`, `hole${i}X`, `hole${i}Y`,
    )),
  ],
  wheel: [
    primary('diameter', 'width'),
    group('rim', 'Диск и ступица', 'rimDiameter', 'hubDiameter', 'offset', 'bolts'),
  ],
  engine: [
    primary('length', 'width', 'height'),
    group('shaft', 'Выходной вал', 'shaftDiameter', 'shaftLength'),
    group('cylinder', 'Цилиндр', 'cylinderTilt'),
  ],
  gearbox: [
    primary('length', 'width', 'height'),
    group('shafts', 'Валы', 'centerDistance', 'shaftDiameter', 'shaftLength'),
  ],
  fuel_tank: [
    primary('length', 'width', 'height'),
    group('shape', 'Форма бака', 'cornerRadius'),
    group('cap', 'Горловина', 'capDiameter', 'capHeight'),
  ],
  steering: [
    primary('rackWidth', 'wheelDiameter'),
    group('column', 'Рулевая колонка', 'shaftLength', 'columnAngle', 'shaftDiameter'),
  ],
  cv_joint: [
    primary('jointDiameter', 'jointLength'),
    group('shaft', 'Вал и угол', 'shaftDiameter', 'shaftLength', 'articulationDeg'),
  ],
  seat: [primary('width', 'depth', 'thickness'), group('back', 'Спинка', 'backHeight', 'reclineDeg')],
  pedals: [
    primary('pedalsCount', 'width', 'baseDepth'),
    group('levers', 'Рычаги', 'pedalHeight', 'angleDeg'),
    group('brake', 'Тормозной цилиндр', 'masterCyl'),
  ],
  brake: [
    primary('discDiameter', 'discThickness'),
    group('hub', 'Посадка на ступицу', 'boreDiameter'),
    group('caliper', 'Суппорт', 'caliperSize', 'caliperAngle'),
  ],
  battery: [
    primary('length', 'width', 'height'),
    group('hardware', 'Клеммы и крепление', 'terminalHeight', 'holdDown'),
  ],
  light: [primary('style', 'width', 'height', 'depth'), group('mount', 'Крепление', 'mountHeight')],
  bracket: [primary('width', 'height', 'thickness'), group('mount', 'Крепление', 'holeDiameter', 'gap')],
  a_arm: [
    primary('mode', 'side', 'reach', 'upperReach', 'pivotWidth'),
    group('geometry', 'Геометрия рычагов', 'armSpacing', 'armAngle', 'tubeDiameter'),
    group('shock', 'Амортизатор', 'shockOffset'),
    group('hub', 'Ступица и кулак', 'withHub', 'hubLength', 'knuckleHeight', 'knuckleDeltaY'),
    group('mount', 'Крепления к раме', 'frameMounts', 'mountDepth', 'upperMountDepth', 'upperMountOffsetX', 'upperMountOffsetY'),
  ],
  skid_plate: [
    primary('thickness', 'w', 'd', 'cornerRadius'),
    group('mount', 'Посадка и отступы', 'margin', 'mount', 'normalOffset'),
    group('ribs', 'Рифление', 'ribStyle', 'ribHeight', 'ribPitch'),
  ],
  rear_axle: [
    primary('length', 'shaftDiameter'),
    group('drive', 'Ведомая звезда', 'sprocketPos', 'sprocketDiameter', 'sprocketTeeth', 'sprocketThickness'),
    group('brake', 'Тормоз', 'brakePos', 'discDiameter', 'discThickness', 'caliperSize', 'caliperAngle'),
    group('bearings', 'Подшипники', 'bearingSpan', 'bearingAngle'),
  ],
  rear_swingarm: [
    primary('length', 'pivotSpan', 'rearWidth', 'tubeSize', 'dropZ', 'frontChamferDeg'),
    group(
      'bushings',
      'Втулки и крепления к раме',
      'bushingInset',
      'bushingDiameter',
      'bushingLength',
      'frameMounts',
      'mountDepth',
    ),
    group('shock', 'Амортизатор и поперечины', 'shockOffset', 'extraCrossOffset', 'rearClose', 'trussStyle'),
    group('axle', 'Ось и подшипники', 'axleOffset', 'bearingDrop', 'bearingDiameter'),
  ],
  pivot_bushing: [
    primary('bushingDiameter', 'bushingLength', 'boltDiameter', 'sleeveWall'),
    group('mount', 'Крепление втулки', 'mountStyle', 'mountDepth', 'earThickness'),
    group(
      'mate',
      'Ответная деталь',
      'mateStyle',
      'mateHeight',
      'mateWidth',
      'mateThickness',
      'mateOffset',
      'mateAngle',
    ),
  ],
  kart_pedal: [
    primary('mirror', 'height', 'angleDeg', 'offsetY'),
    group('pedal', 'Площадка и рычаг', 'padWidth', 'padHeight', 'armWidth', 'thickness'),
    group('mount', 'Ось и пружина', 'boltDiameter', 'boltLength', 'withSpring'),
  ],
  shock: [
    primary('length'),
    { id: 'body', title: 'Корпус и шток', keys: ['bodyDiameter', 'rodDiameter'] },
    { id: 'spring', title: 'Пружина', keys: ['springDiameter', 'wireDiameter', 'coils'] },
    { id: 'mounts', title: 'Крепления', keys: ['eyeDiameter', 'eyeWidth', 'mounts'] },
  ],
  sprocket: [
    primary('teeth', 'pitch', 'thickness', 'phase'),
    { id: 'hub', title: 'Посадка и ступица', keys: ['boreDiameter', 'hubDiameter', 'hubWidth'] },
    { id: 'holes', title: 'Крепёжные отверстия', keys: ['holes', 'boltCircle', 'holeDiameter'] },
  ],
  chain: [
    primary('length', 'centerDistance', 'diameterA', 'diameterB', 'pitch'),
    {
      id: 'link',
      title: 'Размеры звена',
      keys: ['innerWidth', 'thickness', 'plateHeight', 'rollerDiameter', 'pinDiameter'],
    },
  ],
}

const aliases: Record<string, string> = {
  length: 'расстояние',
  centerDistance: 'между осями расстояние',
  wireDiameter: 'проволока сечение',
  coils: 'число витков',
  eyeWidth: 'проушина',
  eyeDiameter: 'проушина',
  mounts: 'ушки крепеж',
  teeth: 'зубья количество',
  phase: 'фаза угол',
  boltCircle: 'разболтовка pcd',
  boreDiameter: 'вал отверстие',
  innerWidth: 'внутренняя ширина',
  innerDiameter: 'внутренний диаметр отверстие',
  rimDiameter: 'обод диск',
  offset: 'offset вылет ет',
  withSpring: 'возвратная пружина',
  shaftLength: 'вал длина вылет',
  holeDiameter: 'крепёж отверстие сверление',
}

export type ParameterIdentity = {
  key: string
  label: string
  kind?: 'number' | 'toggle' | 'choice'
  options?: readonly { label: string }[]
}

function normalize(value: string) {
  return value.toLowerCase().replaceAll('ё', 'е').replaceAll('ø', ' диаметр ').trim()
}

export function presentParameterGroups<T extends ParameterIdentity>(
  type: SceneObjectType,
  fields: T[],
  query: string,
) {
  const isSetting = (field: T) => field.kind === 'toggle' || field.kind === 'choice'
  const definitions =
    type === 'custom'
      ? [
          primary(...fields.filter((field) => !isSetting(field)).map((field) => field.key)),
          group('options', 'Переключатели и варианты', ...fields.filter(isSetting).map((field) => field.key)),
        ]
      : groups[type]
  const byKey = new Map(fields.map((field) => [field.key, field]))
  const ordered = definitions.map(({ id, title, keys }) => {
    const members: T[] = []
    for (const key of keys) {
      const field = byKey.get(key)
      if (field) {
        members.push(field)
        byKey.delete(key)
      }
    }
    return { id, title, fields: members }
  })
  // New catalog fields must stay reachable even before they receive a presentation group.
  if (byKey.size) ordered.push({ id: 'other', title: 'Другие параметры', fields: [...byKey.values()] })
  const words = normalize(query).split(/\s+/).filter(Boolean)
  return ordered
    .map((group) => ({
      ...group,
      fields: group.fields.filter((field) => {
        const text = normalize(
          [
            group.title,
            field.label,
            field.key,
            field.key.replace(/([a-z0-9])([A-Z])/g, '$1 $2'),
            aliases[field.key] ?? '',
            ...(field.options ?? []).map((option) => option.label),
          ].join(' '),
        )
        return words.every((word) => text.includes(word))
      }),
    }))
    .filter((group) => group.fields.length)
}
