import { useLayoutEffect, useMemo, useRef } from 'react'
import type { Coord, ObjectLink, ObjectLinkNode, Part, PinGroup, SceneObject } from '@/entities/project'
import { routeProfile } from '@/entities/project/catalog'
import { linkScenePick, toggleSkidPlateBoundary } from '@/features/edit-project'
import type { KinematicsConfig } from '@/features/inspect-project'
import type { CameraView } from '@/shared/lib/viewport'
import type { View } from '../lib/view'
import { useEditorViewport } from '../lib/useEditorViewport'
import type { EditorProps } from './editorProps'
import type { EditorDrawing } from './useEditorDrawing'
import type { EditorEditing } from './useEditorEditing'
import type { EditorSession } from './useEditorSession'
import { useEditorViewportShortcuts } from './useEditorViewportShortcuts'
import type { EditorWorkspaceModes } from './useEditorWorkspaceModes'

const EMPTY_PINS: PinGroup[] = []
const EMPTY_LINKS: ObjectLink[] = []

export function useEditorViewportBridge(
  session: EditorSession,
  drawing: EditorDrawing,
  modes: EditorWorkspaceModes,
  editing: EditorEditing,
  { template, inspectionWorkspace }: Pick<EditorProps, 'template' | 'inspectionWorkspace'>,
) {
  const {
    preferences: { settings, projection3d, setCameraView },
    cad,
    p,
    objects,
    hideSceneObjects,
    sel,
    tool,
    profile,
    symmetry,
    gizmoSpace,
    moveTarget,
    count,
    continuing,
    continueFromStart,
    filletDraft,
    diagnosticPoints,
    setStatus,
    setRotation,
    setCoords,
    setZoomSteps,
    hoveredParam,
    hoveredPartParam,
    setSymmetry,
    setPickMode,
    setRefEdgeName,
    setGizmoSpace,
    pickMode,
    canvas,
    viewport,
    setNoGL,
    timeout,
    message,
    commit,
  } = session
  const {
    reset,
    placement: { pendingRoute, placing, placingTwoPoint, add, addSceneObject, addByEndpoints },
    selection: { active, activeNodeSet, selectNode },
  } = drawing
  const {
    physicalCad,
    physicalMirrors,
    showPhysicalMirrors,
    inspection: {
      kinematicsVisible,
      inspectParts,
      inspectObjects,
      section,
      inspectOpen,
      inspectTab,
      setSection,
      kinematics,
      suspSummary,
      setTimelinePlaying,
      setKinematics,
    },
    assembly: { assemblyVisual },
    measurements: {
      measurementOverlays,
      measurePlane,
      measureMode,
      selectedMeasurementId,
      onMeasureItem,
      onMeasurePoints,
      measurementPins,
      measureItem,
      measurePoints,
      refreshMeasurementBounds,
    },
  } = modes
  const {
    alignment: { scenePickMode, applyAlignment },
    selectionCommands: { setSelection },
    cornerCommands: { editExistingCorner },
  } = editing
  const wheelDragBaseRef = useRef(0)
  const effectiveProfile = useMemo(
    () =>
      tool === 'pen' && pendingRoute
        ? routeProfile(pendingRoute.kind, pendingRoute.diameter, pendingRoute.color)
        : profile,
    [tool, pendingRoute, profile],
  )
  const inspectCuts = useMemo(() => {
    if (!kinematicsVisible || !cad.cuts.size) return cad.cuts
    const cuts = new Map(cad.cuts)
    inspectParts.forEach((part, i) => {
      if (part !== p.parts[i]) cuts.delete(part.id)
    })
    return cuts
  }, [kinematicsVisible, cad.cuts, inspectParts, p.parts])
  const state: ConstructorParameters<typeof View>[1] = {
    ...settings,
    projection3d,
    cuts: inspectCuts,
    physicalMirrors: showPhysicalMirrors ? physicalMirrors : undefined,
    physicalCuts: showPhysicalMirrors ? physicalCad.cuts : undefined,
    mirrorRules: showPhysicalMirrors ? p.joints : undefined,
    parts: inspectParts,
    objects: inspectObjects,
    hideSceneObjects,
    selected: sel,
    tool,
    profile: effectiveProfile,
    placing,
    placingTwoPoint,
    symmetry,
    pickMode: scenePickMode,
    gizmoSpace,
    moveTarget,
    pins: p.pins ?? EMPTY_PINS,
    links: p.links ?? EMPTY_LINKS,
    constructionPoints: template?.points,
    section: inspectionWorkspace && (!inspectOpen || inspectTab !== 'section') ? undefined : section,
    assembly: assemblyVisual,
    measurementOverlays,
    measurePlane,
    measureNavigate: Boolean(inspectionWorkspace) || measureMode === 'navigate',
    selectedMeasurementId,
    onMeasureItem,
    onMeasurePoints,
    onSectionOffset: (offset: number) => setSection((prev) => ({ ...prev, offset })),
    inspectKinematics: inspectOpen && inspectTab === 'kinematics' && kinematics.enabled,
    onWheelBump: (wheelId: string, deltaZ: number, phase: 'start' | 'move' | 'end') => {
      const corner = suspSummary.wheelToCorner.get(wheelId)
      if (!corner) return
      if (phase === 'start') {
        wheelDragBaseRef.current = kinematics[corner]
        setTimelinePlaying(false)
        return
      }
      if (phase === 'move') {
        const val = Math.max(-140, Math.min(180, Math.round(wheelDragBaseRef.current + deltaZ)))
        setKinematics((prev) => {
          const next: KinematicsConfig = { ...prev, [corner]: val }
          if ((corner === 'frontLeft' || corner === 'frontRight') && prev.linkFront) {
            next.frontLeft = val
            next.frontRight = val
          }
          if ((corner === 'rearLeft' || corner === 'rearRight') && (prev.linkRear || !suspSummary.hasRearIndep)) {
            next.rearLeft = val
            next.rearRight = val
          }
          return next
        })
      }
    },
    count,
    continuing,
    continueFromStart,
    node: selectNode,
    active,
    selectedNodes: activeNodeSet,
    activeCornerId: filletDraft?.cornerId,
    diagnosticPoints,
    onCornerEdit: (partId: string, cornerId: string) => editExistingCorner(partId, cornerId),
    select: setSelection,
    add,
    addObject: (
      pos: Coord,
      snapLink?: { fromNode: string; fromSnapId?: string; to: ObjectLinkNode; toLabel: string; toName: string },
    ) => {
      if (placing) addSceneObject(placing, pos, snapLink)
    },
    addByEndpoints,
    edit: (parts: Part[], nextObjects?: SceneObject[], newLinks?: ObjectLink[]) =>
      kinematics.enabled
        ? message('Для изменения геометрии закройте кинематику')
        : commit({
            parts,
            ...(nextObjects !== undefined ? { objects: nextObjects } : {}),
            ...(newLinks !== undefined ? { links: newLinks } : {}),
          }),
    message,
    status: setStatus,
    rotation: setRotation,
    coords: setCoords,
    cancel: reset,
    onCameraView: setCameraView,
    onZoomSteps: (move: number, angle: number) => setZoomSteps({ move, angle }),
    hoveredParam,
    hoveredPartParam,
    onSymmetryOrigin: (origin: Coord) => {
      setSymmetry((prev) => ({ ...prev, origin }))
      setPickMode('')
      message('Точка симметрии задана')
    },
    onRefEdge: (name: string) => {
      setRefEdgeName(name)
      setGizmoSpace('ref')
      setPickMode('')
      message('Опорная грань: ' + name)
    },
    onLinkPick: (kind: 'object' | 'part', targetId: string) => {
      const target = objects.find((o) => sel.has(o.id) && o.type !== 'skid_plate')
      const keepPosition = pickMode === 'linkObjectKeepPos'
      setPickMode('')
      if (!target) return
      const result = linkScenePick(
        p,
        objects,
        target,
        { kind, id: targetId },
        {
          keepPosition,
          activeNode: moveTarget === 'node' ? active : undefined,
        },
      )
      if (result.change) commit(result.change)
      if (result.notice) message(result.notice)
    },
    onTogglePlatePart: (partId: string) => {
      const target = objects.find((o) => sel.has(o.id) && o.type === 'skid_plate')
      if (!target) return
      const result = toggleSkidPlateBoundary(target, partId, p.parts, objects)
      commit(result.change)
      message(result.notice)
    },
    onAlignmentPick: applyAlignment,
    onPickCancel: () => setPickMode(''),
  }
  useEditorViewport(
    canvas,
    viewport,
    state,
    () => setNoGL(true),
    () => clearTimeout(timeout.current),
  )
  // Read geometry after updating the viewport, including temporary inspection geometry.
  useLayoutEffect(() => {
    const all = viewport.current?.allMeasurementBounds()
    if (all) refreshMeasurementBounds(all)
  }, [
    measurementPins,
    measureMode,
    measureItem,
    measurePoints,
    inspectParts,
    inspectObjects,
    inspectCuts,
    physicalCad.cuts,
    physicalMirrors,
    showPhysicalMirrors,
    refreshMeasurementBounds,
  ])
  useEditorViewportShortcuts(session, drawing, modes, editing, inspectionWorkspace)
  function orientView(view: CameraView) {
    if (viewport.current) viewport.current.orient(view)
    else setCameraView(view)
  }
  return { orientView }
}
