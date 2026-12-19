import { useRef } from 'react'
import { captureObjectClipboard, pasteObjectClipboard, withoutSelection, type ObjectClipboard } from '@/features/edit-project'
import type { EditorSession } from './useEditorSession'

export function useEditorObjectClipboard(
  { p, sel, objects, tx, message, select, preferences: { settings }, setMoveTarget }: EditorSession,
  reset: () => void,
) {
  const buffer = useRef<ObjectClipboard | undefined>(undefined)
  return (operation: 'copy' | 'cut' | 'paste'): boolean => {
    if (operation === 'paste' ? !buffer.current : !sel.size) return false
    try {
      if (operation === 'paste') {
        const saved = buffer.current!
        const next = pasteObjectClipboard(saved, p, settings.plane === 'YZ')
        tx.commit(next.change)
        saved.pasted++
        setMoveTarget('part')
        select(next.ids)
        message('Вставлено')
      } else {
        const snapshot = captureObjectClipboard(p, sel, operation === 'cut')
        if (!snapshot) return false
        if (operation === 'cut') {
          tx.commit(withoutSelection({ ...snapshot.source, project: p, objects }))
          reset()
        }
        buffer.current = snapshot
        message(operation === 'cut' ? 'Вырезано' : 'Скопировано')
      }
    } catch (error) {
      message(error instanceof Error ? error.message : 'Не удалось изменить детали')
    }
    return true
  }
}
