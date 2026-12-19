import type { EditorViewContext } from '../model/editorViewContext'
import { EMPTY_EDITOR_OBJECTS } from '../model/useEditorSession'
import { EditorLeftSidebar } from './EditorLeftSidebar'

export function EditorBoundLeftSidebar({ props, session, drawing, modes, editing }: EditorViewContext) {
  const { inspectionWorkspace, template } = props
  const {
    p,
    objects,
    sel,
    open,
    hideSceneObjects,
    fold,
    foldSections,
    collapse,
    setFoldSections,
    treeListRef,
    leftTab,
    setLeftTab,
    commit,
    preferences: { changeAddTab },
    panels: { left, leftWidth, setLeftWidth, resizingPanel, startPanelResize, handleResizerKey },
  } = session
  const {
    selection: { wholeGroup },
    switchTool,
  } = drawing
  const {
    toggleMeasurements,
    assembly: {
      assemblyOpen,
      assemblyPlan,
      assemblySummary,
      currentAssemblyStep,
      assemblyDoneSet,
      toggleAssemblyGroupDone,
      toggleAssemblyStepDone,
      jumpToAssemblyStep,
    },
    measurements: {
      measureMode,
      savedReadings,
      selectedMeasurementId,
      changeMeasurementMode,
      measurementPins,
      selectSavedMeasurement,
      setSelectedMeasurementId,
    },
  } = modes
  const {
    sceneParts,
    selectionCommands: { pick, visibility, ungroupSelection, setSelection },
  } = editing
  if (inspectionWorkspace || !left) return null
  return (
    <EditorLeftSidebar
      panel={{ leftWidth, setLeftWidth, resizingPanel, startPanelResize, handleResizerKey }}
      footer={template?.leftFooter}
      tree={
        assemblyOpen
          ? {
              mode: 'assembly',
              props: {
                plan: assemblyPlan,
                summary: assemblySummary,
                selected: sel,
                currentStep: currentAssemblyStep,
                doneSet: assemblyDoneSet,
                fold,
                foldSections,
                collapse,
                setFoldSections,
                listRef: treeListRef,
                toggleGroupDone: toggleAssemblyGroupDone,
                toggleStepDone: toggleAssemblyStepDone,
                jumpToStep: jumpToAssemblyStep,
              },
            }
          : {
              mode: 'project',
              tabs: {
                tab: leftTab,
                partCount: p.parts.length + objects.length,
                measurementCount: savedReadings.length,
                chooseTab: setLeftTab,
              },
              measurements: {
                active: Boolean(measureMode),
                readings: savedReadings,
                selectedMeasurementId,
                activate: toggleMeasurements,
                start: (mode) => {
                  if (!measureMode) toggleMeasurements()
                  changeMeasurementMode(mode)
                },
                select: (id) => {
                  const pin = measurementPins.find((item) => item.id === id)
                  if (pin) selectSavedMeasurement(pin)
                },
                remove: (id) => {
                  if (selectedMeasurementId === id) setSelectedMeasurementId(undefined)
                  commit({ measurements: measurementPins.filter((entry) => entry.id !== id) })
                },
                removeAll: () => {
                  setSelectedMeasurementId(undefined)
                  commit({ measurements: [] })
                },
              },
              parts: {
                parts: sceneParts,
                groups: p.groups,
                objects: hideSceneObjects ? EMPTY_EDITOR_OBJECTS : objects,
                selected: sel,
                wholeGroup,
                fold,
                foldSections,
                collapse,
                setFoldSections,
                pick,
                visibility,
                group: () => open('group'),
                ungroup: ungroupSelection,
                rename: (id, kind) => {
                  setSelection(new Set([id]))
                  open(kind === 'part' ? 'partName' : 'objectName')
                },
                addLine: () => switchTool('line'),
                addObject: (tab) => {
                  changeAddTab(tab)
                  open('addObject')
                },
              },
            }
      }
    />
  )
}
