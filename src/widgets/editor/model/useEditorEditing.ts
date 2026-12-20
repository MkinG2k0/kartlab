import { useMemo } from 'react'
import { createCustomObjectFromSelection } from '@/entities/project/catalog'
import { findCornerTarget } from '@/features/edit-project'
import type { EditorProps } from './editorProps'
import { createCornerPreviewCommands } from './cornerPreviewCommands'
import { createEditorNamingCommands } from './editorNamingCommands'
import { createEditorProfileCommands } from './editorProfileCommands'
import { createEditorSelectionCommands } from './editorSelectionCommands'
import { createEditorTopologyCommands } from './editorTopologyCommands'
import type { EditorDrawing } from './useEditorDrawing'
import { useEditorNodeAlignment } from './useEditorNodeAlignment'
import type { EditorSession } from './useEditorSession'
import type { EditorWorkspaceModes } from './useEditorWorkspaceModes'

export function useEditorEditing(
  session: EditorSession,
  drawing: EditorDrawing,
  modes: EditorWorkspaceModes,
  {
    committedProject,
    customObjects,
    onOpenCustomBuilder,
  }: Pick<EditorProps, 'customObjects' | 'onOpenCustomBuilder'> & { committedProject: EditorProps['project'] },
) {
  const {
    p,
    objects,
    sel,
    tool,
    moveTarget,
    pickMode,
    setPickMode,
    rotation,
    noGL,
    tx,
    message,
    viewport,
    hideSceneObjects,
    commit,
    select,
    setHideSceneObjects,
    setMoveTarget,
    setHoveredParam,
    setHoveredPartParam,
    profile,
    presets,
    finishPreview,
    discardPreview,
    setProfile,
    symmetry,
    extend,
    setContinueFromStart,
    filletDraft,
    setFilletDraft,
    open,
    setTool,
    preferences: { settings, viewSettings },
    panels: { toggleLeft },
  } = session
  const {
    selection: {
      single,
      singleObj,
      active,
      activeNodeList,
      projectSelection,
      setNode,
      selected,
      selectedObjs,
      activeNodeSet,
      wholeGroup,
    },
    current,
    reset,
    switchTool,
    placement: { pendingRoute },
  } = drawing
  const {
    inspection: { inspectOpen },
    assembly: { assemblyOpen, assemblyPlan, setAssemblyProgress },
    measurements: { measureMode, setMeasureItem },
  } = modes
  const hasAutoJoint = !!p.joints?.some((r) => !r.ids)
  const alignment = useEditorNodeAlignment({
    p,
    objects,
    single,
    active,
    selectedNodes: [...activeNodeSet],
    cameraView: viewSettings.view,
    tool,
    moveTarget,
    pickMode,
    setPickMode,
    assemblyOpen,
    inspectOpen,
    measuring: Boolean(measureMode),
    hasPreview: Boolean(tx.kind),
    rotating: Boolean(rotation),
    noGL,
    commit: tx.commit,
    message,
    clearViewport: () => viewport.current?.clear(),
  })
  const sceneParts = useMemo(
    () => (hideSceneObjects ? p.parts.filter((part) => !part.route) : p.parts),
    [hideSceneObjects, p.parts],
  )
  const visible = p.parts.filter((x) => !x.hidden)
  const visibleObjects = objects.filter((o) => !o.hidden)
  function saveSelectionAsObject(name?: string) {
    if (tx.kind) return message('Сначала примените или отмените предварительное изменение')
    if (
      selectedObjs.some((object) => object.type === 'custom' || object.sourcePartIds?.some((id) => !sel.has(id)))
    ) {
      message('Выберите трубы и встроенные объекты без внешних зависимостей')
      return
    }
    const def = createCustomObjectFromSelection(
      name || `Свой объект ${customObjects.length + 1}`,
      selected,
      selectedObjs,
      p,
    )
    onOpenCustomBuilder(def.id, def)
  }
  const selectionCommands = createEditorSelectionCommands({
    projectSelection,
    plane: settings.plane,
    hideSceneObjects,
    measureMode,
    commit,
    message,
    reset,
    select,
    setHideSceneObjects,
    setNode,
    setMoveTarget,
    switchTool,
    setHoveredParam,
    setHoveredPartParam,
    toggleLeft,
    setMeasureItem,
    chooseAssemblyStep: (id) => {
      if (assemblyOpen && assemblyPlan.byId.has(id)) {
        setAssemblyProgress((prev) => (prev.currentId === id ? prev : { ...prev, currentId: id }))
      }
    },
  })
  const profileCommands = createEditorProfileCommands({
    p,
    objects,
    sel,
    single,
    singleObj,
    profile,
    presets,
    current,
    selected,
    selectedObjs,
    commit,
    preview: tx.preview,
    finishPreview,
    discardPreview,
    message,
    setProfile,
  })
  const { setSelection, makeGroup } = selectionCommands
  const { patch, patchObjects } = profileCommands
  const topologyCommands = createEditorTopologyCommands({
    projectSelection,
    symmetry,
    single,
    moveTarget,
    active,
    activeNodeList,
    activeNodeSet,
    hasAutoJoint,
    commit,
    patch,
    message,
    select,
    setSelection,
    setNode,
    switchTool,
    setProfile,
    extend,
    setContinueFromStart,
  })
  const cornerCommands = createCornerPreviewCommands({
    p,
    committedProject,
    sel,
    active,
    filletDraft,
    setFilletDraft,
    commit,
    select,
    setNode,
    message,
    discardPreview,
    preview: (next) => tx.preview('corner', next),
    applyPreview: (change) => finishPreview('corner', change),
    selectNodeTarget: () => setMoveTarget('node'),
  })
  const filletTarget = filletDraft
    ? null
    : findCornerTarget({
        parts: p.parts,
        single,
        selected,
        hasSelectedObjects: selectedObjs.length > 0,
        active,
        nodeMode: moveTarget === 'node',
      })
  const sceneVisibilityDisabled =
    (!objects.length && !p.parts.some((part) => part.route) && !hideSceneObjects) ||
    Boolean(tx.kind || rotation || pickMode || pendingRoute) ||
    tool === 'place'
  const close = () => open('')
  const naming = createEditorNamingCommands({
    p,
    wholeGroup,
    single,
    singleObj,
    commit,
    patch,
    patchObjects,
    makeGroup,
    close,
  })
  function history(forward = false, keepFocus = false) {
    if (tx.kind) {
      if (forward) return
      if (filletDraft) cornerCommands.cancelFillet()
      else discardPreview()
      return
    }
    if (!tx.travel(forward)) return
    if (!keepFocus) reset()
    else viewport.current?.clear()
    if (measureMode === 'points') setTool('measure')
  }
  return {
    alignment,
    selectionCommands,
    profileCommands,
    topologyCommands,
    cornerCommands,
    naming,
    history,
    close,
    saveSelectionAsObject,
    sceneVisibilityDisabled,
    filletTarget,
    hasAutoJoint,
    sceneParts,
    visible,
    visibleObjects,
  }
}
export type EditorEditing = ReturnType<typeof useEditorEditing>
