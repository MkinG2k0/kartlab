import {
  anchorIndices,
  mirrorGeometry,
  mirrorPart,
  syncAll,
  uid,
  type Coord,
  type Knot,
  type Part,
  type PinGroup,
  type Profile,
  type Project,
  type RouteKind,
  type Symmetry,
} from '@/entities/project'
import { getRoutePreset, makeSampleRoutePart, routeProfile } from '@/entities/project/catalog'
import { near, reversePath } from '@/entities/project/geometry'

export type RouteCreationDraft = {
  kind: RouteKind
  diameter: number
  color: string
  name: string
}
type DrawnPartInput = {
  project: Project
  symmetry: Symmetry
  profile: Profile
  continuing?: Part
  continueFromStart: boolean
  pendingRoute: RouteCreationDraft | null
}

/** Compute one creation revision; selection, tools and persistence belong to the editor. */
export function createRoutePart(p: Project, symmetry: Symmetry, draft: RouteCreationDraft, pos: Coord) {
  const preset = getRoutePreset(draft.kind)
  let i = p.parts.length + 1
  const prefix = preset.defaultName + ' '
  while (p.parts.some((a) => a.name === prefix + i)) i++
  const part = makeSampleRoutePart(
    draft.kind,
    draft.diameter,
    draft.color,
    pos,
    draft.name.trim() || prefix + i,
  )
  const twin = symmetry.enabled ? mirrorPart(part, symmetry.axis, symmetry.origin) : null
  if (twin) {
    const origin: Coord = [...symmetry.origin]
    part.mirror = { peer: twin.id, axis: symmetry.axis, origin }
    twin.mirror = { peer: part.id, axis: symmetry.axis, origin }
  }
  return {
    parts: twin ? [...p.parts, part, twin] : [...p.parts, part],
    id: part.id,
  }
}

export function createDrawnPart(
  { project: p, symmetry, continuing, continueFromStart, pendingRoute, profile }: DrawnPartInput,
  pts: Coord[],
  knots?: Knot[],
  closed?: boolean,
) {
  let change: Partial<Project>
  const id = continuing?.id ?? uid()
  const restored = continuing && continueFromStart && knots ? reversePath({ pts, knots, closed }) : undefined
  const finalPts = restored?.pts ?? pts
  const finalKnots = restored?.knots ?? knots
  const activeRouteKind = pendingRoute?.kind ?? continuing?.route
  const activeRoutePreset = activeRouteKind ? getRoutePreset(activeRouteKind) : undefined
  let i = p.parts.length + 1
  const prefix = activeRoutePreset
    ? activeRoutePreset.defaultName + ' '
    : finalKnots
      ? 'Контур '
      : finalPts.length === 2
        ? 'Линия '
        : 'Безье '
  while (p.parts.some((a) => a.name === prefix + i)) i++
  const usedProfile = pendingRoute
    ? routeProfile(pendingRoute.kind, pendingRoute.diameter, pendingRoute.color)
    : continuing
      ? continuing
      : profile
  const part: Part = {
    ...continuing,
    ...usedProfile,
    name: continuing?.name ?? (pendingRoute?.name.trim() || prefix + i),
    id,
    pts: finalPts,
    knots: finalKnots,
    closed,
    ...(activeRouteKind ? { route: activeRouteKind } : {}),
  }
  if (continuing) {
    let nextPins: PinGroup[] | undefined
    if (continueFromStart && p.pins?.length) {
      const origAnchors = anchorIndices(continuing)
      const shift = finalPts.length - origAnchors.length
      const peerId = continuing.mirror?.peer
      const peer = peerId ? p.parts.find((x) => x.id === peerId) : undefined
      const mirroredPts =
        peer && continuing.mirror
          ? mirrorGeometry(part, continuing.mirror.axis, continuing.mirror.origin).pts
          : undefined
      nextPins = p.pins.map((g) => ({
        ...g,
        nodes: g.nodes.flatMap((n) => {
          if (n.part !== id && n.part !== peerId) return [n]
          const pos = origAnchors.indexOf(n.index)
          if (pos < 0) return []
          const newIdx = pos + shift
          if (newIdx < 0 || newIdx >= finalPts.length) return []
          if (n.part === id) {
            return near(finalPts[newIdx], continuing.pts[n.index]) ? [{ ...n, index: newIdx }] : []
          }
          return peer && mirroredPts && near(mirroredPts[newIdx], peer.pts[n.index])
            ? [{ ...n, index: newIdx }]
            : []
        }),
      }))
    }
    const updated = p.parts.map((x) => (x.id === id ? part : x))
    change = {
      parts: syncAll(updated, p.parts, nextPins ?? p.pins, new Set([id])),
      ...(nextPins !== undefined ? { pins: nextPins } : {}),
    }
  } else {
    const twin = symmetry.enabled ? mirrorPart(part, symmetry.axis, symmetry.origin) : null
    if (twin) {
      const origin: Coord = [...symmetry.origin]
      part.mirror = { peer: twin.id, axis: symmetry.axis, origin }
      twin.mirror = { peer: part.id, axis: symmetry.axis, origin }
    }
    change = { parts: twin ? [...p.parts, part, twin] : [...p.parts, part] }
  }
  return {
    change,
    id,
    nodeIndex: finalKnots && !continueFromStart ? finalPts.length - 1 : 0,
  }
}
