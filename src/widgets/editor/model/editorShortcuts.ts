import type { MeasurementMode } from '@/features/inspect-project'
import type { Tool } from '../lib/view'

export type EditorKey = {
  code: string
  key: string
  command: boolean
  shift: boolean
  alt: boolean
  repeat: boolean
  target: 'range' | 'input' | 'select' | 'button' | 'textarea' | 'other'
}

type ShortcutState = {
  modalOpen: boolean
  draftKind?: 'slider' | 'corner'
  measureMode: MeasurementMode | null
  hasPickMode: boolean
  hasFilletDraft: boolean
  inspectOpen: boolean
  rotating: boolean
  assemblyOpen: boolean
  hasSelection: boolean
  renameTarget: 'groupName' | 'partName' | 'objectName' | undefined
  canRemoveNode: boolean
  canUseObjectClipboard: boolean
}

type ShortcutActions = {
  history: (forward: boolean) => void
  cancelPreview: () => void
  closeMeasurements: () => void
  frameSelection: () => void
  showAll: () => void
  hideSelection: () => void
  toggleLines: () => void
  toggleSnap: () => void
  handleViewportKey: () => boolean
  cancelPick: () => void
  applyFillet: () => void
  toggleTimeline: () => void
  stepTimeline: (delta: number) => void
  completeAssemblyStep: () => void
  stepAssembly: (direction: 1 | -1) => void
  selectVisible: () => void
  ungroup: () => void
  openModal: (
    name: 'group' | 'addObject' | NonNullable<ShortcutState['renameTarget']>,
  ) => void
  switchTool: (tool: Tool) => void
  beginTransform: (rotate: boolean) => void
  copy: () => void
  objectClipboard: (operation: 'copy' | 'cut' | 'paste') => boolean
  removeNode: () => void
  remove: () => void
}

// Return true only if the editor owns this event and the browser default must be suppressed.
export function dispatchEditorShortcut(
  input: EditorKey,
  state: ShortcutState,
  actions: ShortcutActions,
): boolean {
  const { code, key, command, shift, alt, repeat, target } = input
  if (
    !state.modalOpen &&
    state.draftKind === 'slider' &&
    target === 'range' &&
    command &&
    (code === 'KeyZ' || code === 'KeyY')
  ) {
    actions.history(code === 'KeyY' || shift)
    return true
  }
  if (!state.modalOpen && state.draftKind && key === 'Escape') {
    actions.cancelPreview()
    return true
  }
  if (
    state.modalOpen ||
    target === 'input' ||
    target === 'range' ||
    target === 'select' ||
    target === 'textarea'
  )
    return false

  if (state.measureMode) {
    if (code === 'Escape') actions.closeMeasurements()
    else if (command && code === 'KeyZ') actions.history(shift)
    else if (command && code === 'KeyY') actions.history(true)
    else if (!command && code === 'KeyF') actions.frameSelection()
    else if (!command && !shift && code === 'KeyH') {
      if (alt) actions.showAll()
      else if (state.hasSelection) actions.hideSelection()
    } else if (!command && code === 'KeyJ') {
      if (!repeat) actions.toggleLines()
    } else if (!command && code === 'KeyS') actions.toggleSnap()
    else
      return (
        state.measureMode === 'points' &&
        !command &&
        actions.handleViewportKey()
      )
    return true
  }

  if (code === 'Escape' && state.hasPickMode) {
    actions.cancelPick()
    return true
  }
  if (state.hasFilletDraft && (key === 'Enter' || code === 'NumpadEnter')) {
    actions.applyFillet()
    return true
  }
  const actionSpace =
    code === 'Space' && target !== 'button'
  const direction = code === 'ArrowRight' ? 1 : code === 'ArrowLeft' ? -1 : 0
  if (state.inspectOpen && !state.rotating && !command) {
    if (actionSpace) {
      if (!repeat) actions.toggleTimeline()
      return true
    }
    if (direction) {
      actions.stepTimeline(direction * (shift ? 0.05 : 0.01))
      return true
    }
  }

  if (state.assemblyOpen) {
    if (!command && actionSpace) {
      if (!repeat) actions.completeAssemblyStep()
      return true
    }
    if (!command && direction) {
      actions.stepAssembly(direction)
      return true
    }
    if (!command && code === 'KeyF') {
      actions.frameSelection()
      return true
    }
    if (command || code !== 'KeyJ') return false
  }

  if (!command && code === 'KeyJ') {
    if (!repeat) actions.toggleLines()
    return true
  }
  if (!command && !shift && code === 'KeyH') {
    if (!repeat) (alt ? actions.showAll : actions.hideSelection)()
    return true
  }
  if (actions.handleViewportKey()) return true
  if (command && !alt && !shift && (code === 'KeyC' || code === 'KeyX' || code === 'KeyV')) {
    if (!state.canUseObjectClipboard || state.draftKind || state.hasPickMode || state.rotating) return false
    if (repeat) return true
    return actions.objectClipboard(code === 'KeyC' ? 'copy' : code === 'KeyX' ? 'cut' : 'paste')
  }
  if (command && code === 'KeyZ') actions.history(shift)
  else if (command && code === 'KeyY') actions.history(true)
  else if (command && code === 'KeyA') actions.selectVisible()
  else if (command && code === 'KeyG') {
    if (state.hasSelection) {
      if (shift) actions.ungroup()
      else actions.openModal('group')
    }
  } else if (command) return false
  else if (code === 'KeyV') actions.switchTool('select')
  else if (code === 'KeyL') actions.switchTool('line')
  else if (code === 'KeyB') actions.switchTool('curve')
  else if (code === 'KeyP') actions.switchTool('pen')
  else if (code === 'KeyM') actions.switchTool('measure')
  else if (code === 'KeyO' || (code === 'KeyA' && shift))
    actions.openModal('addObject')
  else if (code === 'KeyS') actions.toggleSnap()
  else if (code === 'KeyF') actions.frameSelection()
  else if (code === 'KeyG' || code === 'KeyR')
    actions.beginTransform(code === 'KeyR')
  else if (code === 'KeyD' && shift) actions.copy()
  else if (code === 'F2') {
    if (!state.renameTarget) return false
    actions.openModal(state.renameTarget)
  } else if (code === 'Delete' || code === 'Backspace') {
    if (state.canRemoveNode) actions.removeNode()
    else actions.remove()
  } else return false
  return true
}
