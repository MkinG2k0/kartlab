import { useMemo } from 'react'
import { matchRoute, useRouter } from 'wouter'
import { useHashLocation } from 'wouter/use-hash-location'
import type { InspectionMode } from '@/pages/inspection'

type Route = { id: string } & (
  { view: 'editor' | 'report' | 'photo' } | { view: 'customBuilder'; projectId?: string } |
  { view: 'inspection'; mode: InspectionMode } |
  { view: 'community'; mode: 'gallery' | 'detail' | 'publish' }
)

const communityPath = /^\/community(?:\/(?<publish>publish)\/(?<localId>[\w-]+)|\/(?<publicId>[\w-]+))?\/?$/
const profileCustomPath = /^\/profile-object\/(?<projectId>[\w-]+)\/(?<id>.+)$/
const customPath = /^\/custom\/(?<id>.+)$/
const inspectionPath = /^\/(?<id>[^/]+)\/inspection(?:\/(?<mode>section|kinematics|stiffness|driver))?$/
const legacyStiffnessPath = /^\/(?<id>[^/]+)\/stiffness$/
const standalonePath = /^\/(?<id>[^/]+)\/(?<view>report|photo)$/
const editorPath = /^\/(?<id>[^/]*)/

function resolveRoute(parser: ReturnType<typeof useRouter>['parser'], path: string): Route {
  const [isCommunity, community] = matchRoute<{ localId?: string; publicId?: string }>(parser, communityPath, path)
  if (isCommunity) return {
    id: community?.localId ?? community?.publicId ?? '', view: 'community',
    mode: community?.localId ? 'publish' : community?.publicId ? 'detail' : 'gallery',
  }
  const [, scoped] = matchRoute<{ projectId: string; id: string }>(parser, profileCustomPath, path)
  if (scoped) return { view: 'customBuilder', id: scoped.id, projectId: scoped.projectId }
  const [, custom] = matchRoute<{ id: string }>(parser, customPath, path)
  if (custom) return { id: custom.id, view: 'customBuilder' }
  const [, inspection] = matchRoute<{ id: string; mode?: InspectionMode }>(parser, inspectionPath, path)
  if (inspection) return { id: inspection.id, view: 'inspection', mode: inspection.mode ?? 'section' }
  const [, legacy] = matchRoute<{ id: string }>(parser, legacyStiffnessPath, path)
  if (legacy) return { id: legacy.id, view: 'inspection', mode: 'stiffness' }
  const [, standalone] = matchRoute<{ id: string; view: 'report' | 'photo' }>(parser, standalonePath, path)
  if (standalone) return { id: standalone.id, view: standalone.view }
  const [, editor] = matchRoute<{ id: string }>(parser, editorPath, path)
  return { id: editor?.id ?? '', view: 'editor' }
}

function hashFor(route: Route) {
  if (route.view === 'community') return route.mode === 'gallery' ? 'community'
    : 'community/' + (route.mode === 'publish' ? 'publish/' : '') + encodeURIComponent(route.id)
  if (route.view === 'customBuilder') return route.projectId
    ? 'profile-object/' + route.projectId + '/' + encodeURIComponent(route.id) : 'custom/' + route.id
  if (route.view === 'inspection') return route.id + '/inspection' + (route.mode === 'section' ? '' : '/' + route.mode)
  if (route.view === 'editor') return route.id
  return route.id + '/' + route.view
}

function navigate(route: Route, { replace = false } = {}) {
  const oldURL = window.location.href
  const url = new URL(oldURL)
  // Wouter can read both formats. Keep emitting legacy "#id", not "#/id".
  url.hash = hashFor(route)
  if (url.href === oldURL) return
  if (replace) window.history.replaceState(window.history.state, '', url.href)
  else window.history.pushState(null, '', url.href)
  // pushState and replaceState do not notify Wouter's hash listener themselves.
  window.dispatchEvent(new HashChangeEvent('hashchange', { oldURL, newURL: url.href }))
}

export function useAppNavigation() {
  const [path] = useHashLocation()
  const { parser } = useRouter()
  const route = useMemo(() => resolveRoute(parser, path), [parser, path])
  return [route, navigate] as const
}
