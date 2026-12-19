import { getCustomObjectDef } from '../catalog/customObjectRegistry'
import type { CustomObjectDef, ObjectLink, ObjectLinkNode, Project, SceneObject } from './model'

// Keep the fallback origin disjoint from any user-supplied template point ID.
// Namespacing also allows existing template IDs to remain completely unchanged.
export const CUSTOM_ORIGIN_SNAP_ID = 'origin'
const pointPrefix = 'point:'
const centerLabel = 'Центр'

export const customPointSnapId = (id: string) => pointPrefix + id
export const isCustomSnapId = (value: unknown): value is string =>
  typeof value === 'string' && (value === CUSTOM_ORIGIN_SNAP_ID || value.startsWith(pointPrefix))

export function stabilizeObjectLinkNode(
  node: ObjectLinkNode,
  object: SceneObject | undefined,
  getDefinition = getCustomObjectDef,
): ObjectLinkNode {
  if (node?.kind !== 'object' || object?.type !== 'custom' ||
      node.snapId !== undefined || typeof node.node !== 'string') return node
  const def = getDefinition(object.customId)
  if (!def) return node
  // Use the definition, not the visible snap list: a conditional point may be
  // temporarily hidden. A defined "Центр" takes precedence for legacy links.
  const point = Array.isArray(def.snapPoints) && def.snapPoints.find((p) => p?.label === node.node && typeof p.id === 'string')
  if (point) return { ...node, snapId: customPointSnapId(point.id) }
  return node.node === centerLabel ? { ...node, snapId: CUSTOM_ORIGIN_SNAP_ID } : node
}

export function projectWithStableSnapLinks(
  project: Project,
  getDefinition: (id?: string) => CustomObjectDef | undefined = getCustomObjectDef,
): Project {
  if (!Array.isArray(project.links) || !project.links.length || !project.objects?.some((o) => o.type === 'custom')) return project
  const customObjects = new Map(project.objects.filter((o) => o.type === 'custom').map((o) => [o.id, o]))
  const lookup = (id?: string) => getDefinition(id) ?? (Array.isArray(project.customDefs) ? project.customDefs.find((def) => def?.id === id) : undefined)
  let changed = false
  const links = project.links.map((link) => {
    if (!link?.a || !link?.b) return link
    const a = stabilizeObjectLinkNode(link.a, customObjects.get(link.a.id), lookup)
    const b = stabilizeObjectLinkNode(link.b, customObjects.get(link.b.id), lookup)
    if (a === link.a && b === link.b) return link
    changed = true
    return { ...link, a, b }
  })
  return changed ? { ...project, links } : project
}

export function objectLinkNodeLabel(node: ObjectLinkNode, object?: SceneObject): string {
  if (object?.type === 'custom' && typeof node.snapId === 'string' && node.snapId.startsWith(pointPrefix)) {
    const id = node.snapId.slice(pointPrefix.length)
    const point = getCustomObjectDef(object.customId)?.snapPoints?.find((sp) => sp.id === id)
    if (point) return point.label
  }
  return String(node.node)
}

/** Keep identity when older API clients submit an unchanged label-only link. */
export function inheritObjectLinkSnapIds(links: ObjectLink[], previous: ObjectLink[] | undefined): ObjectLink[] {
  const priorById = new Map((previous ?? []).map((link) => [link.id, link]))
  const inherit = (node: ObjectLinkNode, old: ObjectLinkNode[] = []) => {
    if (node?.kind !== 'object' || node.snapId !== undefined) return node
    const match = old.find((end) => end.kind === node.kind && end.id === node.id && end.node === node.node)
    return match?.snapId === undefined ? node : { ...node, snapId: match.snapId }
  }
  return links.map((link) => {
    const old = priorById.get(link?.id)
    if (!old || !link?.a || !link?.b) return link
    const a = inherit(link.a, [old.a, old.b])
    const b = inherit(link.b, [old.a, old.b])
    return a === link.a && b === link.b ? link : { ...link, a, b }
  })
}
