import type { Coord, SceneObject, Symmetry } from '@/entities/project'
import { mirrorSceneObject } from '@/entities/project/catalog'
import { mirrorOrSplitParts } from '@/entities/project/geometry'
import type { ProjectSelection } from './projectSelection'

export function reflectedSelection(
  { project: p, selectedParts: selected, selectedObjects: selectedObjs, objects }: ProjectSelection,
  symmetry: Symmetry,
) {
  const partRes = mirrorOrSplitParts(
    p.parts,
    new Set(selected.map((x) => x.id)),
    symmetry.axis,
    symmetry.origin,
    { pins: p.pins, links: p.links, objects, joints: p.joints },
  )
  const baseObjects = partRes.objects ?? objects
  const objTwins: SceneObject[] = []
  const objUpdates = new Map<string, SceneObject>()
  for (const o of selectedObjs) {
    const twin = mirrorSceneObject(o, symmetry.axis, symmetry.origin)
    if (!twin) continue
    if (!o.mirror) {
      const origin: Coord = [...symmetry.origin]
      objUpdates.set(o.id, {
        ...o,
        mirror: { peer: twin.id, axis: symmetry.axis, origin },
      })
      twin.mirror = { peer: o.id, axis: symmetry.axis, origin }
    }
    objTwins.push(twin)
  }
  if (!partRes.twins.length && !objTwins.length) return
  const change = {
    parts: partRes.parts,
    objects: [...baseObjects.map((o) => objUpdates.get(o.id) ?? o), ...objTwins],
    ...(partRes.splitCount ? { pins: partRes.pins, links: partRes.links, joints: partRes.joints } : {}),
  }
  const onlySplits =
    partRes.splitCount > 0 && partRes.twins.length === partRes.splitPrimaries.length && !objTwins.length
  return {
    change,
    ids: new Set([
      ...(onlySplits ? partRes.splitPrimaries.map((x) => x.id) : partRes.twins.map((x) => x.id)),
      ...objTwins.map((o) => o.id),
    ]),
    split: partRes.splitCount > 0,
  }
}

export function detachedMirrors({
  project: p,
  selectedParts: selected,
  selectedObjects: selectedObjs,
  objects,
}: ProjectSelection) {
  const toUnlink = new Set<string>()
  for (const x of selected) {
    if (x.mirror) {
      toUnlink.add(x.id)
      toUnlink.add(x.mirror.peer)
    }
  }
  const toUnlinkObjs = new Set<string>()
  for (const o of selectedObjs) {
    if (o.mirror) {
      toUnlinkObjs.add(o.id)
      toUnlinkObjs.add(o.mirror.peer)
    }
  }
  if (!toUnlink.size && !toUnlinkObjs.size) return
  return {
    parts: p.parts.map((x) => (toUnlink.has(x.id) ? { ...x, mirror: undefined } : x)),
    objects: objects.map((o) => (toUnlinkObjs.has(o.id) ? { ...o, mirror: undefined } : o)),
  }
}
