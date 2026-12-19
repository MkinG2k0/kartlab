import { NameForm } from '@/shared/ui'

export type EditorNameTarget = 'name' | 'group' | 'groupName' | 'partName' | 'objectName'

export function isEditorNameTarget(modal: string): modal is EditorNameTarget {
  return (
    modal === 'name' ||
    modal === 'group' ||
    modal === 'groupName' ||
    modal === 'partName' ||
    modal === 'objectName'
  )
}

type Props = {
  target: EditorNameTarget
  initial: string
  close: () => void
  save: (name: string) => void
}

export function EditorNameDialog({ target, initial, close, save }: Props) {
  return (
    <NameForm
      title={
        target === 'group' ? 'Новая группа' : target === 'name' ? 'Название проекта' : 'Изменить название'
      }
      initial={initial}
      action={target === 'group' ? 'Создать' : 'Сохранить'}
      close={close}
      save={save}
    />
  )
}
