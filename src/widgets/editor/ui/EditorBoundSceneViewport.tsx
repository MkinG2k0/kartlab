import type { EditorViewContext } from '../model/editorViewContext'
import { EditorSceneViewport } from './EditorSceneViewport'

export function EditorBoundSceneViewport({
  props,
  session,
  drawing,
  modes,
  editing,
  orientView,
}: EditorViewContext) {
  const { template, inspectionWorkspace } = props
  const {
    p,
    objects,
    sel,
    select,
    rotation,
    canvas,
    viewport,
    noGL,
    note,
    status,
    tool,
    hideSceneObjects,
    pickMode,
    setPickMode,
    symmetry,
    setSymmetry,
    penCount,
    gizmoSpace,
    setGizmoSpace,
    refEdgeName,
    moveTarget,
    setMoveTarget,
    preferences: { settings, axisSettings, viewSettings },
  } = session
  const {
    selection: { single, singleObj, active, selected, coincident, selectNode, canBindNode, hasSelectedPin },
    placement: { pendingRoute, placing },
    reset,
  } = drawing
  const {
    assembly,
    inspection,
    measurements: { measureMode },
  } = modes
  const { inspectOpen } = inspection
  const { assemblyOpen } = assembly
  const {
    sceneVisibilityDisabled,
    alignment: { scenePickMode, activeAlignment, cancelAlignment },
    selectionCommands: { setSceneObjectsHidden },
    topologyCommands: { mirrorSelection, bindCurrentNode, unbindSelection },
  } = editing
  return (
    <EditorSceneViewport
      canvas={canvas}
      viewport={viewport}
      controls={{
        settings,
        cameraView: viewSettings.view,
        axisSettings,
        orient: orientView,
        showMeasurementSettings: Boolean(measureMode) && !assemblyOpen,
        objectVisibility:
          !assemblyOpen && !measureMode && !inspectOpen && !template
            ? {
                hidden: hideSceneObjects,
                disabled: sceneVisibilityDisabled,
                toggle: () => setSceneObjectsHidden(!hideSceneObjects),
              }
            : undefined,
      }}
      showLines={settings.lines}
      noGL={noGL}
      note={note}
      workspace={Boolean(inspectionWorkspace)}
      inspection={inspection}
      assembly={assembly}
      pickedObject={singleObj}
      pickMode={pickMode}
      scenePickMode={scenePickMode}
      setPickMode={setPickMode}
      symmetry={symmetry}
      setSymmetry={setSymmetry}
      mirrorSelection={mirrorSelection}
      selection={sel}
      select={select}
      rotation={rotation}
      allRound={selected.length > 0 && selected.every((part) => part.round)}
      move={{
        gizmoSpace,
        setGizmoSpace,
        refEdgeName,
        moveTarget,
        part: single
          ? {
              move: setMoveTarget,
              bind: canBindNode ? { count: coincident.length, apply: bindCurrentNode } : undefined,
            }
          : undefined,
        object: singleObj ? { value: singleObj, parts: p.parts, activeNode: active, selectNode } : undefined,
        unbind: hasSelectedPin ? unbindSelection : undefined,
      }}
      hint={{
        alignmentPlane: activeAlignment?.plane,
        cancelAlignment,
        status,
        tool,
        pendingRouteName: pendingRoute?.name,
        placingName: placing?.name,
        snap: settings.snap,
        hasItems: Boolean(p.parts.length || objects.length),
        penCount,
        reset,
      }}
    />
  )
}
