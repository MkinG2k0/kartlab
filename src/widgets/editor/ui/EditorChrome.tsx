import type { ComponentProps, RefObject } from 'react'
import type { useProjectTransactions } from '@/features/edit-project'
import type { useJoints } from '@/features/manufacturing'
import type { Tool, View } from '../lib/view'
import type { useEditorPanels } from '../model/useEditorPanels'
import type { useEditorPreferences } from '../model/useEditorPreferences'
import { EditorHeader } from './EditorHeader'
import { EditorToolbar } from './EditorToolbar'

type Header = ComponentProps<typeof EditorHeader>
type Toolbar = ComponentProps<typeof EditorToolbar>
type Props = {
  project: Pick<Header, 'projectName' | 'template' | 'failed' | 'profileOwner' | 'back' | 'openReport' | 'openPhoto' | 'openPublish'>
  mcp: Pick<Header, 'mcpStatus' | 'mcpLogCount' | 'onOpenMcp'>
  panels: Pick<ReturnType<typeof useEditorPanels>, 'left' | 'right' | 'toggleLeft' | 'toggleRight'>
  preferences: Pick<
    ReturnType<typeof useEditorPreferences>,
    | 'settings'
    | 'axisSettings'
    | 'projection3d'
    | 'changeProjection3d'
    | 'toolbarIconsOnly'
    | 'setToolbarIconsOnly'
  >
  modes: Pick<
    Header,
    | 'measureMode'
    | 'toggleMeasurements'
    | 'assemblyOpen'
    | 'assemblySummary'
    | 'openAssembly'
    | 'inspectOpen'
    | 'openInspect'
  >
  session: {
    tool: Tool
    modal: string
    penCount: number
    hasSelection: boolean
    rotating: boolean
    preview: boolean
    picking: boolean
    historyStack: ReturnType<typeof useProjectTransactions>['history']
    travelHistory: (forward?: boolean) => void
    viewport: RefObject<View | null>
  }
  commands: Pick<
    Toolbar,
    'switchTool' | 'duplicateSelection' | 'removeSelection' | 'symmetric' | 'toggleSymmetry' | 'toggleAutoJoint'
  > & { openModal: (name: string) => void }
  objects: {
    hidden: boolean
    visibilityDisabled: boolean
    setHidden: (hidden: boolean) => void
  }
  joints: {
    auto: boolean
    exists: boolean
    calculation: Pick<ReturnType<typeof useJoints>, 'warnings' | 'pending' | 'progress' | 'plan'>
  }
}

export function EditorChrome({
  project,
  mcp,
  panels,
  preferences,
  modes,
  session,
  commands,
  objects,
  joints,
}: Props) {
  const { left, right, toggleLeft, toggleRight } = panels
  const { settings, axisSettings, projection3d, changeProjection3d, toolbarIconsOnly, setToolbarIconsOnly } =
    preferences
  const {
    tool,
    modal,
    penCount,
    hasSelection,
    rotating,
    preview,
    picking,
    historyStack,
    travelHistory,
    viewport,
  } = session
  const {
    openModal,
    switchTool,
    duplicateSelection,
    removeSelection,
    symmetric,
    toggleSymmetry,
    toggleAutoJoint,
  } = commands
  const pen = tool === 'pen'
  return (
    <>
      <EditorHeader
        {...project}
        {...mcp}
        {...modes}
        iconsOnly={toolbarIconsOnly && !project.template}
        rename={() => openModal('name')}
        left={left}
        toggleList={() => toggleLeft(!left)}
        history={{
          pen,
          canUndo: pen ? Boolean(penCount) : Boolean(preview || historyStack.undo.length),
          canRedo: pen ? Boolean(viewport.current?.canRedoPen()) : !preview && !!historyStack.redo.length,
          undoCount: historyStack.undo.length,
          redoCount: historyStack.redo.length,
          undo: () => (pen ? viewport.current?.undoPen() : travelHistory()),
          redo: () => (pen ? viewport.current?.redoPen() : travelHistory(true)),
        }}
        showKeys={() => openModal('keys')}
        showHelp={() => openModal('help')}
        openExport={() => openModal('export')}
      />
      <EditorToolbar
        hidden={modes.assemblyOpen || modes.measureMode}
        left={left}
        right={right}
        toggleLeft={() => {
          toggleLeft(!left)
          if (window.innerWidth <= 760) toggleRight(false)
        }}
        toggleRight={() => {
          toggleRight(!right)
          if (window.innerWidth <= 760) toggleLeft(false)
        }}
        tool={tool}
        switchTool={switchTool}
        addingObject={modal === 'addObject' || tool === 'place'}
        addObject={() => openModal('addObject')}
        hasSelection={hasSelection}
        rotating={rotating}
        moveSelection={() => viewport.current?.begin(false)}
        rotateSelection={() =>
          rotating ? viewport.current?.clear() : viewport.current?.begin(true, -1, undefined, true)
        }
        duplicateSelection={duplicateSelection}
        removeSelection={removeSelection}
        settings={settings}
        axisSettings={axisSettings}
        projection3d={projection3d}
        setProjection3d={changeProjection3d}
        iconsOnly={toolbarIconsOnly}
        setIconsOnly={setToolbarIconsOnly}
        viewPresets={
          !modes.inspectOpen && !project.template
            ? {
                objectsHidden: objects.hidden,
                visibilityDisabled: objects.visibilityDisabled,
                setObjectsHidden: objects.setHidden,
                cutsDisabled: preview || rotating || picking || tool !== 'select',
                openCutReview: project.openReport,
              }
            : undefined
        }
        symmetric={symmetric}
        toggleSymmetry={toggleSymmetry}
        hasAutoJoint={joints.auto}
        jointStatus={
          joints.exists
            ? {
                warnings: joints.calculation.warnings.length,
                pending: joints.calculation.pending,
                progress: joints.calculation.progress,
                joints: joints.calculation.plan.count,
                caps: joints.calculation.plan.caps,
              }
            : undefined
        }
        toggleAutoJoint={toggleAutoJoint}
        openJoints={() => openModal('joints')}
      />
    </>
  )
}
