import type { EditorProps } from './editorProps'
import type { EditorDrawing } from './useEditorDrawing'
import type { EditorEditing } from './useEditorEditing'
import type { EditorSession } from './useEditorSession'
import { useEditorObjectClipboard } from './useEditorObjectClipboard'
import { useEditorShortcuts } from './useEditorShortcuts'
import type { EditorWorkspaceModes } from './useEditorWorkspaceModes'

export function useEditorViewportShortcuts(
  session: EditorSession,
  drawing: EditorDrawing,
  modes: EditorWorkspaceModes,
  editing: EditorEditing,
  inspectionWorkspace: EditorProps['inspectionWorkspace'],
) {
  const {
    preferences: { axisSettings, settings },
    modal,
    tool,
    tx,
    filletDraft,
    rotation,
    sel,
    moveTarget,
    viewport,
    hideSceneObjects,
    setPickMode,
    open,
    message,
    discardPreview,
  } = session
  const {
    switchTool,
    reset,
    selection: { wholeGroup, single, singleObj },
  } = drawing
  const {
    assembly: { assemblyOpen, completeAndAdvanceAssembly, stepAssemblyBy },
    inspection: { inspectOpen, kinematics, toggleTimelinePlay, stepTimeline },
    measurements: { measureMode, closeMeasurements },
  } = modes
  const {
    history,
    sceneParts,
    visibleObjects,
    alignment: { scenePickMode },
    selectionCommands: { showAllElements, hideSelected, ungroupSelection, setSelection, copy, remove },
    cornerCommands: { applyFillet, cancelFillet },
    topologyCommands: { removeNode },
  } = editing
  const objectClipboard = useEditorObjectClipboard(session, reset)
  useEditorShortcuts(
    {
      modalOpen: Boolean(modal),
      draftKind: tx.kind,
      measureMode,
      hasPickMode: Boolean(scenePickMode),
      hasFilletDraft: Boolean(filletDraft),
      inspectOpen,
      rotating: Boolean(rotation),
      assemblyOpen,
      hasSelection: sel.size > 0,
      renameTarget: wholeGroup ? 'groupName' : single ? 'partName' : singleObj ? 'objectName' : undefined,
      canRemoveNode: Boolean(single && moveTarget === 'node'),
      canUseObjectClipboard: tool === 'select' && moveTarget === 'part' && !kinematics.enabled,
    },
    {
      history,
      cancelPreview: () => {
        if (filletDraft) cancelFillet()
        else discardPreview()
      },
      closeMeasurements,
      frameSelection: () => viewport.current?.frame(true),
      showAll: showAllElements,
      hideSelection: hideSelected,
      toggleLines: () => axisSettings({ lines: !settings.lines }),
      toggleSnap: () => axisSettings({ snap: !settings.snap }),
      handleViewportKey: (event) => viewport.current?.key(event) ?? false,
      cancelPick: () => setPickMode(''),
      applyFillet,
      toggleTimeline: toggleTimelinePlay,
      stepTimeline,
      completeAssemblyStep: completeAndAdvanceAssembly,
      stepAssembly: stepAssemblyBy,
      selectVisible: () =>
        setSelection(
          new Set([
            ...sceneParts.filter((part) => !part.hidden).map((part) => part.id),
            ...(hideSceneObjects ? [] : visibleObjects.map((object) => object.id)),
          ]),
        ),
      ungroup: ungroupSelection,
      openModal: open,
      switchTool,
      beginTransform: (rotate) => {
        if (sel.size) viewport.current?.begin(rotate)
        else message('Выберите деталь или группу')
      },
      copy,
      objectClipboard,
      removeNode,
      remove,
    },
    inspectionWorkspace,
  )
}
