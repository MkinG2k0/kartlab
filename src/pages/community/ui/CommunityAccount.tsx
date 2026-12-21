import { KeyRound } from 'lucide-react'
import { community, type Session, type Provider } from '@/entities/community'

const titles: Record<Provider, string> = { google: 'Google', telegram: 'Telegram' }

export function SignInLinks({ session }: { session?: Session }) {
  return session?.providers.length ? (
    <div className="flex flex-wrap gap-2">
      {session.providers.map((provider) => (
        <a className="btn" key={provider} href={community.signIn(provider)}>
          <KeyRound aria-hidden="true" /> Войти через {titles[provider]}
        </a>
      ))}
    </div>
  ) : <p className="community-muted text-sm">Вход пока недоступен. Локальный редактор работает без аккаунта.</p>
}

export function CommunityAccount({ session, busy, onLogout }: { session?: Session; busy: boolean; onLogout: () => void }) {
  if (!session) return null
  if (!session.user) return <SignInLinks session={session} />
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="max-w-44 truncate text-sm" title={session.user.name}>{session.user.name}</span>
      <button className="btn" onClick={onLogout} disabled={busy}>Выйти</button>
    </div>
  )
}
