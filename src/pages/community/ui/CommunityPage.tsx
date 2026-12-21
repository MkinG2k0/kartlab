import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { community, communityError } from '@/entities/community'
import type { CustomObjectDef, Project } from '@/entities/project'
import { useCommunityQuery } from '../model/useCommunityQuery'
import { CommunityAccount } from './CommunityAccount'
import { CommunityGallery } from './CommunityGallery'
import { ProjectPicker } from './ProjectPicker'
import './community.css'

const CommunityDetail = lazy(() => import('./CommunityDetail').then((module) => ({ default: module.CommunityDetail })))
const CommunityPublish = lazy(() => import('./CommunityPublish').then((module) => ({ default: module.CommunityPublish })))

type Props = {
  id: string
  mode: 'gallery' | 'detail' | 'publish'
  projects: Project[]
  customObjects: CustomObjectDef[]
  create: (project: Project) => Promise<void>
  home: () => void
  openPublish: (id: string) => void
  hasProjectSource: (id: string) => boolean
}

export default function CommunityPage({ id, mode, projects, customObjects, create, home, openPublish, hasProjectSource }: Props) {
  const [picking, setPicking] = useState(false)
  const [receipt, setReceipt] = useState<{ id: string; updated: boolean }>()
  useEffect(() => { if (mode !== 'detail') setReceipt(undefined) }, [mode])
  const [attempt, setAttempt] = useState(0)
  const [logoutBusy, setLogoutBusy] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const sessionLoad = useCallback((signal: AbortSignal) => community.session(signal), [attempt])
  const session = useCommunityQuery(sessionLoad)
  const [oauthFailed, setOauthFailed] = useState(() => new URLSearchParams(location.search).get('auth') === 'failed')
  useEffect(() => {
    if (!oauthFailed) return
    const locationUrl = new URL(window.location.href)
    locationUrl.searchParams.delete('auth')
    window.history.replaceState(window.history.state, '', locationUrl.href)
  }, [oauthFailed])
  async function logout() {
    setLogoutError('')
    setLogoutBusy(true)
    try { await community.logout(); setAttempt((n) => n + 1) }
    catch (error) { setLogoutError(communityError(error)) }
    finally { setLogoutBusy(false) }
  }
  return (
    <main className="community-shell">
      <header className="community-toolbar">
        <button className="btn" onClick={home}><ArrowLeft size={16} aria-hidden="true" /> Мои проекты</button>
        <a className="community-brand" href="#community">KartLab <span>СООБЩЕСТВО</span></a>
        <CommunityAccount session={session.data} busy={logoutBusy} onLogout={() => void logout()} />
      </header>
      {(logoutError || oauthFailed) && <p className="community-error" role="alert">{logoutError || 'Вход не завершён. Попробуйте ещё раз.'} {oauthFailed && <button className="btn ml-2" onClick={() => setOauthFailed(false)}>Закрыть</button>}</p>}
      {session.error && <div className="community-error flex flex-wrap items-center gap-2" role="status">
        <span>Не удалось проверить вход. Можете продолжить без аккаунта.</span>
        <button className="btn" onClick={() => setAttempt((n) => n + 1)}>Повторить</button>
      </div>}
      {mode === 'detail' && receipt?.id === id && <p className="community-state mb-4" role="status">
        {receipt.updated ? 'Публикация обновлена.' : 'Сборка опубликована.'} Эту страницу уже можно отправить другим.
      </p>}
      {picking && mode === 'gallery' && <ProjectPicker projects={projects} close={() => setPicking(false)} home={home}
        choose={id => { setPicking(false); openPublish(id) }} />}
      <Suspense fallback={<p className="community-state" role="status">Открываем страницу…</p>}>
        {mode === 'gallery' ? <CommunityGallery session={session.data} publish={() => setPicking(true)} />
        : mode === 'detail' ? <CommunityDetail key={id} id={id} session={session.data} clone={create} edit={(localId) => {
            if (!hasProjectSource(localId)) return false
            openPublish(localId)
            return true
          }} />
        : <CommunityPublish key={id} project={projects.find((project) => project.id === id)} definitions={customObjects} session={session.data}
            loading={session.loading} onPublished={(buildId, updated) => {
              if (location.hash !== '#community/publish/' + encodeURIComponent(id)) return
              setReceipt({ id: buildId, updated }); window.location.hash = 'community/' + encodeURIComponent(buildId)
            }} />}
      </Suspense>
    </main>
  )
}
