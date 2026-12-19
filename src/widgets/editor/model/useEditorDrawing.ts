import type { Profile } from '@/entities/project'
import type { Tool } from '../lib/view'
import { emptyEditorSelection, type EditorSession } from './useEditorSession'
import { useEditorPartSelection } from './useEditorPartSelection'
import { useEditorPlacement } from './useEditorPlacement'

export function useEditorDrawing(session: EditorSession) {
  const {
    p,
    objects,
    sel,
    moveTarget,
    setMoveTarget,
    preferences: { settings },
    symmetry,
    tool,
    profile,
    continuing,
    continueFromStart,
    commit,
    message,
    select,
    setTool,
    setHideSceneObjects,
    extend,
    setContinueFromStart,
    open,
    viewport,
    discardPreview,
  } = session
  const selection = useEditorPartSelection({ p, objects, sel, moveTarget, setMoveTarget })
  const { selected, setNode } = selection
  const current: Profile = selected[0] ?? profile
  const placement = useEditorPlacement({
    p,
    objects,
    settings,
    symmetry,
    tool,
    profile,
    continuing,
    continueFromStart,
    commit,
    message,
    select,
    setNode,
    setMoveTarget,
    setTool,
    switchTool,
    setHideSceneObjects,
    extend,
    setContinueFromStart,
    close: () => open(''),
    clearViewport: () => viewport.current?.clear(),
  })
  const { setPlacing, setPlacingTwoPoint, setRepositionId, setPendingRoute } = placement
  function reset() {
    discardPreview()
    viewport.current?.clear()
    setNode(0)
    setMoveTarget('part')
    extend(undefined)
    setPlacing(undefined)
    setPlacingTwoPoint(false)
    setRepositionId(null)
    setPendingRoute(null)
    setContinueFromStart(false)
    select(emptyEditorSelection())
    setTool('select')
  }
  function switchTool(t: Tool) {
    if (tool === 'pen' && t === 'pen') return
    discardPreview()
    viewport.current?.clear()
    if (t !== 'place') {
      setPlacing(undefined)
      setPlacingTwoPoint(false)
      setRepositionId(null)
    }
    setNode(0)
    setMoveTarget('part')
    extend(undefined)
    if (t !== 'place') setPlacing(undefined)
    if (t !== 'pen') setPendingRoute(null)
    setContinueFromStart(false)
    setTool(t)
    if (t !== 'select') select(emptyEditorSelection())
  }
  return { selection, placement, current, reset, switchTool }
}
export type EditorDrawing = ReturnType<typeof useEditorDrawing>
