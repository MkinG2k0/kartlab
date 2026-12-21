import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { ArrowLeft, Copy, Download, Heart, Layers, MessageSquare, Wrench } from 'lucide-react'
import { buildKinds, community, communityError, formatBuildDate, type Build, type Session } from '@/entities/community'
import { parseProject, type Project } from '@/entities/project'
import { Thumbnail } from '@/widgets/project-preview'
import { SignInLinks } from '@/features/community-account'
import { Modal } from '@/shared/ui'
import { download } from '@/shared/lib/download'
import { useCommunityQuery } from '../model/useCommunityQuery'
import { BuildComments } from './BuildComments'
import { BuildMarkdown } from './BuildMarkdown'

export function CommunityDetail({ id, session, clone, edit }: {
  id: string
  session?: Session
  clone: (project: Project) => Promise<void>
  edit: (localProjectId: string) => boolean
}) {
  const [attempt, setAttempt] = useState(0)
  const reload = useCallback(() => setAttempt((n) => n + 1), [])
  const fetchBuild = useCallback((signal: AbortSignal) => community.build(id, signal), [id, attempt, session?.user?.id])
  const result = useCommunityQuery(fetchBuild)
  const entered = useRef(false)
  const titleRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (!result.data || entered.current) return
    entered.current = true
    titleRef.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [result.data])
  return <>
    <a className="community-return" href="#community"><ArrowLeft size={16} aria-hidden="true" /> Все сборки</a>
    {result.loading && <p className="community-state" role="status">Загружаем сборку…</p>}
    {result.error && <div className="community-state" role="alert">
      <p>{result.error}</p><button className="btn mt-3" onClick={reload}>Обновить</button>
    </div>}
    {result.data && <BuildContent build={result.data.build} session={session} clone={clone} edit={edit} reload={reload} titleRef={titleRef} />}
  </>
}

function BuildContent({ build, session, clone, edit, reload, titleRef }: {
  build: Build
  session?: Session
  clone: (project: Project) => Promise<void>
  edit: (localProjectId: string) => boolean
  reload: () => void
  titleRef: RefObject<HTMLHeadingElement | null>
}) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [showSignIn, setShowSignIn] = useState(false)
  const discussionRef = useRef<HTMLDivElement>(null)
  function showDiscussion() {
    // Move focus with the visual jump; don't replace the build's shareable hash.
    const target = session?.user ? '#build-comment' : '#build-comments-title'
    discussionRef.current?.querySelector<HTMLElement>(target)?.focus()
  }
  const [reaction, setReaction] = useState({ liked: build.liked, likeCount: build.likeCount })
  const preview = useMemo(() => {
    try { return parseProject(JSON.stringify(build.snapshot)) } catch { return undefined }
  }, [build.snapshot])

  const hasCustomObjects = Boolean(preview?.objects?.some((object) => object.type === 'custom'))
  const displayProject = useMemo(() => preview && hasCustomObjects
    ? { ...preview, objects: preview.objects?.filter((object) => object.type !== 'custom') }
    : preview, [preview, hasCustomObjects])

  async function mutate(action: () => Promise<unknown>) {
    setBusy(true)
    setError('')
    try { await action() } catch (reason) { setError(communityError(reason)) }
    finally { setBusy(false) }
  }

  return <>
    <section className="community-detail" aria-labelledby="build-title">
      <div className="community-panel">
        <div className="flex flex-wrap gap-2">
          <span className="community-chip">{buildKinds[build.kind]}</span>
          <span className="community-muted text-sm">{formatBuildDate(build.updatedAt)}</span>
        </div>
        <h1 ref={titleRef} id="build-title" tabIndex={-1} className="my-4 wrap-anywhere">{build.title}</h1>
        <p className="community-muted mb-4 wrap-anywhere">Автор: {build.author.name}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn" disabled={busy}
            aria-pressed={session?.user ? reaction.liked : undefined}
            aria-label={reaction.liked && session?.user ? 'Убрать лайк' : 'Поставить лайк'}
            title={!session?.user ? 'Войдите, чтобы поставить лайк' : undefined}
            onClick={() => {
              if (!session?.user) { setShowSignIn(true); return }
              void mutate(async () => setReaction(await community.like(build.id, !reaction.liked)))
            }}>
            <Heart size={17} fill={reaction.liked && session?.user ? 'currentColor' : 'none'} aria-hidden="true" />
            <span>Нравится</span><span className="community-muted">{reaction.likeCount}</span>
          </button>
          <button type="button" className="btn" onClick={showDiscussion}>
            <MessageSquare size={17} aria-hidden="true" /> Комментарии <span className="community-muted">{build.commentCount}</span>
          </button>
        </div>
        <div className="mt-4">
          <button className="btn" disabled={!preview || busy} onClick={() => {
            if (preview) void mutate(() => clone({ ...preview, name: build.title + ' · копия' }))
          }}><Copy size={17} aria-hidden="true" /> Открыть копию в редакторе</button>
        </div>
        {!preview && <p className="community-muted mt-3">Модель не удалось прочитать. Описание и обсуждение доступны ниже.</p>}
        {build.isOwner && session?.user && <div className="mt-4 flex flex-wrap gap-2">
          {build.localProjectId && <button className="btn" disabled={busy} onClick={() => {
            if (!edit(build.localProjectId!)) setError('Исходный проект не найден ни в профиле, ни в этом браузере.')
          }}><Wrench size={17} aria-hidden="true" /> Изменить публикацию</button>}
          <button className="btn danger" disabled={busy} onClick={() => {
            if (!window.confirm('Снять сборку с публикации? Лайки и комментарии будут удалены. Локальный проект и скачанные другими копии останутся.')) return
            void mutate(async () => { await community.unpublish(build.id); window.location.hash = 'community' })
          }}>Снять с публикации</button>
        </div>}
        {error && <p className="community-error" role="alert">{error}</p>}
      </div>
      <div className="community-preview" aria-label="Превью модели">
        {displayProject ? <Thumbnail p={displayProject} /> : <Layers size={60} strokeWidth={0.9} aria-hidden="true" />}
        {hasCustomObjects && <p className="community-muted text-center text-xs">Пользовательские объекты видны в копии проекта.</p>}
      </div>
    </section>
    <section className="community-panel mt-4" aria-label="Описание сборки">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2>Как повторить сборку</h2>
        <button className="btn" onClick={() => download(
          new Blob([build.description], { type: 'text/markdown;charset=utf-8' }), 'kartlab-build.md',
        )}><Download size={16} aria-hidden="true" /> Скачать Markdown</button>
      </div>
      <BuildMarkdown value={build.description} />
    </section>
    <div ref={discussionRef} className="mt-4">
      <BuildComments id={build.id} comments={build.comments} count={build.commentCount}
        hasMore={build.hasMoreComments} session={session} refresh={reload} />
    </div>
    {showSignIn && !session?.user && <Modal title="Войдите, чтобы поставить лайк" close={() => setShowSignIn(false)}>
      <p className="community-muted mb-3">После входа вы вернётесь на страницу этой сборки.</p>
      <SignInLinks session={session} />
    </Modal>}
  </>
}
