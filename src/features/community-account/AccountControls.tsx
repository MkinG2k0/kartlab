import { useEffect, useState } from 'react'
import { KeyRound, LogIn, UserRound } from 'lucide-react'
import { community, communityError, type Session, type Provider } from '@/entities/community'
import { Modal } from '@/shared/ui'
import './account.css'

const titles: Record<Provider, string> = { google: 'Google', telegram: 'Telegram' }

export function SignInLinks({ session }: { session?: Session }) {
  if (!session) return <p role="status">Проверяем доступные способы входа…</p>
  if (!session.providers.length) return <p>Вход пока недоступен. Локальный редактор работает без аккаунта.</p>
  return <div className="account-links">{session.providers.map((provider) =>
    <a className="btn" key={provider} href={community.signIn(provider)}>
      <KeyRound size={16} aria-hidden="true" /> Войти через {titles[provider]}
    </a>)}</div>
}

export function HomeAccount() {
  const [session, setSession] = useState<Session>()
  const [attempt, retry] = useState(0)
  const [failed, setFailed] = useState('')
  const [busy, setBusy] = useState(false)
  const [loginFailed, setLoginFailed] = useState(() => new URLSearchParams(location.search).get('auth') === 'failed')
  const [open, setOpen] = useState(loginFailed)
  useEffect(() => {
    if (!loginFailed) return
    const url = new URL(location.href)
    url.searchParams.delete('auth')
    history.replaceState(history.state, '', url.href)
  }, [loginFailed])
  useEffect(() => {
    const controller = new AbortController()
    setFailed('')
    community.session(controller.signal).then(result => {
      if (!controller.signal.aborted) setSession(result)
    }).catch(error => {
      if (!controller.signal.aborted) setFailed(communityError(error))
    })
    return () => controller.abort()
  }, [attempt])
  async function logout() {
    setBusy(true)
    try {
      await community.logout()
      setSession(undefined)
      retry(n => n + 1)
      setOpen(false)
    } catch (error) { setFailed(communityError(error)) }
    finally { setBusy(false) }
  }
  const user = session?.user
  const close = () => { setOpen(false); setLoginFailed(false) }
  return <>
    <button className="btn account-trigger" type="button" aria-haspopup="dialog" aria-expanded={open}
      aria-label={user ? 'Аккаунт: ' + user.name : 'Войти'} onClick={() => setOpen(true)}>
      {user ? <UserRound aria-hidden="true" /> : <LogIn aria-hidden="true" />}
      <span>{user?.name || 'Войти'}</span>
    </button>
    {open && <Modal title={user ? 'Мой аккаунт' : 'Вход в KartLab'} close={close}>
      <div className="account-panel">
        <p>{user ? 'Вы вошли как ' + user.name + '.' : 'Войдите, чтобы сохранять проекты в профиле, публиковать сборки, ставить лайки и комментировать.'}</p>
        <p className="account-note">Существующие локальные проекты остаются в этом браузере. Вход не переносит и не публикует их автоматически.</p>
        {loginFailed && <p role="alert">Вход не завершён. Выберите способ, чтобы попробовать ещё раз.</p>}
        {failed && <div role="alert"><p>{failed}</p><button className="btn" onClick={() => retry(n => n + 1)}>Повторить</button></div>}
        {user ? <button className="btn" disabled={busy} onClick={() => void logout()}>Выйти</button>
          : !failed && <SignInLinks session={session} />}
      </div>
    </Modal>}
  </>
}
