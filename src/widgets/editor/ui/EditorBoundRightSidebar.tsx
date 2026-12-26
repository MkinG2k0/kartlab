import { syncObjectMirrors } from '@/entities/project/catalog'
import type { EditorViewContext } from '../model/editorViewContext'
import { EditorRightSidebar } from './EditorRightSidebar'

import { editorPartInspectorBindings } from './editorPartInspectorBindings'

export function EditorBoundRightSidebar(context: EditorViewContext) {
  const { props, session, drawing, modes, editing } = context
  const { inspectionWorkspace, template, onOpenCustomBuilder } = props
  const {
    p,
    sel,
    objects,
    tool,
    custom,
    setCustom,
    viewport,
    moveTarget,
    pickMode,
    setPickMode,
    setHoveredParam,
    message,
    open,
    commit,
    tx,
    setLeftTab,
    panels: {
      right,
      rightWidth,
      setRightWidth,
      resizingPanel,
      startPanelResize,
      handleResizerKey,
      left,
      toggleLeft,
    },
  } = session
  const {
    reset,
    switchTool,
    placement: { placing, setPlacing, setPlacingTwoPoint, setRepositionId },
    selection: { selected, selectedObjs, singleObj, active, selectNode, wholeGroup },
  } = drawing
  const {
    inspection,
    assembly: { assemblyOpen },
    measurements: {
      measureMode,
      changeMeasurementMode,
      measurePlane,
      updateMeasurementPlane,
      activeMeasurement,
      measureOffset,
      selectedPin,
      updateMeasurementOffset,
      currentReading,
      selectedReading,
      savedReadings,
      matchingMeasurementPin,
      pinMeasurement,
      selectedMeasurementId,
      setSelectedMeasurementId,
      measurementPins,
      closeMeasurements,
    },
  } = modes
  const {
    saveSelectionAsObject,
    selectionCommands: { ungroupSelection },
    profileCommands: { patchObjects, previewObjectParams, sliderEvents },
    topologyCommands: { unlinkSymmetry, unbindSelection },
  } = editing
  return (
    <EditorRightSidebar
      projectId={p.id}
      panel={{ right, rightWidth, setRightWidth, resizingPanel, startPanelResize, handleResizerKey }}
      assemblyOpen={assemblyOpen}
      workspace={inspectionWorkspace ? inspection : undefined}
      templateInspector={template?.showInspector ? { content: template.inspector } : undefined}
      measurements={
        measureMode
          ? {
              mode: measureMode,
              changeMode: changeMeasurementMode,
              plane: measurePlane,
              changePlane: updateMeasurementPlane,
              offset:
                activeMeasurement?.kind === 'points'
                  ? measureOffset
                  : selectedPin?.kind === 'points'
                    ? selectedPin.offset
                    : undefined,
              changeOffset: updateMeasurementOffset,
              current: currentReading,
              selected: selectedReading,
              saved: savedReadings,
              showSaved: !left,
              canPin: Boolean(currentReading?.overlay && !matchingMeasurementPin),
              pin: pinMeasurement,
              remove: (id) => {
                if (selectedMeasurementId === id) setSelectedMeasurementId(undefined)
                commit({ measurements: measurementPins.filter((entry) => entry.id !== id) })
              },
              close: closeMeasurements,
              onOpenLeftList: () => {
                toggleLeft(true)
                setLeftTab('measurements')
              },
            }
          : undefined
      }
      tools={{
        tool,
        selectedCount: sel.size,
        reset,
        placement: placing
          ? {
              placing,
              custom,
              setCustom,
              reset,
              place: () => viewport.current?.place(custom),
            }
          : undefined,
        object: singleObj
          ? {
              object: singleObj,
              parts: p.parts,
              objects,
              links: p.links,
              moveTarget,
              activeNode: active,
              pickMode,
              sliderEvents,
              selectNode,
              setPickMode,
              patchObjects,
              previewObjectParams,
              setHoveredParam,
              message,
              rename: () => open('objectName'),
              onOpenCustomBuilder,
              unlinkSymmetry,
              unbindSelection,
              onLinks: (links) => commit({ links }),
              reposition: () => {
                const { id, pos: _pos, ...draft } = singleObj
                switchTool('place')
                setRepositionId(id)
                setPlacing(draft)
                setPlacingTwoPoint(true)
              },
              onFitShock: (fitted) =>
                commit({
                  objects: syncObjectMirrors(
                    objects.map((o) => (o.id === fitted.id ? fitted : o)),
                    new Set([fitted.id]),
                  ),
                }),
              onCreateGroup: () => open('group'),
              ungroupSelection,
            }
          : undefined,
        objectSelection:
          selectedObjs.length > 0 && !selected.length
            ? {
                objects: selectedObjs,
                group: wholeGroup ? { name: p.groups[wholeGroup], rename: () => open('groupName') } : undefined,
                onCreateGroup: () => open('group'),
                ungroupSelection,
                unlinkSymmetry,
                patchObjects,
                saveAsTemplate: template
                  ? undefined
                  : {
                      disabled: !!tx.kind,
                      run: () => saveSelectionAsObject(wholeGroup ? p.groups[wholeGroup] : undefined),
                    },
              }
            : undefined,
        parts: editorPartInspectorBindings(context),
      }}
    />
  )
}
