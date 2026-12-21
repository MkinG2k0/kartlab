import type { Job, RemoteProject } from './contracts'

export class ProfileRequestError extends Error {
  constructor(readonly status: number) {
    super(`Profile projects request failed (${status})`)
  }
}

export interface ProfileApi {
  list(signal: AbortSignal): Promise<RemoteProject[]>
  apply(id: string, job: Job, signal: AbortSignal): Promise<RemoteProject | undefined>
}

export function profileApi(ownerId: string): ProfileApi {
  const url = '/api/profile/projects'
  const withQuery = (key: string, value: string) => url + '?' + key + '=' + encodeURIComponent(value)
  async function request(target: string, signal: AbortSignal, method = 'GET', body?: object): Promise<Response> {
    const response = await fetch(target, {
      method, signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]), credentials: 'same-origin', cache: 'no-store',
      headers: body && { 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    })
    if (!response.ok) throw new ProfileRequestError(response.status)
    return response
  }
  async function owned<T extends { ownerId: string }>(response: Response) {
    const result = await response.json() as T
    if (result.ownerId !== ownerId) throw new ProfileRequestError(401)
    return result
  }

  return {
    async list(signal) {
      const records: RemoteProject[] = []
      const visited = new Set<string>()
      let after: string | null = null
      do {
        const response = await request(after ? withQuery('after', after) : url, signal)
        const page = await owned<{ ownerId: string; projects: RemoteProject[]; nextCursor: string | null }>(response)
        records.push(...page.projects)
        after = page.nextCursor ?? null
        if (after && visited.has(after)) throw new ProfileRequestError(502)
        if (after) visited.add(after)
      } while (after)
      return records
    },
    async apply(id, job, signal) {
      const response = await request(withQuery('id', id), signal, job.snapshot ? 'PUT' : 'DELETE', {
        ownerId,
        revision: job.revision,
        ...(job.snapshot ? { snapshot: job.snapshot, mutationId: job.mutationId } : {}),
      })
      return job.snapshot
        ? (await owned<{ ownerId: string; project: RemoteProject }>(response)).project
        : undefined
    },
  }
}
