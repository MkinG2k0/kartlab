import type { Session } from '@/entities/community'
import { SignInLinks } from '@/features/community-account'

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
