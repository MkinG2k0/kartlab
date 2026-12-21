import { useRef, useState } from 'react'
import { uid, type CustomObjectDef, type Project } from '@/entities/project'
import type { ProjectPatch } from '@/entities/project/repository'
import { Modal, NameForm } from '@/shared/ui'
import type { ProjectsWorkspace } from './ProjectWorkspace'

export type ProjectsDialog =
  | { kind: 'new' | 'rename' | 'delete' | 'copy' | 'transfer'; item: Project }
  | { kind: 'deleteCustom'; item: CustomObjectDef }

type Props = {
  dialog?: ProjectsDialog
  show: (dialog: ProjectsDialog | undefined) => void
  workspace?: ProjectsWorkspace
  create: (project: Project) => Promise<void>
  patch: (id: string, fields: ProjectPatch) => void | Promise<void>
  remove: (project: Project) => void | Promise<void>
  saveCustomObject: (def: CustomObjectDef, expectedDate?: number, remove?: boolean) => Promise<void>
}

export function ProjectDialogs({ dialog, show, workspace, create, patch, remove, saveCustomObject }: Props) {
  const running = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const close = () => { setError(''); show(undefined) }
  function run(action: () => void | Promise<void>, success: () => void, fallback: string) {
    if (running.current) return
    running.current = true
    setBusy(true)
    setError('')
    void Promise.resolve().then(action).then(success, (error: unknown) => {
      setError(error instanceof Error ? error.message : fallback)
    }).finally(() => { running.current = false; setBusy(false) })
  }
  function save(name: string) {
    if (!dialog || dialog.kind === 'delete' || dialog.kind === 'deleteCustom' || dialog.kind === 'transfer') return
    const { kind, item } = dialog
    const p = { ...item, name, date: Date.now() }
    run(() => kind === 'rename' ? patch(item.id, { name }) : create({ ...p, id: uid(), star: false }),
      close, 'Не удалось сохранить проект.')
  }
  return <>
    {dialog &&
      (dialog.kind === 'transfer' && workspace ? (
        <Modal title="Сохранить копию?" close={() => { if (!busy) close() }}>
          <p>«{dialog.item.name}» {workspace.scope === 'profile'
            ? 'будет скопирован из профиля в этот браузер.'
            : 'будет скопирован в ваш профиль и станет доступен на других устройствах.'}</p>
          <p>Оригинал останется на месте. Копии редактируются отдельно и не публикуются автоматически.</p>
          {error && <p role="alert">{error}</p>}
          <div className="actions">
            <button type="button" className="btn" disabled={busy} onClick={close}>Отмена</button>
            <button type="button" className="btn primary" disabled={busy}
              onClick={() => run(() => workspace.transfer(dialog.item), close, 'Не удалось сохранить копию.')}>
              Сохранить копию
            </button>
          </div>
        </Modal>
      ) : dialog.kind === 'delete' ? (
        <Modal title="Удалить проект?" close={() => { if (!busy) close() }}>
          <p>«{dialog.item.name}» {workspace?.scope === 'profile'
            ? 'будет удалён из профиля на всех устройствах.'
            : 'будет удалён из этого браузера.'}</p>
          {error && <p role="alert">{error}</p>}
          <div className="actions">
            <button className="btn" disabled={busy} onClick={close}>
              Отмена
            </button>
            <button
              className="btn danger" disabled={busy}
              onClick={() => {
                run(() => remove(dialog.item), close, 'Не удалось удалить проект.')
              }}
            >
              Удалить
            </button>
          </div>
        </Modal>
      ) : dialog.kind === 'deleteCustom' ? (
        <Modal title="Удалить объект?" close={() => { if (!busy) close() }}>
          <p>«{dialog.item.name}» будет удалён из библиотеки объектов.</p>
          {error && <p role="alert">{error}</p>}
          <div className="actions">
            <button className="btn" disabled={busy} onClick={close}>
              Отмена
            </button>
            <button
              className="btn danger" disabled={busy}
              onClick={() => {
                run(() => saveCustomObject(dialog.item, undefined, true), close, 'Не удалось удалить объект.')
              }}
            >
              Удалить
            </button>
          </div>
        </Modal>
      ) : (
        <NameForm
          title={
            dialog.kind === 'new'
              ? 'Новый карт'
              : dialog.kind === 'copy'
                ? 'Создать копию'
                : 'Переименовать проект'
          }
          initial={dialog.item.name}
          save={save}
          close={() => { if (!busy) close() }}
          busy={busy}
          error={error}
          action={dialog.kind === 'rename' ? 'Сохранить' : 'Создать'}
        />
      ))}
  </>
}
