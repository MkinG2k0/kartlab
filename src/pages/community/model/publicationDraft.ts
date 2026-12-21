import type { BuildKind, BuildSummary } from '@/entities/community'

export type Fields = { title: string; kind: BuildKind; description: string }
export type Draft = { fields: Fields; base: string | null }
export function revision(build?: BuildSummary) {
  return build ? JSON.stringify([build.id, build.updatedAt]) : null
}
export function draftKey(project: string, owner?: string) {
  return 'kartlab.community.author.v1:' + JSON.stringify([project, owner ?? null])
}
export function readDraft(key: string): Draft | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw || raw.length > 110_000) return null
    const { fields, base } = JSON.parse(raw)
    if (!(base === null || typeof base === 'string') || !fields ||
      typeof fields.title !== 'string' || fields.title.length > 100 ||
      typeof fields.description !== 'string' || fields.description.length > 16_000 ||
      !['buggy', 'kart'].includes(fields.kind)) return null
    return { fields, base }
  } catch { return null }
}
export function saveDraft(key: string, data: Draft) {
  try { localStorage.setItem(key, JSON.stringify(data)); return true } catch { return false }
}
export function clearDraft(key: string) {
  try { localStorage.removeItem(key) } catch { /* Storage is optional. */ }
}
