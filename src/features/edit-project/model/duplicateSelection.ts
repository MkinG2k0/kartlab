import { Vector3 } from 'three'
import { transform, uid, type Coord, type ObjectLink } from '@/entities/project'
import { transformSceneObjects } from '@/entities/project/catalog'
import type { ProjectSelection } from './projectSelection'

export function duplicateSelection(
  { project: p, ids: sel, selectedParts: selected, selectedObjects: selectedObjs, objects }: ProjectSelection,
  inYZPlane: boolean,
) {
  return cloneSelection(
    { project: p, ids: sel, selectedParts: selected, selectedObjects: selectedObjs, objects },
    { ...p, objects },
    new Vector3(inYZPlane ? 0 : 50, inYZPlane ? 50 : 0, 0),
  )
}

export function cloneSelection(
  { project: source, ids: sel, selectedParts: selected, selectedObjects: selectedObjs }: ProjectSelection,
  target: ProjectSelection['project'],
  offset: Vector3,
  suffix = ' · копия',
  includeConstraints = false,
) {
  const map = new Map<string, string>()
  const groups = { ...target.groups }
  const idMap = new Map([
    ...selected.map((x) => [x.id, uid()] as const),
    ...selectedObjs.map((o) => [o.id, uid()] as const),
  ])
  const mapGroup = (group?: string) => {
    if (!group) return undefined
    if (!suffix && target.groups[group] === source.groups[group] && target.groups[group]) return group
    if (!map.has(group)) {
      const id = uid()
      map.set(group, id)
      groups[id] = (source.groups[group] ?? 'Группа') + suffix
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
      name: x.name + suffix,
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
      name: o.name + suffix,
      mirror,
      ...(sourcePartIds?.length ? { sourcePartIds } : {}),
    }
  })
  const copiedLinks: ObjectLink[] = (source.links ?? [])
    .filter((l) => idMap.has(l.a.id) && idMap.has(l.b.id))
    .map((l) => ({
      id: uid(),
      a: { ...l.a, id: idMap.get(l.a.id)! },
      b: { ...l.b, id: idMap.get(l.b.id)! },
    }))
  const copiedPins = (includeConstraints ? source.pins ?? [] : []).flatMap((pin) => {
    const nodes = pin.nodes.flatMap((node) => {
      const part = idMap.get(node.part)
      return part ? [{ ...node, part }] : []
    })
    return nodes.length >= 2 ? [{ id: uid(), nodes }] : []
  })
  const copiedJoints = (includeConstraints ? source.joints ?? [] : []).flatMap((rule) =>
    rule.ids?.length && rule.ids.every((id) => idMap.has(id))
      ? [{ ...rule, ids: rule.ids.map((id) => idMap.get(id)!) }]
      : [],
  )
  const change = {
    parts: [...target.parts, ...items],
    objects: [...(target.objects ?? []), ...objItems],
    groups,
    ...(copiedLinks.length ? { links: [...(target.links ?? []), ...copiedLinks] } : {}),
    ...(copiedPins.length ? { pins: [...(target.pins ?? []), ...copiedPins] } : {}),
    ...(copiedJoints.length ? { joints: [...(target.joints ?? []), ...copiedJoints] } : {}),
  }
  return { change, ids: new Set(idMap.values()) }
}
