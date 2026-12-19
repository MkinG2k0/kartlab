import { Vector3 } from 'three'
import type { Project } from '@/entities/project'
import { cloneSelection } from './duplicateSelection'
import type { ProjectSelection } from './projectSelection'

export type ObjectClipboard = {
  source: ProjectSelection
  cut: boolean
  pasted: number
}

export function captureObjectClipboard(project: Project, selected: Set<string>, cut: boolean): ObjectClipboard | undefined {
  const ids = new Set(selected)
  const objects = project.objects ?? []
  // Delete removes a mirrored pair. Save the same pair so Cut cannot silently lose the peer.
  if (cut) {
    for (const item of [...project.parts, ...objects])
      if (selected.has(item.id) && item.mirror) ids.add(item.mirror.peer)
  }
  const parts = project.parts.filter((part) => ids.has(part.id))
  const selectedObjects = objects.filter((object) => ids.has(object.id))
  if (!parts.length && !selectedObjects.length) return
  if (selectedObjects.some((object) => object.sourcePartIds?.some((id) => !ids.has(id)))) {
    throw Error('Выберите также трубы, по которым построен объект')
  }
  const source = structuredClone({
    ...project,
    parts,
    objects: selectedObjects,
    // Snapshot only the geometry and its relevant settings, not the whole scene.
    measurements: undefined,
    customDefs: undefined,
    links: project.links?.filter(({ a, b }) => ids.has(a.id) && ids.has(b.id)),
    pins: project.pins?.filter(({ nodes }) => nodes.some(({ part }) => ids.has(part))),
    joints: project.joints?.filter(({ ids: ruleIds }) => ruleIds?.every((id) => ids.has(id))),
  })
  return {
    source: { project: source, ids, selectedParts: source.parts, selectedObjects: source.objects, objects: source.objects },
    cut,
    pasted: 0,
  }
}

export function pasteObjectClipboard(clipboard: ObjectClipboard, project: Project, inYZPlane: boolean) {
  // First paste of a cut restores position; repeated pastes spread out like duplicates.
  const originalPosition = clipboard.cut && clipboard.pasted === 0
  const distance = 50 * (clipboard.pasted + (clipboard.cut ? 0 : 1))
  const offset = new Vector3(inYZPlane ? 0 : distance, inYZPlane ? distance : 0, 0)
  return cloneSelection(clipboard.source, project, offset, originalPosition ? '' : undefined, true)
}
