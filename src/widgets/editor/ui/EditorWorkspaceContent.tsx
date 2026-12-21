import { Cloud } from 'lucide-react'
import type { EditorViewContext } from '../model/editorViewContext'
import { EditorChrome } from './EditorChrome'
import { EditorWorkArea, EditorWorkspaceLayout } from './EditorWorkspaceLayout'
import { EditorStatusBar } from './EditorStatusBar'
import { EditorBoundLeftSidebar } from './EditorBoundLeftSidebar'
import { EditorBoundSceneViewport } from './EditorBoundSceneViewport'
import { EditorBoundRightSidebar } from './EditorBoundRightSidebar'
import { EditorBoundDialogs } from './EditorBoundDialogs'

export function EditorWorkspaceContent(context: EditorViewContext) {
  const { props, session, drawing, modes, editing } = context
  const {
    failed,
    profileOwner,
    profileStatus,
    back,
    template,
    openReport,
    openPhoto,
    openPublish,
    mcpStatus,
    mcpLogCount = 0,
    onOpenMcp,
    inspectionWorkspace,
  } = props
  const {
    p,
    cad,
    tx,
    sel,
    rotation,
    viewport,
    modal,
    open,
    tool,
    hideSceneObjects,
    pickMode,
    setPickMode,
    symmetry,
    setSymmetry,
    penCount,
    zoomSteps,
    coords,
    preferences: {
      settings,
      axisSettings,
      projection3d,
      changeProjection3d,
      toolbarIconsOnly,
      setToolbarIconsOnly,
    },
    panels: { left, right, toggleLeft, toggleRight, workRef, resizingPanel, leftWidth, rightWidth },
  } = session
  const hist = tx.history
  const { switchTool } = drawing
  const {
    assembly: { assemblyOpen, assemblySummary },
    inspection: { inspectOpen, inspectTab },
    measurements: { measureMode },
    openAssembly,
    openInspect,
    toggleMeasurements,
    openInspectionPage,
  } = modes
  const {
    history,
    hasAutoJoint,
    sceneVisibilityDisabled,
    selectionCommands: { copy, remove, setSceneObjectsHidden },
    topologyCommands: { toggleAutoJoint },
  } = editing
  return (
    <EditorWorkspaceLayout inspectionWorkspace={Boolean(inspectionWorkspace)}>
      {!inspectionWorkspace && (
        <EditorChrome
          project={{
            projectName: p.name,
            failed,
            profileOwner,
            back,
            openReport,
            template: template ? { show: template.showInspector, toggle: template.toggleInspector } : undefined,
            openPhoto: openPhoto && (() => openInspectionPage(openPhoto)),
            openPublish: openPublish && (() => openInspectionPage(openPublish)),
          }}
          mcp={{ mcpStatus, mcpLogCount, onOpenMcp }}
          panels={{ left, right, toggleLeft, toggleRight }}
          preferences={{
            settings,
            axisSettings,
            projection3d,
            changeProjection3d,
            toolbarIconsOnly,
            setToolbarIconsOnly,
          }}
          modes={{
            measureMode: Boolean(measureMode),
            toggleMeasurements,
            assemblyOpen,
            assemblySummary,
            openAssembly,
            inspectOpen,
            openInspect,
          }}
          session={{
            tool,
            modal,
            penCount,
            hasSelection: sel.size > 0,
            rotating: Boolean(rotation),
            preview: Boolean(tx.kind),
            picking: Boolean(pickMode),
            historyStack: hist,
            travelHistory: history,
            viewport,
          }}
          commands={{
            openModal: open,
            switchTool,
            duplicateSelection: copy,
            removeSelection: remove,
            symmetric: symmetry.enabled,
            toggleSymmetry: () => {
              setPickMode('')
              setSymmetry((prev) => ({ ...prev, enabled: !prev.enabled }))
            },
            toggleAutoJoint,
          }}
          objects={{
            hidden: hideSceneObjects,
            visibilityDisabled: sceneVisibilityDisabled,
            setHidden: setSceneObjectsHidden,
          }}
          joints={{ auto: hasAutoJoint, exists: Boolean(p.joints?.length), calculation: cad }}
        />
      )}
      {!inspectionWorkspace && !template && profileOwner && (
        <div className="profile-save-status" role="status">
          <Cloud size={16} aria-hidden />
          <span>{profileStatus || 'Проект в профиле · проверяем синхронизацию…'}</span>
        </div>
      )}
      <EditorWorkArea
        panel={{ workRef, resizingPanel, leftWidth, rightWidth }}
        inspectionMode={inspectionWorkspace ? inspectTab : undefined}
      >
        <EditorBoundLeftSidebar {...context} />
        <EditorBoundSceneViewport {...context} />
        <EditorBoundRightSidebar {...context} />
      </EditorWorkArea>
      {!inspectionWorkspace && <EditorStatusBar settings={settings} zoomSteps={zoomSteps} coords={coords} />}
      <EditorBoundDialogs {...context} />
    </EditorWorkspaceLayout>
  )
}
