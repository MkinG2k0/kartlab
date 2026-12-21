import { useCallback, useState } from 'react'
import { ArrowLeft, ArrowRight, Clock3, Gauge, Heart, MessageSquare, Radio, Upload, Wrench } from 'lucide-react'
import { buildKinds, community, formatBuildDate, type BuildSort, type BuildSummary, type Session } from '@/entities/community'
import { useCommunityQuery } from '../model/useCommunityQuery'

const sorts = [
  { id: 'latest', label: 'Последние', icon: Clock3 },
  { id: 'top', label: 'Топ по лайкам', icon: Gauge },
  { id: 'mine', label: 'Мои публикации', icon: Wrench },
] as const

function BuildCard({ build }: { build: BuildSummary }) {
  const CardIcon = build.kind === 'buggy' ? Wrench : Gauge
  const description = build.description
    .replace(/!?\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^[\s#>*-]+/gm, '')
    .replace(/[*_`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  return (
    <a className="build-card" aria-labelledby={`build-card-title-${build.id} build-card-action-${build.id}`} href={`#community/${encodeURIComponent(build.id)}`}>
      <div className="build-card-art">
        <CardIcon size={74} strokeWidth={0.85} aria-hidden="true" />
        <span className="community-chip">{buildKinds[build.kind]}</span>
      </div>
      <div className="build-card-info">
        <h2 id={`build-card-title-${build.id}`}>{build.title}</h2>
        <p>{description || 'Описание сборки в публикации.'}</p>
        <div className="community-muted text-xs">Автор: {build.author.name} · {formatBuildDate(build.createdAt)}</div>
        <div className="mt-2 flex items-center gap-4 text-sm">
          <span className="inline-flex items-center gap-1" title="Лайки"><Heart size={15} aria-hidden="true" /> {build.likeCount}</span>
          <span className="inline-flex items-center gap-1" title="Комментарии"><MessageSquare size={15} aria-hidden="true" /> {build.commentCount}</span>
          <span id={`build-card-action-${build.id}`} className="build-card-action"><span>О сборке</span><ArrowRight size={17} aria-hidden="true" /></span>
        </div>
      </div>
    </a>
  )
}

export function CommunityGallery({ session, publish }: { session?: Session; publish: () => void }) {
  const [sort, setSort] = useState<BuildSort>('latest')
  const [page, setPage] = useState(1)
  const [attempt, setAttempt] = useState(0)
  const activeSort = !session?.user && sort === 'mine' ? 'latest' : sort
  const load = useCallback((signal: AbortSignal) =>
    community.list(activeSort, page, signal), [activeSort, page, attempt, session?.user?.id])
  const result = useCommunityQuery(load)
  return <>
    <section className="community-hero">
      <span className="community-label"><Radio size={16} aria-hidden="true" /> СООБЩЕСТВО KARTLAB</span>
      <h1>Сборки, которые можно повторить</h1>
      <p>Нажмите на сборку, чтобы посмотреть модель, описание и обсуждение. У себя в редакторе можно открыть отдельную копию.</p>
      <button className="btn primary" onClick={publish}><Upload size={16} aria-hidden="true" /> Выбрать свой проект</button>
    </section>
    <div className="community-sort" aria-label="Сортировка сборок">
      {sorts.filter(({ id }) => id !== 'mine' || session?.user).map(({ id, label, icon: Icon }) => (
        <button key={id} className="btn" aria-pressed={activeSort === id} onClick={() => { setSort(id); setPage(1) }}>
          <Icon size={16} aria-hidden="true" /> {label}
        </button>
      ))}
    </div>
    {result.loading && <p className="community-state" role="status">Загружаем сборки…</p>}
    {result.error && <div className="community-state" role="alert">
      <p>{result.error}</p>
      <button className="btn mt-3" onClick={() => setAttempt((n) => n + 1)}>Обновить</button>
    </div>}
    {result.data && (result.data.builds.length === 0
      ? <p className="community-state">{activeSort === 'mine' ? 'У вас пока нет публикаций.' : 'Сборок пока нет. Ваша может стать первой.'}</p>
      : <section aria-label="Список сборок" className="build-grid">
          {result.data.builds.map((build) => <BuildCard key={build.id} build={build} />)}
        </section>)}
    {result.data && (page > 1 || result.data.hasMore) && <nav className="mt-5 flex items-center justify-center gap-3" aria-label="Страницы каталога">
      <button className="btn" disabled={page === 1} onClick={() => setPage((n) => n - 1)}><ArrowLeft size={16} /> Назад</button>
      <span className="community-muted text-sm">Страница {page}</span>
      <button className="btn" disabled={!result.data.hasMore} onClick={() => setPage((n) => n + 1)}>Дальше <ArrowRight size={16} /></button>
    </nav>}
  </>
}
