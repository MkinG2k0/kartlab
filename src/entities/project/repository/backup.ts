import type { CustomObjectDef, Project } from '../model/model'
import { projectWithStableSnapLinks } from '../model/objectSnapIdentity'
import { download } from '@/shared/lib/download'

export const portableProject = (p: Project, customDefs?: CustomObjectDef[]) => {
  const usedIds = new Set(
    (p.objects ?? []).filter((o) => o.type === 'custom' && o.customId).map((o) => o.customId!),
  )
  const embedded = customDefs?.filter((d) => usedIds.has(d.id))
  const payload: Project = embedded?.length ? { ...p, customDefs: embedded } : p
  const { storageRevision: _local, ...portable } = projectWithStableSnapLinks(payload)
  return portable
}

export const backup = (p: Project, customDefs?: CustomObjectDef[]) => {
  const portable = portableProject(p, customDefs)
  return download(new Blob([JSON.stringify(portable)], { type: 'application/json' }), p.name + '.kart.json')
}
