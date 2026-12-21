import { useEffect, useState } from 'react'
import { communityError } from '@/entities/community'

type Result<T> = { data?: T; error?: string; loading: boolean }

export function useCommunityQuery<T>(load: (signal: AbortSignal) => Promise<T>): Result<T> {
  const [result, setResult] = useState<Result<T>>({ loading: true })
  useEffect(() => {
    const controller = new AbortController()
    setResult({ loading: true })
    void load(controller.signal).then(
      (data) => { if (!controller.signal.aborted) setResult({ data, loading: false }) },
      (error: unknown) => { if (!controller.signal.aborted) setResult({ error: communityError(error), loading: false }) },
    )
    return () => controller.abort()
  }, [load])
  return result
}
