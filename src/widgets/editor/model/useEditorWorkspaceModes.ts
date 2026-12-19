import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import type { Part } from '@/entities/project'
import { projectContinuousMirrors } from '@/entities/project/geometry'
import { useInspectionTimeline } from '@/features/inspect-project'
import { useJoints } from '@/features/manufacturing'
import { OBJECT_GROUP_KEY, PRIMITIVE_GROUP_KEY, ROUTE_GROUP_KEY, UNGROUPED_KEY } from '@/features/assemble-project'
import type { EditorProps } from './editorProps'
import { emptyEditorSelection, type EditorSession } from './useEditorSession'
import type { EditorDrawing } from './useEditorDrawing'
import { useAssemblyWalkthrough } from './useAssemblyWalkthrough'
import { useMeasurementWorkflow } from './useMeasurementWorkflow'

const EMPTY_SCENE_CUT_PARTS: Part[] = []

export function useEditorWorkspaceModes(
  session: EditorSession,
  drawing: EditorDrawing,
  {
    inspectionWorkspace,
    openInspectionWorkspace,
  }: Pick<EditorProps, 'inspectionWorkspace' | 'openInspectionWorkspace'>,
) {
  const { reset, switchTool } = drawing
  const {
    p,
    objects,
    panels: { left, toggleLeft, toggleRight },
    select,
    setMoveTarget,
    viewport,
    message,
    treeListRef,
    fold,
    collapse,
    foldSections,
    setFoldSections,
    setHideSceneObjects,
    setPickMode,
    setLeftTab,
    commit,
    tx,
    rotation,
    pickMode,
    penCount,
    tool,
  } = session
  const inspection = useInspectionTimeline(p, objects, inspectionWorkspace)
  const {
    inspectOpen,
    setSection,
    setKinematics,
    setTimelinePlaying,
    modelBounds,
    kinematicsVisible,
    closeInspect,
    startInspect,
  } = inspection
  const startedWorkspaceModes = useRef(new Set<'section' | 'kinematics'>())
  useLayoutEffect(() => {
    if (!inspectionWorkspace) return
    setTimelinePlaying(false)
    if (!inspectionWorkspace.active || startedWorkspaceModes.current.has(inspectionWorkspace.mode)) return
    startedWorkspaceModes.current.add(inspectionWorkspace.mode)
    if (inspectionWorkspace.mode === 'section') {
      setSection((prev) => ({ ...prev, enabled: true, offset: Math.round(modelBounds.center[0]) }))
    } else {
      setKinematics((prev) => ({ ...prev, enabled: true }))
    }
  }, [inspectionWorkspace?.mode, inspectionWorkspace?.active, modelBounds.center[0]])
  const assembly = useAssemblyWalkthrough({
    project: p,
    objects,
    showTree: () => {
      if (!left && window.innerWidth > 1000) toggleLeft(true)
    },
    revealStep: (step, options) => {
      unfoldGroupForStep(step.groupKey)
      if (options?.activateSelectionTool) {
        switchTool('select')
        setMoveTarget('part')
      }
      select(new Set([step.id]))
      if (options?.focus) requestAnimationFrame(() => viewport.current?.frame(true))
    },
    message,
  })
  const { assemblyOpen, startAssembly, closeAssembly, currentAssemblyStep } = assembly
  const physicalMirrors = useMemo(() => projectContinuousMirrors(p), [p.parts, p.joints, p.objects])
  const showPhysicalMirrors = !assemblyOpen && !kinematicsVisible && physicalMirrors.byPhysicalId.size > 0
  const sceneCutProject = useMemo(
    () =>
      showPhysicalMirrors
        ? { ...p, parts: physicalMirrors.parts, joints: physicalMirrors.joints }
        : { ...p, parts: EMPTY_SCENE_CUT_PARTS, joints: undefined },
    [p, physicalMirrors, showPhysicalMirrors],
  )
  const physicalCad = useJoints(sceneCutProject)
  useEffect(() => {
    if (!assemblyOpen || !currentAssemblyStep) return
    const el = treeListRef.current?.querySelector('.tree-row.asm-current')
    if (el instanceof HTMLElement) el.scrollIntoView({ block: 'nearest' })
  }, [assemblyOpen, currentAssemblyStep?.id])
  function unfoldGroupForStep(groupKey: string) {
    if (groupKey in p.groups) {
      if (fold.has(groupKey)) {
        const next = new Set(fold)
        next.delete(groupKey)
        collapse(next)
      }
      return
    }
    const secKey =
      groupKey === ROUTE_GROUP_KEY
        ? 'route'
        : groupKey === PRIMITIVE_GROUP_KEY
          ? 'primitive'
          : groupKey === OBJECT_GROUP_KEY
            ? 'object'
            : groupKey === UNGROUPED_KEY
              ? 'ungrouped'
              : ''
    if (secKey && foldSections.has(secKey)) {
      const next = new Set(foldSections)
      next.delete(secKey)
      setFoldSections(next)
    }
  }
  const measurements = useMeasurementWorkflow({
    project: p,
    objects,
    hideOverlays: assemblyOpen || inspectOpen,
    commitPins: (measurements) => commit({ measurements }),
    viewDirection: () => viewport.current?.viewDirection(),
    clearViewport: () => viewport.current?.clear(),
    activateTool: (mode, clearSelection) => {
      switchTool(mode === 'points' ? 'measure' : 'select')
      if (clearSelection) select(emptyEditorSelection())
    },
    prepareOpen: () => {
      setHideSceneObjects(false)
      closeAssembly()
      closeInspect()
      setPickMode('')
    },
    revealInspector: () => toggleRight(true),
    onClose: () => {
      setLeftTab('parts')
      reset()
    },
  })
  const { measureMode, closeMeasurements, changeMeasurementMode } = measurements
  function openInspect() {
    if (openInspectionWorkspace && !inspectOpen) return openInspectionPage(openInspectionWorkspace)
    if (inspectOpen) return closeInspect()
    setHideSceneObjects(false)
    if (measureMode) closeMeasurements()
    closeAssembly()
    startInspect()
  }
  function openAssembly() {
    if (assemblyOpen) return closeAssembly()
    setHideSceneObjects(false)
    if (measureMode) closeMeasurements()
    closeInspect()
    switchTool('select')
    setPickMode('')
    startAssembly()
  }
  function toggleMeasurements() {
    if (measureMode) {
      closeMeasurements()
      return
    }
    setHideSceneObjects(false)
    closeAssembly()
    closeInspect()
    setPickMode('')
    changeMeasurementMode('item')
    toggleRight(true)
    if (window.innerWidth <= 760) toggleLeft(false)
    else {
      toggleLeft(true)
      setLeftTab('measurements')
    }
  }
  function openInspectionPage(openPage: () => void) {
    if (tx.kind || rotation || pickMode || penCount || tool !== 'select') {
      message('Сначала завершите текущее действие в редакторе')
      return
    }
    openPage()
  }
  return {
    inspection,
    assembly,
    measurements,
    physicalMirrors,
    showPhysicalMirrors,
    physicalCad,
    openInspect,
    openAssembly,
    toggleMeasurements,
    openInspectionPage,
  }
}
export type EditorWorkspaceModes = ReturnType<typeof useEditorWorkspaceModes>
