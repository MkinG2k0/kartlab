import type { EditorProps } from '../model/editorProps'
import { useEditorDrawing } from '../model/useEditorDrawing'
import { useEditorEditing } from '../model/useEditorEditing'
import { useEditorMcpCommands } from '../model/useEditorMcpCommands'
import { useEditorSession } from '../model/useEditorSession'
import { useEditorViewportBridge } from '../model/useEditorViewportBridge'
import { useEditorWorkspaceModes } from '../model/useEditorWorkspaceModes'
import { EditorWorkspaceContent } from './EditorWorkspaceContent'
import './editor.css'

export default function Editor(props: EditorProps) {
  const { project: committedProject, customObjects, onOpenCustomBuilder, registerMcpEditor } = props
  const session = useEditorSession(props)
  const drawing = useEditorDrawing(session)
  const modes = useEditorWorkspaceModes(session, drawing, props)
  const editing = useEditorEditing(session, drawing, modes, {
    committedProject,
    customObjects,
    onOpenCustomBuilder,
  })
  const { orientView } = useEditorViewportBridge(session, drawing, modes, editing, props)
  const {
    p,
    objects,
    tx,
    cad,
    symmetry,
    setSymmetry,
    sel,
    viewport,
    commit,
    message,
    preferences: { settings, viewSettings, axisSettings },
    exporting: { busy, setBusy, setStepProgress },
  } = session
  const {
    selectionCommands: { setSelection },
    history,
  } = editing
  useEditorMcpCommands(registerMcpEditor, {
    committedProject,
    scene: p,
    objects,
    tx,
    cad,
    busy,
    setBusy,
    setStepProgress,
    settings,
    workingSettings: viewSettings.working,
    axisSettings,
    symmetry,
    setSymmetry,
    selection: sel,
    setSelection,
    viewport,
    orientView,
    inspection: modes.inspection,
    commit,
    message,
    history,
  })
  return <EditorWorkspaceContent {...{ props, session, drawing, modes, editing, orientView }} />
}
