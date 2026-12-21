import { useCallback, useState } from 'react'
import { MessageSquare, Trash2 } from 'lucide-react'
import { community, communityError, formatBuildDate, type BuildComment, type Session } from '@/entities/community'
import { SignInLinks } from '@/features/community-account'

const limit = 2_000

export function BuildComments({ id, comments, count, hasMore, session, refresh }: {
  id: string
  comments: BuildComment[]
  count: number
  hasMore: boolean
  session?: Session
  refresh: () => void
}) {
  const [body, setBody] = useState('')
  const [more, setMore] = useState({
    comments: [] as BuildComment[], page: 1, hasMore, pending: false,
  })
  const allComments = [...comments, ...more.comments.filter(({ id }) => !comments.some((comment) => comment.id === id))]
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const mutation = useCallback(async (action: () => Promise<unknown>) => {
    setError('')
    setBusy(true)
    try { await action(); refresh() } catch (reason) { setError(communityError(reason)) }
    finally { setBusy(false) }
  }, [refresh])
  async function loadMore() {
    if (busy || more.pending || !more.hasMore) return
    setMore({ ...more, pending: true })
    setError('')
    try {
      const { build } = await community.build(id, undefined, more.page + 1)
      setMore({
        comments: [...more.comments, ...build.comments.filter(({ id }) => !more.comments.some((comment) => comment.id === id))],
        page: build.commentPage, hasMore: build.hasMoreComments, pending: false,
      })
    } catch (reason) { setError(communityError(reason)); setMore({ ...more, pending: false }) }
  }
  return (
    <section className="community-panel" aria-labelledby="build-comments-title">
      <h2 id="build-comments-title" tabIndex={-1}><MessageSquare size={20} aria-hidden="true" /> Комментарии <span className="community-chip">{count}</span></h2>
      {session?.user
        ? <form className="mt-4 grid gap-2" onSubmit={(event) => {
            event.preventDefault()
            if (!body.trim() || busy || more.pending) return
            void mutation(async () => { await community.comment(id, body.trim()); setBody('') })
          }}>
            <label htmlFor="build-comment">Ваш комментарий</label>
            <textarea id="build-comment" value={body} rows={3} maxLength={limit} onChange={(event) => setBody(event.target.value)} />
            <div className="flex items-center justify-between gap-2">
              <small className="community-muted">{body.length} / {limit}</small>
              <button className="btn" type="submit" disabled={busy || more.pending || !body.trim()}>Отправить</button>
            </div>
          </form>
        : <div className="mt-4 space-y-2"><p className="community-muted">Войдите, чтобы оставить комментарий или поставить лайк.</p><SignInLinks session={session} /></div>}
      {error && <p className="community-error" role="alert">{error}</p>}
      <div className="mt-5 grid gap-3">
        {allComments.map((comment) => (
          <article className="build-comment" key={comment.id}>
            <div className="flex flex-wrap items-center gap-2">
              <strong className="wrap-anywhere">{comment.author.name}</strong>
              <time className="community-muted text-sm" dateTime={comment.createdAt}>{formatBuildDate(comment.createdAt)}</time>
              {comment.canDelete && session?.user && <button className="btn ml-auto" aria-label="Удалить комментарий" disabled={busy || more.pending}
                onClick={() => {
                  if (window.confirm('Удалить этот комментарий?')) void mutation(() => community.deleteComment(id, comment.id))
                }}><Trash2 size={16} aria-hidden="true" /></button>}
            </div>
            <p className="mt-2 whitespace-pre-wrap wrap-anywhere">{comment.body}</p>
          </article>
        ))}
        {!comments.length && <p className="community-muted">Комментариев пока нет.</p>}
        {allComments.length > 0 && allComments.length < count && <p className="community-muted text-sm">Показано {allComments.length} из {count} комментариев.</p>}
        {more.hasMore && <button type="button" className="btn justify-self-start" disabled={busy || more.pending} onClick={() => void loadMore()}>
          {more.pending ? 'Загружаем…' : 'Показать ещё комментарии'}
        </button>}
      </div>
    </section>
  )
}
