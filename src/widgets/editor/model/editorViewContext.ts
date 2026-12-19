import type { CameraView } from '@/shared/lib/viewport'
import type { EditorProps } from './editorProps'
import type { EditorDrawing } from './useEditorDrawing'
import type { EditorEditing } from './useEditorEditing'
import type { EditorSession } from './useEditorSession'
import type { EditorWorkspaceModes } from './useEditorWorkspaceModes'

export type EditorViewContext = {
  props: EditorProps
  session: EditorSession
  drawing: EditorDrawing
  modes: EditorWorkspaceModes
  editing: EditorEditing
  orientView: (view: CameraView) => void
}
