import { uid } from '@/entities/project'
import { sanitizeObjectSourceParts } from '@/entities/project/geometry'
import type { ProjectSelection } from './projectSelection'

export function withoutSelection({
  project: p,
  ids: sel,
  selectedParts: selected,
  selectedObjects: selectedObjs,
  objects,
}: ProjectSelection) {
  const toDelete = new Set(sel)
  for (const x of selected) if (x.mirror) toDelete.add(x.mirror.peer)
  for (const o of selectedObjs) if (o.mirror) toDelete.add(o.mirror.peer)
  const nextParts = p.parts.filter((x) => !toDelete.has(x.id))
  return {
    parts: nextParts,
    objects: sanitizeObjectSourceParts(
      objects.filter((o) => !toDelete.has(o.id)),
      nextParts,
    ),
  }
}

export function groupSelection({ project, ids, objects }: ProjectSelection, name?: string) {
  const group = name === undefined ? undefined : uid()
  return {
    ...(group && name !== undefined ? { groups: { ...project.groups, [group]: name } } : {}),
    parts: project.parts.map((x) => (ids.has(x.id) ? { ...x, group } : x)),
    objects: objects.map((o) => (ids.has(o.id) ? { ...o, group } : o)),
  }
}

export function changeVisibility({ project, objects }: ProjectSelection, ids: Set<string>, hidden: boolean) {
  return {
    parts: project.parts.map((x) => (ids.has(x.id) ? { ...x, hidden } : x)),
    objects: objects.map((o) => (ids.has(o.id) ? { ...o, hidden } : o)),
  }
}

export function revealAll({ project, objects }: ProjectSelection) {
  if (!project.parts.some((x) => x.hidden) && !objects.some((o) => o.hidden)) return
  return {
    parts: project.parts.map((x) => (x.hidden ? { ...x, hidden: undefined } : x)),
    objects: objects.map((o) => (o.hidden ? { ...o, hidden: undefined } : o)),
  }
}
