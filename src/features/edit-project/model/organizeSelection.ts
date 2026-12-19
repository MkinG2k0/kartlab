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

type VisibilityContext = Pick<ProjectSelection, 'project' | 'objects'>

export function visibilityTargets({ project, objects }: VisibilityContext, ids: ReadonlySet<string>) {
  const resolved = new Set(ids)
  function includePeers<T extends { id: string; mirror?: { peer: string } }>(items: readonly T[]) {
    const byId = new Map(items.map((item) => [item.id, item]))
    for (const id of ids) {
      const peer = byId.get(id)?.mirror?.peer
      if (peer && byId.get(peer)?.mirror?.peer === id) resolved.add(peer)
    }
  }
  includePeers(project.parts)
  includePeers(objects)
  return resolved
}

export function changeVisibility(context: VisibilityContext, ids: ReadonlySet<string>, hidden: boolean) {
  const resolved = visibilityTargets(context, ids)
  const set = <T extends { id: string; hidden?: boolean }>(item: T): T =>
    resolved.has(item.id) && Boolean(item.hidden) !== hidden ? { ...item, hidden: hidden || undefined } : item
  return { parts: context.project.parts.map(set), objects: context.objects.map(set) }
}

export function revealAll({ project, objects }: ProjectSelection) {
  if (!project.parts.some((x) => x.hidden) && !objects.some((o) => o.hidden)) return
  return {
    parts: project.parts.map((x) => (x.hidden ? { ...x, hidden: undefined } : x)),
    objects: objects.map((o) => (o.hidden ? { ...o, hidden: undefined } : o)),
  }
}
