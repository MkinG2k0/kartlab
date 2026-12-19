import { customObjectJointRules, validCustomObjectDef, validateCustomObjectDefDetailed } from '../catalog/customObjects'
import { uid, type CustomObjectDef, type Project } from '../model/model'
import { projectWithStableSnapLinks } from '../model/objectSnapIdentity'

export class ProjectImportError extends Error {}

function templateContent(def: CustomObjectDef): string {
  // Library metadata is not the template version. Preserve array order and internal IDs:
  // bindings, joint rules and snap links depend on them.
  return JSON.stringify({
    name: def.name,
    shortDesc: def.shortDesc || undefined,
    defaultColor: def.defaultColor.toLowerCase(),
    items: def.items,
    parts: def.parts,
    paramDefs: def.paramDefs,
    bindings: def.bindings,
    snapPoints: def.snapPoints ?? [],
    groups: def.groups ?? {},
    joints: customObjectJointRules(def),
    pins: def.pins ?? [],
    links: def.links ?? [],
  }, (_key, value: unknown) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0))
      : value,
  )
}

type ProjectImportPlan = {
  project: Project
  definitionsToCreate: CustomObjectDef[]
  restoredVersions: string[]
  missingTemplates: string[]
}

export function planProjectImport(
  { customDefs, ...project }: Project,
  library: readonly CustomObjectDef[],
  makeId = uid,
): ProjectImportPlan {
  const used = new Map<string, string>()
  for (const object of project.objects ?? []) {
    if (object.type === 'custom' && object.customId) used.set(object.customId, object.name)
  }
  const local = new Map(library.map((def) => [def.id, def]))
  const embedded = new Map<string, { definition: CustomObjectDef; content: string }>()
  if (customDefs !== undefined && !Array.isArray(customDefs)) {
    throw new ProjectImportError('Список шаблонов в файле проекта повреждён.')
  }
  for (const candidate of customDefs ?? []) {
    const id = candidate?.id
    if (typeof id !== 'string' || !id) {
      throw new ProjectImportError('В списке шаблонов проекта есть запись без идентификатора.')
    }
    if (!used.has(id)) continue
    if (!validCustomObjectDef(candidate) ||
      (candidate.shortDesc !== undefined && typeof candidate.shortDesc !== 'string')) {
      throw new ProjectImportError(`Шаблон для объекта «${used.get(id)}» в файле повреждён.`)
    }
    const detail = validateCustomObjectDefDetailed(candidate)
    if (detail) throw new ProjectImportError(`Шаблон «${candidate.name}»: ${detail}.`)

    const content = templateContent(candidate)
    const previous = embedded.get(id)
    if (previous && previous.content !== content) {
      throw new ProjectImportError(`В файле две разные версии шаблона «${candidate.name}» с одним идентификатором.`)
    }
    embedded.set(id, { definition: candidate, content })
  }

  const allocated = new Set([...local.keys(), ...used.keys()])
  const remap = new Map<string, string>()
  const definitionsToCreate: CustomObjectDef[] = []
  const restoredVersions: string[] = []
  const missingTemplates: string[] = []
  for (const [id, name] of used) {
    const installed = local.get(id)
    const copy = embedded.get(id)
    if (!copy) {
      if (!installed) missingTemplates.push(name)
      continue
    }
    if (installed && templateContent(installed) === copy.content) continue

    let restoredId = id
    if (installed) {
      do restoredId = makeId()
      while (allocated.has(restoredId))
      allocated.add(restoredId)
      remap.set(id, restoredId)
      restoredVersions.push(copy.definition.name)
    }
    const restored = { ...copy.definition, id: restoredId, star: false }
    definitionsToCreate.push(restored)
    local.set(restoredId, restored)
  }

  const resolved = !remap.size ? project : {
    ...project,
    objects: project.objects?.map((object) => {
      const restoredId = object.type === 'custom' && object.customId ? remap.get(object.customId) : undefined
      return restoredId === undefined ? object : { ...object, customId: restoredId }
    }),
  }
  return {
    project: projectWithStableSnapLinks(resolved, (id) => id ? local.get(id) : undefined),
    definitionsToCreate,
    restoredVersions,
    missingTemplates,
  }
}
