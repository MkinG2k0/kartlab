import { useEffect, useState } from 'react'
import { community } from '@/entities/community'

/** Never unlock cached private projects on a new page solely from browser storage. */
export function useWorkspaceIdentity() {
  const [owner, setOwner] = useState<string>()
  useEffect(() => {
    let disposed = false
    let generation = 0
    let inFlight: AbortController | undefined
    const refresh = async () => {
      if (!navigator.onLine) return
      const current = ++generation
      inFlight?.abort()
      const controller = new AbortController()
      inFlight = controller
      const timer = setTimeout(() => controller.abort(), 6500)
      try {
        const session = await community.session(controller.signal)
        if (!disposed && generation === current) setOwner(session.user?.id)
      } catch {
        // A temporary outage must not throw away the active owner's queued changes.
      } finally { clearTimeout(timer) }
    }
    const invalidate = () => {
      ++generation
      inFlight?.abort()
      setOwner(undefined)
      void refresh()
    }
    const visible = () => { if (!document.hidden) void refresh() }
    const channel = new BroadcastChannel('kartlab-session')
    channel.onmessage = invalidate
    window.addEventListener('kartlab-session-changed', invalidate)
    window.addEventListener('pageshow', refresh)
    window.addEventListener('focus', refresh)
    window.addEventListener('online', refresh)
    document.addEventListener('visibilitychange', visible)
    const timer = setInterval(visible, 60_000)
    void refresh()
    return () => {
      disposed = true
      inFlight?.abort()
      clearInterval(timer)
      channel.close()
      window.removeEventListener('kartlab-session-changed', invalidate)
      window.removeEventListener('pageshow', refresh)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('online', refresh)
      document.removeEventListener('visibilitychange', visible)
    }
  }, [])
  return owner
}
