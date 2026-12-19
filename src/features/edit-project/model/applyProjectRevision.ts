import {
  sanitizeObjectLinks,
  sanitizePins,
  syncDrive,
  syncLinkedEndpoints,
  validPart,
  validSceneObject,
  type Project,
} from '@/entities/project'
import { validateObjectParams } from '@/entities/project/catalog'

// Every accepted change goes through the same normalization before entering history or storage.
export function applyProjectRevision(project: Project, change: Partial<Project>, now = Date.now()): Project {
  const next = { ...project, ...change, date: Math.max(now, project.date + 1) }
  const byId = new Map(next.parts.map((x) => [x.id, x]))
  next.parts = next.parts.map((x) => {
    if (!x.mirror) return x
    const peer = byId.get(x.mirror.peer)
    return peer && peer.id !== x.id && peer.mirror?.peer === x.id ? x : { ...x, mirror: undefined }
  })
  if (next.objects) {
    const objById = new Map(next.objects.map((o) => [o.id, o]))
    const cleanedObjs = next.objects.map((o) => {
      if (!o.mirror) return o
      const peer = objById.get(o.mirror.peer)
      return peer && peer.id !== o.id && peer.mirror?.peer === o.id ? o : { ...o, mirror: undefined }
    })
    next.objects = cleanedObjs.length ? cleanedObjs : undefined
  }
  next.parts = syncLinkedEndpoints(next.parts, next.objects ?? [], next.links)
  if (!next.parts.every(validPart) || !(next.objects ?? []).every(validSceneObject)) {
    throw Error('Проверьте длину, координаты и параметры')
  }
  next.groups = Object.fromEntries(
    Object.entries(next.groups).filter(
      ([id]) => next.parts.some((t) => t.group === id) || (next.objects ?? []).some((o) => o.group === id),
    ),
  )
  if (next.joints?.length) {
    const alive = new Set(next.parts.map((x) => x.id))
    next.joints = next.joints
      .map((r) => (r.ids ? { ...r, ids: r.ids.filter((id) => alive.has(id)) } : r))
      .filter((r) => !r.ids || r.ids.length >= (r.caps ? 1 : 2))
  }
  if (next.pins?.length) {
    const cleaned = sanitizePins(next.parts, next.pins)
    next.pins = cleaned.length ? cleaned : undefined
  }
  if (next.measurements?.length) {
    const alive = new Set([...byId.keys(), ...(next.objects ?? []).map((object) => object.id)])
    next.measurements = next.measurements.filter(
      (entry) => entry.kind === 'points' || alive.has(entry.itemId),
    )
  }
  if (next.links?.length) {
    const cleanedLinks = sanitizeObjectLinks(next.objects ?? [], next.parts, next.links)
    next.links = cleanedLinks.length ? cleanedLinks : undefined
  }
  if (next.objects) {
    next.objects = syncDrive(next.objects, next.links)
    for (const o of next.objects) {
      if (o.type !== 'chain') continue
      const error = validateObjectParams(o.type, o.params)
      if (error) throw Error(error)
    }
  }
  return next
}
