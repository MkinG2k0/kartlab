import { useCallback, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { community, type Session } from '@/entities/community'
import type { CustomObjectDef, Project } from '@/entities/project'
import { useCommunityQuery } from '../model/useCommunityQuery'
import { PublishForm } from './PublishForm'

type Props = {
  project?: Project; definitions: CustomObjectDef[]; session?: Session; loading: boolean
  onPublished: (id: string, updated: boolean) => void
}

export function CommunityPublish({ project, definitions, session, loading, onPublished }: Props) {
  return <>
    <a className="community-return" href={project ? `#${encodeURIComponent(project.id)}` : '#'}><ArrowLeft size={16} aria-hidden="true" /> К проекту</a>
    <div className="community-panel">
      <h1>Публикация сборки</h1>
      {!project ? <p className="community-muted mt-4">Проект не найден. Откройте «Мои проекты» и выберите нужное хранилище: профиль или этот браузер.</p>
        : loading ? <p role="status">Проверяем вход…</p>
        : <AuthorWorkspace key={JSON.stringify([project.id, session?.user?.id ?? null])}
            project={project} definitions={definitions} session={session} onPublished={onPublished} />}
    </div>
  </>
}

function AuthorWorkspace({ project, definitions, session, onPublished }: Omit<Props, 'loading' | 'project'> & { project: Project }) {
  const [attempt, setAttempt] = useState(0)
  const id = session?.user?.id
  const load = useCallback(async (signal: AbortSignal) => {
    if (!id) return undefined
    return (await community.list('mine', 1, signal, project.id)).builds[0]
  }, [project.id, id, attempt])
  const existing = useCommunityQuery(load)
  if (existing.loading) return <p className="mt-4" role="status">Открываем черновик…</p>
  if (existing.error) return <div className="mt-4" role="alert">
    <p>{existing.error}</p><button className="btn mt-3" onClick={() => setAttempt(n => n + 1)}>Обновить</button>
  </div>
  return <PublishForm project={project} session={session} existing={existing.data} definitions={definitions} onPublished={onPublished} />
}
