import {
  addObjectLink,
  driveTarget,
  removeObjectNodeLinks,
  snapAndLinkObjects,
  sprocketNode,
  syncObjectLinks,
  type Coord,
  type ObjectLink,
  type Part,
  type Project,
  type SceneObject,
} from '@/entities/project'
import {
  centers,
  fitShockToEndpoints,
  shockEndpoints,
  syncObjectMirrors,
} from '@/entities/project/catalog'
import { resolveSkidPlateFrame } from '@/entities/project/geometry'

type ScenePick = { kind: 'object' | 'part'; id: string }
type LinkOptions = { keepPosition: boolean; activeNode?: number }
type SceneEdit = Pick<Partial<Project>, 'links' | 'objects'>
type SceneEditResult = { change?: SceneEdit; notice?: string }

function appendMirrorLink(
  links: ObjectLink[],
  source: SceneObject,
  sourceLabel: string,
  picked: ScenePick,
  pickedLabel: string,
  objects: SceneObject[],
  parts: Part[],
) {
  if (!source.mirror) return links
  const from = {
    kind: 'object',
    id: source.mirror.peer,
    node: sourceLabel,
  } as const
  if (picked.kind === 'object') {
    const mirror = objects.find((object) => object.id === picked.id)?.mirror
    return mirror
      ? addObjectLink(links, from, {
          kind: 'object',
          id: mirror.peer,
          node: pickedLabel,
        })
      : links
  }
  const mirror = parts.find((part) => part.id === picked.id)?.mirror
  if (!mirror) return links
  const node =
    pickedLabel === 'Середина'
      ? 'mid'
      : Number(pickedLabel.replace('Узел ', '')) - 1
  return addObjectLink(links, from, { kind: 'part', id: mirror.peer, node })
}

/** Calculate the edit and notice; selection and committing the patch belong to the editor. */
export function linkScenePick(
  scene: Pick<Project, 'parts' | 'links'>,
  objects: SceneObject[],
  source: SceneObject,
  picked: ScenePick,
  options: LinkOptions,
): SceneEditResult {
  const { parts, links } = scene
  if (source.type === 'chain') {
    const wheel = objects.find(
      (o) =>
        o.id === picked.id && (o.type === 'sprocket' || o.type === 'rear_axle'),
    )
    if (!wheel) return { notice: 'Укажите звезду или задний вал' }
    const index =
      options.activeNode ?? (driveTarget(links, source.id, centers[0]) ? 1 : 0)
    if (driveTarget(links, source.id, centers[1 - index])?.id === wheel.id)
      return { notice: 'Выберите другую звезду для второго центра' }
    const node = centers[index]
    const remaining = removeObjectNodeLinks(links, source.id, node)
    return {
      change: {
        links: addObjectLink(
          remaining,
          { kind: 'object', id: source.id, node },
          sprocketNode(wheel),
        ),
      },
    }
  }

  if (options.keepPosition) {
    const res = snapAndLinkObjects(
      source,
      picked.kind,
      picked.id,
      objects,
      parts,
      links,
    )
    if (!res) return { notice: 'Не удалось привязать к выбранному элементу' }
    const mirrored = appendMirrorLink(
      res.links,
      source,
      res.fromLabel,
      picked,
      res.toLabel,
      objects,
      parts,
    )
    return {
      change: { links: mirrored.length ? mirrored : undefined },
      notice: `Закреплено без сдвига: ${source.name} (${res.fromLabel}) ↔ ${res.targetName} (${res.toLabel})`,
    }
  }

  if (source.type === 'shock' && options.activeNode !== undefined) {
    const eyeIdx = options.activeNode === 1 ? 1 : 0
    const eyeLabel = eyeIdx === 0 ? 'Нижн. ухо' : 'Верх. ухо'
    const res = snapAndLinkObjects(
      source,
      picked.kind,
      picked.id,
      objects,
      parts,
      links,
      eyeLabel,
    )
    if (!res)
      return { notice: 'Не удалось привязать ушко к выбранному элементу' }
    const [bot0, top0] = shockEndpoints(source)
    const fitted = fitShockToEndpoints(
      source,
      eyeIdx === 0 ? bot0.clone().add(res.delta) : bot0,
      eyeIdx === 1 ? top0.clone().add(res.delta) : top0,
      (1 - eyeIdx) as 0 | 1,
    )
    const moved = objects.map((o) => (o.id === fitted.id ? fitted : o))
    const mirrored = syncObjectMirrors(moved, new Set([fitted.id]))
    const nextLinks = fitted.mirror
      ? appendMirrorLink(
          removeObjectNodeLinks(res.links, fitted.mirror.peer, eyeLabel),
          fitted,
          eyeLabel,
          picked,
          res.toLabel,
          objects,
          parts,
        )
      : res.links
    return {
      change: { objects: mirrored, links: nextLinks },
      notice: `Привязано: ${source.name} (${eyeLabel}) ↔ ${res.targetName} (${res.toLabel})`,
    }
  }

  const res = snapAndLinkObjects(
    source,
    picked.kind,
    picked.id,
    objects,
    parts,
    links,
  )
  if (!res) return { notice: 'Не удалось привязать к выбранному элементу' }
  const nextPos: Coord = [
    source.pos[0] + res.delta.x,
    source.pos[1] + res.delta.y,
    source.pos[2] + res.delta.z,
  ]
  const moved = objects.map((o) =>
    o.id === source.id ? { ...o, pos: nextPos } : o,
  )
  const mirrored = syncObjectMirrors(moved, new Set([source.id]))
  const synced = syncObjectLinks(
    mirrored,
    objects,
    parts,
    parts,
    res.links,
    new Set([source.id]),
    new Set(),
  )
  return {
    change: { objects: synced, links: res.links },
    notice: `Привязано: ${source.name} (${res.fromLabel}) ↔ ${res.targetName} (${res.toLabel})`,
  }
}

export function toggleSkidPlateBoundary(
  plate: SceneObject,
  partId: string,
  parts: Part[],
  objects: SceneObject[],
) {
  const prevIds = plate.sourcePartIds ?? []
  const nextIds = prevIds.includes(partId)
    ? prevIds.filter((x) => x !== partId)
    : [...prevIds, partId]
  const next: SceneObject = {
    ...plate,
    sourcePartIds: nextIds.length ? nextIds : undefined,
  }
  if (next.sourcePartIds?.length) {
    const frame = resolveSkidPlateFrame(next, parts)
    next.pos = frame.origin
    next.rot = frame.rot
  }
  const partName = parts.find((part) => part.id === partId)?.name ?? ''
  return {
    change: {
      objects: objects.map((object) =>
        object.id === plate.id ? next : object,
      ),
    },
    notice: nextIds.includes(partId)
      ? `Добавлена граница «${partName}» (${nextIds.length})`
      : `Убрана граница «${partName}» (${nextIds.length})`,
  }
}
