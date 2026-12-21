import type { Build, BuildComment, BuildInput, BuildSort, BuildSummary, Provider, Session } from './model'

function url(endpoint: string, query: Record<string, string>) {
  return `/api/${endpoint}?${new URLSearchParams(query)}`
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { ...init, credentials: 'same-origin', cache: 'no-store' })
  if (!response.ok || response.status !== 204) {
    if (!response.headers.get('content-type')?.includes('application/json')) {
      throw new Error('Сервис сообщества сейчас недоступен. Локальные проекты по-прежнему работают.')
    }
    const result = await response.json()
    if (!response.ok) {
      // Only show curated browser copy, not raw upstream or database errors.
      const messages: Record<number, string> = {
        400: 'Проверьте поля и размер проекта.',
        401: 'Сначала войдите в аккаунт.',
        403: 'У вас нет доступа к этому действию.',
        404: 'Сборка не найдена или снята с публикации.',
        409: 'Данные изменились. Обновите страницу и повторите.',
        413: 'Проект слишком большой для публикации.',
        429: 'Слишком много запросов. Попробуйте чуть позже.',
      }
      throw new Error(messages[response.status] || 'Сервис не смог выполнить запрос. Попробуйте позже.')
    }
    return result as T
  }
  return undefined as T
}

function json(method: string, body: unknown): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
}

export const community = {
  session: (signal?: AbortSignal) => request<Session>(url('auth', { action: 'session' }), { signal }),
  async logout() {
    await request<void>(url('auth', { action: 'logout' }), { method: 'POST' })
    window.dispatchEvent(new Event('kartlab-session-changed'))
    const channel = new BroadcastChannel('kartlab-session')
    channel.postMessage('logout')
    channel.close()
  },
  signIn(provider: Provider) {
    return url(`auth/${provider}`, { returnTo: '/' + window.location.hash })
  },
  list(sort: BuildSort, page = 1, signal?: AbortSignal, localProjectId?: string) {
    return request<{ builds: BuildSummary[]; page: number; hasMore: boolean }>(
      url('community', { sort, page: String(page), ...(localProjectId ? { localProjectId } : {}) }),
      { signal },
    )
  },
  build: (id: string, signal?: AbortSignal, commentPage = 1) =>
    request<{ build: Build }>(url('community', { id, commentPage: String(commentPage) }), { signal }),
  publish: (input: BuildInput) => request<{ build: BuildSummary }>('/api/community', json('POST', input)),
  unpublish: (id: string) => request<void>(url('community', { id }), { method: 'DELETE' }),
  like: (id: string, liked: boolean) =>
    request<{ liked: boolean; likeCount: number }>(url('community', { id, action: 'like' }), json('PUT', { liked })),
  comment: (id: string, body: string) =>
    request<{ comment: BuildComment }>(url('community', { id, action: 'comment' }), json('POST', { body })),
  deleteComment: (id: string, commentId: string) =>
    request<void>(url('community', { id, commentId, action: 'comment' }), { method: 'DELETE' }),
}

export const communityError = (error: unknown) =>
  error instanceof Error ? error.message : 'Не удалось выполнить действие. Попробуйте ещё раз.'
