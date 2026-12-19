import type { ComponentProps } from 'react'
import { Help } from '@/features/project-help'
import { AddObjectModal } from './AddObjectModal'
import { EditorExportDialog } from './EditorExportDialog'
import { EditorNameDialog, isEditorNameTarget, type EditorNameTarget } from './EditorNameDialog'
import { JointDialog } from './JointDialog'

type Props = {
  modal: string
  close: () => void
  joints: Omit<ComponentProps<typeof JointDialog>, 'close'>
  name: {
    initial: (target: EditorNameTarget) => string
    save: (target: EditorNameTarget, value: string) => void
  }
  catalog: Omit<ComponentProps<typeof AddObjectModal>, 'close'>
  output: Omit<ComponentProps<typeof EditorExportDialog>, 'close'>
}

export function EditorDialogs({ modal, close, joints, name, catalog, output }: Props) {
  switch (modal) {
    case 'help':
    case 'keys':
      return <Help keys={modal === 'keys'} close={close} />
    case 'joints':
      return <JointDialog {...joints} close={close} />
    case 'addObject':
      return <AddObjectModal {...catalog} close={close} />
    case 'export':
      return <EditorExportDialog {...output} close={close} />
    default:
      return isEditorNameTarget(modal) ? (
        <EditorNameDialog
          target={modal}
          initial={name.initial(modal)}
          close={close}
          save={(value) => name.save(modal, value)}
        />
      ) : null
  }
}
