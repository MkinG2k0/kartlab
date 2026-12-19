import type { CustomObjectDef } from '../model/model'

// ── Global Registry (synced from App & Web Worker) ───────────────────────────
let registry: CustomObjectDef[] = []
let registryMap = new Map<string, CustomObjectDef>()

export function setCustomObjectRegistry(defs: CustomObjectDef[]) {
  registry = defs
  registryMap = new Map(defs.map((d) => [d.id, d]))
}

export function getCustomObjectRegistry(): CustomObjectDef[] {
  return registry
}

export function getCustomObjectDef(customId?: string): CustomObjectDef | undefined {
  if (!customId) return undefined
  return registryMap.get(customId)
}
