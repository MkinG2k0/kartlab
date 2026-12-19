import { useState } from 'react'
import type { Coord, Knot, Part, Profile, Project, SceneObject, Symmetry } from '@/entities/project'
import {
  createDrawnPart, createRoutePart, placeByEndpoints, placeSceneObject,
  type ObjectPlacement, type PlacementSnapLink, type SceneObjectDraft,
} from '@/features/edit-project'
import { normal } from '@/shared/lib/viewport'
import type { MoveTarget, Settings, Tool } from '../lib/view'
import type { RouteDraft } from '../ui/AddObjectModal'

type PlacementContext = {
  p: Project
  objects: SceneObject[]
  settings: Settings
  symmetry: Symmetry
  tool: Tool
  profile: Profile
  continuing?: Part
  continueFromStart: boolean
  commit: (change: Partial<Project>) => void
  message: (value: string) => void
  select: (ids: Set<string>) => void
  setNode: (index: number) => void
  setMoveTarget: (target: MoveTarget) => void
  setTool: (tool: Tool) => void
  switchTool: (tool: Tool) => void
  setHideSceneObjects: (hidden: boolean) => void
  extend: (part: Part | undefined) => void
  setContinueFromStart: (value: boolean) => void
  close: () => void
  clearViewport: () => void
}

export function useEditorPlacement({
  p, objects, settings, symmetry, tool, profile, continuing, continueFromStart,
  commit, message, select, setNode, setMoveTarget, setTool, switchTool,
  setHideSceneObjects, extend, setContinueFromStart, close, clearViewport,
}: PlacementContext) {
  const [placing, setPlacing] = useState<Omit<SceneObject, 'id' | 'pos'>>()
  const [placingTwoPoint, setPlacingTwoPoint] = useState(false)
  const [repositionId, setRepositionId] = useState<string | null>(null)
  const [pendingRoute, setPendingRoute] = useState<RouteDraft | null>(null)

  function addRouteNow(draft: RouteDraft, pos: Coord) {
    setHideSceneObjects(false)
    const { parts, id } = createRoutePart(p, symmetry, draft, pos)
    commit({ parts })
    setPendingRoute(null)
    setNode(0)
    setMoveTarget('part')
    select(new Set([id]))
    setTool('select')
  }
  function finishObjectPlacement(result: ObjectPlacement) {
    setHideSceneObjects(false)
    if (result.noticeBeforeCommit) message(result.noticeBeforeCommit)
    commit(result.change)
    setPlacing(undefined)
    setPlacingTwoPoint(false)
    setRepositionId(null)
    if (result.resetNode) setNode(0)
    setMoveTarget('part')
    select(new Set([result.id]))
    setTool('select')
    if (result.notice) message(result.notice)
  }
  function addSceneObject(draft: SceneObjectDraft, pos: Coord, snapLink?: PlacementSnapLink) {
    finishObjectPlacement(placeSceneObject({ project: p, objects, symmetry }, draft, pos, snapLink))
  }
  function addByEndpoints(bot: Coord, top: Coord, botLink?: PlacementSnapLink, topLink?: PlacementSnapLink) {
    const result = placeByEndpoints({ project: p, objects, symmetry, placing, repositionId }, bot, top, botLink, topLink)
    if (!result) return
    if ('error' in result) message(result.error)
    else finishObjectPlacement(result)
  }
  function add(pts: Coord[], knots?: Knot[], closed?: boolean) {
    const { change, id, nodeIndex } = createDrawnPart(
      { project: p, symmetry, continuing, continueFromStart, pendingRoute, profile }, pts, knots, closed,
    )
    commit(change)
    extend(undefined)
    setPendingRoute(null)
    setContinueFromStart(false)
    setNode(nodeIndex)
    setMoveTarget('part')
    select(new Set([id]))
    setTool('select')
  }
  function positionOnPlane(): Coord {
    const pos: Coord = [0, 0, 0]
    pos[normal(settings.plane)] = settings.height
    return pos
  }
  function startCatalogPlacement(draft: Omit<SceneObject, 'id' | 'pos'>, twoPoint: boolean) {
    setHideSceneObjects(false)
    close()
    switchTool('place')
    setRepositionId(null)
    if (!twoPoint) setPlacingTwoPoint(false)
    setPlacing(draft)
    if (twoPoint) setPlacingTwoPoint(true)
  }
  function startCatalogRoute(draft: RouteDraft) {
    setHideSceneObjects(false)
    close()
    if (tool === 'pen') {
      clearViewport()
      extend(undefined)
      setContinueFromStart(false)
    }
    setPendingRoute(draft)
    switchTool('pen')
  }
  return {
    placing, placingTwoPoint, pendingRoute, setPlacing, setPlacingTwoPoint,
    setRepositionId, setPendingRoute, add, addRouteNow, addSceneObject, addByEndpoints,
    positionOnPlane, startCatalogPlacement, startCatalogRoute,
  }
}
