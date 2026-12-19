import { Vector3 } from 'three'
import { transform, uid, type Coord, type ObjectLink } from '@/entities/project'
import { transformSceneObjects } from '@/entities/project/catalog'
import type { ProjectSelection } from './projectSelection'

export function duplicateSelection(
  { project: p, ids: sel, selectedParts: selected, selectedObjects: selectedObjs, objects }: ProjectSelection,
  inYZPlane: boolean,
) {
  const map = new Map<string, string>(),
    groups = { ...p.groups }
  const offset = new Vector3(inYZPlane ? 0 : 50, inYZPlane ? 50 : 0, 0)
  const idMap = new Map([
    ...selected.map((x) => [x.id, uid()] as const),
    ...selectedObjs.map((o) => [o.id, uid()] as const),
  ])
  const mapGroup = (group?: string) => {
    if (!group) return undefined
    if (!map.has(group)) {
      const id = uid()
      map.set(group, id)
      groups[id] = groups[group] + ' · копия'
    }
    return map.get(group)
  }
  const items = transform(selected, sel, offset).map((x) => {
    const group = mapGroup(x.group)
    let mirror = x.mirror
    if (mirror && sel.has(mirror.peer)) {
      const origin: Coord = [...mirror.origin]
      origin[mirror.axis] += offset.getComponent(mirror.axis)
      mirror = { ...mirror, peer: idMap.get(mirror.peer)!, origin }
    } else {
      mirror = undefined
    }
    return {
      ...x,
      id: idMap.get(x.id)!,
      group,
      name: x.name + ' · копия',
      mirror,
    }
  })
  const objItems = transformSceneObjects(selectedObjs, sel, offset, new Vector3()).map((o) => {
    const group = mapGroup(o.group)
    let mirror = o.mirror
    if (mirror && sel.has(mirror.peer)) {
      const origin: Coord = [...mirror.origin]
      origin[mirror.axis] += offset.getComponent(mirror.axis)
      mirror = { ...mirror, peer: idMap.get(mirror.peer)!, origin }
    } else {
      mirror = undefined
    }
    const sourcePartIds = o.sourcePartIds?.map((pid) => idMap.get(pid) ?? pid)
    return {
      ...o,
      id: idMap.get(o.id)!,
      group,
      name: o.name + ' · копия',
      mirror,
      ...(sourcePartIds?.length ? { sourcePartIds } : {}),
    }
  })
  const copiedLinks: ObjectLink[] = (p.links ?? [])
    .filter((l) => idMap.has(l.a.id) && idMap.has(l.b.id))
    .map((l) => ({
      id: uid(),
      a: { ...l.a, id: idMap.get(l.a.id)! },
      b: { ...l.b, id: idMap.get(l.b.id)! },
    }))
  const change = {
    parts: [...p.parts, ...items],
    objects: [...objects, ...objItems],
    groups,
    ...(copiedLinks.length ? { links: [...(p.links ?? []), ...copiedLinks] } : {}),
  }
  return {
    change,
    ids: new Set([...items.map((x) => x.id), ...objItems.map((o) => o.id)]),
  }
}
