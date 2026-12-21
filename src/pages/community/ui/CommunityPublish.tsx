import { useCallback, useState } from 'react'
import { ArrowLeft, Eye, Pencil, Send } from 'lucide-react'
import { community, communityError, type BuildKind, type BuildSummary, type Session } from '@/entities/community'
import type { CustomObjectDef, Project } from '@/entities/project'
import { portableProject } from '@/entities/project/repository'
import { useCommunityQuery } from '../model/useCommunityQuery'
import { BuildMarkdown } from './BuildMarkdown'
import { SignInLinks } from './CommunityAccount'

const starter = `## Детали и где купить

| Деталь | Количество | Размер или артикул | Ссылка |
| --- | ---: | --- | --- |
|  |  |  |  |

## Как собрать

1. Подготовьте детали.
2. Опишите порядок сборки.

## Размеры, настройка и проверка

`

export function CommunityPublish({ project, definitions, session }: {
  project?: Project; definitions: CustomObjectDef[]; session?: Session
}) {
  const localId = project?.id
  const userId = session?.user?.id
  const [attempt, setAttempt] = useState(0)
  const load = useCallback(async (signal: AbortSignal) => {
    if (!localId || !userId) return undefined
    return (await community.list('mine', 1, signal, localId)).builds[0]
  }, [localId, userId, attempt])
  const existing = useCommunityQuery(load)
  return <>
    <a className="community-return" href={localId ? `#${encodeURIComponent(localId)}` : '#'}><ArrowLeft size={16} aria-hidden="true" /> К проекту</a>
    <div className="community-panel">
      <h1>Публикация сборки</h1>
      {!project ? <p className="community-muted mt-4">Проект не найден в этом браузере. Откройте его на странице локальных проектов.</p>
        : !session?.user ? <div className="mt-4 space-y-3">
            <p>Войдите, чтобы опубликовать «{project.name}». До публикации проект остаётся только в браузере.</p>
            <SignInLinks session={session} />
          </div>
        : existing.loading ? <p className="mt-4" role="status">Проверяем публикацию…</p>
        : existing.error ? <div className="mt-4" role="alert">
            <p>{existing.error}</p>
            <button className="btn mt-3" onClick={() => setAttempt((n) => n + 1)}>Обновить</button>
          </div>
        : <PublishForm key={existing.data?.id ?? project.id} project={project} definitions={definitions} existing={existing.data} />}
    </div>
  </>
}

function PublishForm({ project, definitions, existing }: {
  project: Project; definitions: CustomObjectDef[]; existing?: BuildSummary
}) {
  const [title, setTitle] = useState(existing?.title ?? project.name.slice(0, 100))
  const [kind, setKind] = useState<BuildKind>(existing?.kind ?? (/багги|buggy|arachnid/i.test(project.name) ? 'buggy' : 'kart'))
  const [description, setDescription] = useState(existing?.description ?? starter)
  const [preview, setPreview] = useState(false)
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function publish() {
    if (busy || !title.trim() || !description.trim() || !consent) return
    setBusy(true)
    setError('')
    try {
      const { star: _star, ...snapshot } = portableProject(project, definitions)
      const input = { title: title.trim(), kind, description: description.trim(), snapshot, localProjectId: project.id }
      if (new Blob([JSON.stringify(input.snapshot)]).size > 1_000_000) {
        throw new Error('Модель превышает лимит публикации в 1 МБ. Локальный оригинал не изменён.')
      }
      const { build } = await community.publish(input)
      window.location.hash = `community/${encodeURIComponent(build.id)}`
    } catch (reason) { setError(communityError(reason)) }
    finally { setBusy(false) }
  }
  return (
    <form className="mt-4 grid gap-5" onSubmit={(event) => { event.preventDefault(); void publish() }}>
      <p className="community-muted">Поделитесь инструкцией: перечислите материалы, размеры, артикулы, ссылки и порядок сборки.</p>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <label className="grid gap-2">Название
          <input required value={title} maxLength={100} onChange={(event) => setTitle(event.target.value)} />
        </label>
        <label className="grid gap-2">Тип сборки
          <select value={kind} onChange={(event) => setKind(event.target.value === 'buggy' ? 'buggy' : 'kart')}>
            <option value="kart">Карт</option><option value="buggy">Багги</option>
          </select>
        </label>
      </div>
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="community-description">Описание в Markdown</label>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn" aria-pressed={!preview} onClick={() => setPreview(false)}><Pencil size={15} /> Редактор</button>
            <button type="button" className="btn" aria-pressed={preview} onClick={() => setPreview(true)}><Eye size={15} /> Предпросмотр</button>
          </div>
        </div>
        {preview ? <div className="build-description-preview" aria-label="Предпросмотр описания"><BuildMarkdown value={description} /></div>
          : <textarea id="community-description" className="font-mono" maxLength={16_000} rows={13} spellCheck={false}
              value={description} onChange={(event) => setDescription(event.target.value)} />}
        <small className="community-muted">{description.length} / 16 000 · Заголовки, списки, таблицы и ссылки поддерживаются.</small>
      </div>
      <label className="community-consent">
        <input type="checkbox" checked={consent} required onChange={(event) => setConsent(event.target.checked)} />
        <span>Я понимаю, что модель, шаблоны, описание и моё имя автора будут общедоступны. Другие смогут сохранить копию. Я проверил, что в сборке нет личных данных.</span>
      </label>
      {error && <p className="community-error" role="alert">{error}</p>}
      <button className="btn primary justify-self-start" type="submit" disabled={busy || !consent || !title.trim() || !description.trim()}>
        <Send size={17} aria-hidden="true" /> {busy ? 'Публикуем…' : existing ? 'Обновить публикацию' : 'Опубликовать сборку'}
      </button>
    </form>
  )
}
