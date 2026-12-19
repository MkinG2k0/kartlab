import { useEffect } from 'react'
import { hasActiveModal } from '@/shared/ui'
import { dispatchEditorShortcut, type EditorKey } from './editorShortcuts'

function targetKind(target: EventTarget | null): EditorKey['target'] {
  if (target instanceof HTMLInputElement)
    return target.type === 'range' ? 'range' : 'input'
  if (target instanceof HTMLSelectElement) return 'select'
  if (target instanceof HTMLButtonElement) return 'button'
  if (target instanceof HTMLTextAreaElement ||
      (target instanceof HTMLElement && target.isContentEditable)) return 'textarea'
  return 'other'
}

type State = Parameters<typeof dispatchEditorShortcut>[1]
type Actions = Omit<
  Parameters<typeof dispatchEditorShortcut>[2],
  'handleViewportKey'
> & {
  handleViewportKey: (event: KeyboardEvent) => boolean
}

export function useEditorShortcuts(state: State, actions: Actions, inspectionOnly?: { active: boolean }) {
  // Like the original listener, capture this render's selection, mode and callbacks.
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      // Local controls own handled keys; dialogs outside Editor own their entire scope.
      if (event.defaultPrevented || event.isComposing || hasActiveModal()) return
      if (inspectionOnly) {
        if (!inspectionOnly.active || event.altKey || event.ctrlKey || event.metaKey || targetKind(event.target) !== 'other') return
        if (event.code === 'KeyF') actions.frameSelection()
        else if (event.code === 'Space' && !event.repeat) actions.toggleTimeline()
        else return
        event.preventDefault()
        return
      }
      const handled = dispatchEditorShortcut(
        {
          code: event.code,
          key: event.key,
          command: event.ctrlKey || event.metaKey,
          shift: event.shiftKey,
          alt: event.altKey,
          repeat: event.repeat,
          target: targetKind(event.target),
        },
        state,
        {
          ...actions,
          handleViewportKey: () => actions.handleViewportKey(event),
        },
      )
      if (handled) event.preventDefault()
    }
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  })
}
