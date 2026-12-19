import { fmt, spec, type Part, type SceneObject } from '@/entities/project'
import { getCatalogEntry, getRoutePreset } from '@/entities/project/catalog'

export const objectSections = [
  ['primitive', 'Примитивы'],
  ['object', 'Объекты'],
  ['custom', 'Свои объекты'],
] as const

const routeSection = 'Магистрали'
const categoryNames = new Map<string, string>(objectSections)

function normalize(value: string) {
  return value
    .normalize('NFC')
    .toLowerCase()
    .replaceAll('ё', 'е')
    .replace(/[ø⌀]/g, 'ø')
    .replace(/(\d)\s*[xх×*]\s*(?=\d)/g, '$1×')
    .replace(/(\d)[.](?=\d)/g, '$1,')
    .trim()
}

export const partTreeSearchWords = (query: string) => normalize(query).split(/\s+/).filter(Boolean)

export function findTreeMatches(
  parts: Part[],
  objects: SceneObject[],
  groups: Record<string, string>,
  words: string[],
) {
  const partIds = new Set<string>()
  const objectIds = new Set<string>()
  const matches = (fields: (string | undefined)[]) => {
    const index = normalize(fields.join(' '))
    return words.every((word) => index.includes(word))
  }
  for (const part of parts) {
    const route = part.route ? getRoutePreset(part.route) : undefined
    const type = part.knots ? 'Перо контур' : part.pts.length === 4 ? 'Кривая Безье' : 'Линия'
    const profile = route
      ? routeSection
      : part.round
        ? 'Круглая труба круглый профиль диаметр'
        : part.w === part.h
          ? 'Квадратная труба квадратный профиль'
          : 'Прямоугольная труба прямоугольный профиль'
    if (
      matches([
        part.name,
        part.id,
        type,
        profile,
        route ? 'Ø' + fmt(part.w) : spec(part),
        route?.label,
        part.route,
        part.group ? groups[part.group] : undefined,
      ])
    )
      partIds.add(part.id)
  }
  for (const object of objects) {
    const entry = getCatalogEntry(object.type, object.customId)
    if (
      matches([
        object.name,
        object.id,
        object.type,
        object.customId,
        entry.label,
        object.group ? groups[object.group] : categoryNames.get(object.category),
      ])
    )
      objectIds.add(object.id)
  }
  return { partIds, objectIds }
}
