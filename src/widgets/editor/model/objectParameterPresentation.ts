import type { SceneObjectType } from '@/entities/project'

type GroupDefinition = {
  id: string
  title: string
  keys: string[]
}

const primary = (...keys: string[]): GroupDefinition => ({ id: 'main', title: 'Основное', keys })
const groups: Partial<Record<SceneObjectType, GroupDefinition[]>> = {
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
}

export type ParameterIdentity = { key: string; label: string }

function normalize(value: string) {
  return value.toLowerCase().replaceAll('ё', 'е').replaceAll('ø', ' диаметр ').trim()
}

export function presentParameterGroups<T extends ParameterIdentity>(
  type: SceneObjectType,
  fields: T[],
  query: string,
) {
  const definitions = groups[type]
  if (!definitions) return null // Unconfigured types keep their original, flat presentation.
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
        const text = normalize([group.title, field.label, field.key, aliases[field.key] ?? ''].join(' '))
        return words.every((word) => text.includes(word))
      }),
    }))
    .filter((group) => group.fields.length)
}
