import { useState } from 'react'
import { Send } from 'lucide-react'
import { community, communityError, type BuildSummary, type Session } from '@/entities/community'
import type { CustomObjectDef, Project } from '@/entities/project'
import { portableProject } from '@/entities/project/repository'
import { SignInLinks } from '@/features/community-account'
import { clearDraft, draftKey, readDraft, revision, saveDraft, type Fields } from '../model/publicationDraft'
import { BuildMarkdownEditor } from './BuildMarkdownEditor'

export function PublishForm({ project, definitions, existing, session, onPublished }: {
  project: Project; definitions: CustomObjectDef[]; existing?: BuildSummary; session?: Session
  onPublished: (id: string, updated: boolean) => void
}) {
  const owner = session?.user?.id
  const base = revision(existing)
  const key = draftKey(project.id, owner)
  const guestKey = draftKey(project.id)
  const [stored] = useState(() => readDraft(key))
  const [candidate, setCandidate] = useState(() => {
    if (stored) return stored.base === base ? null : { draft: stored, guest: false }
    const guest = owner ? readDraft(guestKey) : null
    return guest ? { draft: guest, guest: true } : null
  })
  const [fields, setFields] = useState<Fields>(() => stored && stored.base === base ? stored.fields : {
    title: existing?.title ?? project.name.slice(0, 100),
    kind: existing?.kind ?? (/багги|buggy|arachnid/i.test(project.name) ? 'buggy' : 'kart'),
    description: existing?.description ?? '',
  })
  const [status, setStatus] = useState(stored && stored.base === base ? 'Черновик восстановлен в этом браузере.' : '')
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  function update(next: Fields) {
    setFields(next)
    const saved = saveDraft(key, { fields: next, base })
    setStatus(saved ? 'Черновик сохранён в этом браузере.' : 'Браузер не сохранил черновик. Скопируйте текст перед выходом.')
    return saved
  }
  async function publish() {
    if (busy || !owner || candidate || !fields.title.trim() || !fields.description.trim() || !consent) return
    setBusy(true)
    setError('')
    try {
      const { star: _star, workspaceState: _workspaceState, ...snapshot } = portableProject(project, definitions)
      if (new Blob([JSON.stringify(snapshot)]).size > 1_000_000) {
        throw new Error('Модель превышает лимит публикации в 1 МБ. Локальный оригинал не изменён.')
      }
      const { build } = await community.publish({ ...fields, title: fields.title.trim(), description: fields.description.trim(),
        snapshot, localProjectId: project.id, expected: { owner, build: existing ? { id: existing.id, updatedAt: existing.updatedAt } : null } })
      clearDraft(key)
      onPublished(build.id, !!existing)
    } catch (reason) { setError(communityError(reason)); setBusy(false) }
  }
  return <form className="mt-4 grid min-w-0 gap-4" onSubmit={event => { event.preventDefault(); void publish() }}>
    <p className="community-muted">Подготовьте инструкцию: материалы, размеры, ссылки на детали и порядок сборки.
      {' '}{existing ? 'Вы редактируете опубликованную сборку. Изменения пока видны только вам.' : 'Пока это черновик, он виден только в этом браузере.'}</p>
    {candidate && <div className="community-state" role="status">
      <p>{candidate.guest ? 'Есть черновик, написанный до входа.' : 'С момента сохранения черновика публикация изменилась.'}
        {' '}{existing ? 'Сейчас показана опубликованная версия.' : 'Сейчас показан новый вариант.'}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className="btn" onClick={() => {
          if (update(candidate.draft.fields) && candidate.guest) clearDraft(guestKey)
          setCandidate(null)
        }}>Взять текст черновика</button>
        <button type="button" className="btn" onClick={() => {
          clearDraft(candidate.guest ? guestKey : key); setCandidate(null)
        }}>{existing ? 'Оставить опубликованную версию' : 'Продолжить без черновика'}</button>
      </div>
    </div>}
    <fieldset disabled={busy || !!candidate} className="grid min-w-0 gap-4">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <label className="grid gap-2">Название
          <input required value={fields.title} maxLength={100} onChange={e => update({ ...fields, title: e.target.value })} />
        </label>
        <label className="grid gap-2">Тип сборки
          <select value={fields.kind} onChange={e => update({ ...fields, kind: e.target.value === 'buggy' ? 'buggy' : 'kart' })}>
            <option value="kart">Карт</option><option value="buggy">Багги</option>
          </select>
        </label>
      </div>
      <BuildMarkdownEditor value={fields.description} onChange={description => update({ ...fields, description })} />
      {status && <small className="community-muted" role="status">{status}</small>}
      {owner ? <>
        <label className="community-consent">
          <input type="checkbox" checked={consent} required onChange={e => setConsent(e.target.checked)} />
          <span>Я понимаю, что модель, шаблоны, описание и моё имя автора будут общедоступны. Другие смогут сохранить копию. Я проверил, что в сборке нет личных данных.</span>
        </label>
        {error && <div className="community-error" role="alert">{error}
          <button type="button" className="btn ml-2" onClick={() => location.reload()}>Перезагрузить данные</button></div>}
        <button className="btn primary justify-self-start" type="submit" disabled={!consent || !fields.title.trim() || !fields.description.trim()}>
          <Send size={17} /> {busy ? 'Публикуем…' : existing ? 'Обновить публикацию' : 'Опубликовать сборку'}
        </button>
      </> : <div className="community-state">
        <p className="mb-3">Для публикации войдите в аккаунт. После входа вы вернётесь к этому проекту.</p>
        {session ? <SignInLinks session={session} /> : <p>Вход недоступен. Черновик можно редактировать без аккаунта.</p>}
      </div>}
    </fieldset>
  </form>
}
