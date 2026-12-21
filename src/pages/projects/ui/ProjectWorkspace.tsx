import { useState } from 'react'
import { Cloud, HardDrive } from 'lucide-react'
import type { Project } from '@/entities/project'
import { Modal } from '@/shared/ui'
import './project-workspace.css'

export type WorkspaceScope = 'profile' | 'local'
export type ProjectsWorkspace = {
  scope: WorkspaceScope
  select: (scope: WorkspaceScope) => void
  label: string
  status: string
  retry: () => void
  transfer: (project: Project) => Promise<void>
  conflicts: string[]
  conflictFor?: (id: string) => 'edit' | 'delete' | undefined
  resolve: (id: string, action: 'keep-local' | 'use-remote') => Promise<void>
  statusProject?: (id: string) => string
}

export function ProjectWorkspace({ workspace, projects }: { workspace: ProjectsWorkspace; projects: Project[] }) {
  const [resolution, setResolution] = useState<{ id: string; action: 'keep-local' | 'use-remote' }>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { scope } = workspace
  const deleteConflict = resolution && workspace.conflictFor?.(resolution.id) === 'delete'
  async function resolve() {
    if (!resolution || busy) return
    setBusy(true)
    setError('')
    try {
      await workspace.resolve(resolution.id, resolution.action)
      setResolution(undefined)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Не удалось обработать конфликт.')
    } finally { setBusy(false) }
  }
  return <section className="project-workspace" aria-label="Хранилище проектов">
    <div className="project-workspace-bar">
      <div role="group" aria-label="Где хранить проекты" className="project-workspace-switch">
        <button className={'btn' + (scope === 'profile' ? ' primary' : '')} type="button"
          aria-pressed={scope === 'profile'} onClick={() => workspace.select('profile')}>
          <Cloud size={18} aria-hidden /> В профиле
        </button>
        <button className={'btn' + (scope === 'local' ? ' primary' : '')} type="button"
          aria-pressed={scope === 'local'} onClick={() => workspace.select('local')}>
          <HardDrive size={18} aria-hidden /> Локально
        </button>
      </div>
      {scope === 'profile' && <div className="project-sync-actions">
        <span role="status">{workspace.label}</span>
        {['offline', 'error', 'pending'].includes(workspace.status) && (
          <button type="button" className="btn" onClick={workspace.retry}>Повторить синхронизацию</button>
        )}
      </div>}
    </div>
    <p>{scope === 'profile'
      ? 'Новые проекты здесь сохраняются в вашем аккаунте и доступны на других устройствах. Они не публикуются автоматически.'
      : 'Новые проекты здесь остаются только в этом браузере. Чтобы сохранить копию в аккаунте, откройте меню проекта.'}</p>
    {scope === 'profile' && workspace.conflicts.length > 0 && <div className="project-sync-conflicts" aria-label="Конфликты синхронизации">
      <h3>Есть конфликт синхронизации</h3>
      <p>Проект изменён или удалён на другом устройстве. KartLab не стал перезаписывать его автоматически.</p>
      {workspace.conflicts.map(id => <div key={id} className="project-sync-conflict">
        <strong>{projects.find(p => p.id === id)?.name ?? 'Проект из профиля'}</strong>
        <button type="button" className="btn" onClick={() => { setError(''); setResolution({ id, action: 'keep-local' }) }}>{workspace.conflictFor?.(id) === 'delete' ? 'Подтвердить удаление' : 'Сохранить мою версию'}</button>
        <button type="button" className="btn" onClick={() => { setError(''); setResolution({ id, action: 'use-remote' }) }}>Принять состояние профиля</button>
      </div>)}
    </div>}
    {resolution && <Modal title="Разрешить конфликт?" close={() => { if (!busy) setResolution(undefined) }}>
      <p>{resolution.action === 'keep-local'
        ? (deleteConflict ? 'Текущая версия проекта будет удалена из профиля на всех устройствах.'
          : 'Ваши изменения сохранятся отдельной копией. Текущая версия проекта в профиле останется без изменений.')
        : 'Несинхронизированные изменения из этого браузера будут отброшены. Если проект был удалён в профиле, он исчезнет из списка.'}</p>
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button type="button" className="btn" disabled={busy} onClick={() => setResolution(undefined)}>Отмена</button>
        <button type="button" className="btn primary" disabled={busy} onClick={() => void resolve()}>Подтвердить</button>
      </div>
    </Modal>}
  </section>
}
