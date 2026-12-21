export type BuildKind = 'kart' | 'buggy'
export type BuildSort = 'latest' | 'top' | 'mine'

export type Profile = { id: string; name: string }
export type Provider = 'google' | 'telegram'
export type Session = { user: Profile | null; providers: Provider[] }

export type BuildSummary = {
  id: string
  title: string
  description: string
  kind: BuildKind
  author: { name: string }
  localProjectId: string | null
  createdAt: string
  updatedAt: string
  likeCount: number
  commentCount: number
  liked: boolean
  isOwner: boolean
}
export type BuildComment = {
  id: string
  body: string
  author: { name: string }
  createdAt: string
  canDelete: boolean
}
export type Build = BuildSummary & { snapshot: unknown; comments: BuildComment[]; commentPage: number; hasMoreComments: boolean }
export type BuildInput = {
  expected?: { owner: string; build: { id: string; updatedAt: string } | null }
  title: string
  description: string
  kind: BuildKind
  snapshot: unknown
  localProjectId: string
}

export const buildKinds = { kart: 'Карт', buggy: 'Багги' } as const
const buildDate = new Intl.DateTimeFormat('ru', { dateStyle: 'medium' })
export function formatBuildDate(value: string) {
  const ms = Date.parse(value)
  return Number.isFinite(ms) ? buildDate.format(ms) : ''
}
