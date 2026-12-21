import type { ServerResponse } from 'node:http'
import { getSession } from '../../server/auth/session.js'
import { allowMutation, CommunityError, jsonBody, respond, type BodyRequest } from '../../server/community/http.js'
import { consumeAllowance } from '../../server/community/store.js'
import { dbConfigured } from '../../server/db.js'
import * as store from '../../server/profile/store.js'
import { ifOwner, MAX_PROFILE_BYTES, profileIdOf, saveInput } from '../../server/profile/validation.js'

const unavailable = 'Проекты профиля временно недоступны.'

export default async function profileProjects(req: BodyRequest, res: ServerResponse) {
  try {
    if (!dbConfigured()) throw new CommunityError(503, unavailable)
    const method = req.method
    if (method !== 'GET' && method !== 'PUT' && method !== 'DELETE') {
      res.setHeader('Allow', 'GET, PUT, DELETE')
      throw new CommunityError(405, 'Действие не поддерживается.')
    }
    if (method !== 'GET') allowMutation(req)
    const user = await getSession(req)
    if (!user) throw new CommunityError(401, 'Войдите в KartLab.')
    const params = new URL(req.url ?? '/', 'http://localhost').searchParams
    const id = params.has('id') ? profileIdOf(params.get('id')) : undefined
    if (method === 'GET') {
      const after = params.has('after') ? profileIdOf(params.get('after')) : undefined
      return respond(res, 200, id ? await store.getProject(user.id, id) : await store.listProjects(user.id, after))
    }
    if (!id) throw new CommunityError(400, 'Не указан проект.')
    const input = await jsonBody(req, method === 'DELETE' ? 1_024 : MAX_PROFILE_BYTES)
    if (method === 'PUT') {
      const { revision, snapshot, mutationId } = saveInput(user.id, id, input)
      await consumeAllowance(user.id, 'profile-project')
      return respond(res, 200, await store.saveProject(user.id, id, revision, snapshot, mutationId))
    }
    const { revision } = ifOwner(user.id, input, false)
    await consumeAllowance(user.id, 'profile-project')
    await store.deleteProject(user.id, id, revision)
    return respond(res, 204, null)
  } catch (error) {
    if (error instanceof CommunityError) {
      if (error.status === 429) res.setHeader('Retry-After', '60')
      return respond(res, error.status, { error: error.message })
    }
    // Never log a project snapshot, session information, or a connection string.
    console.error('profile projects request failed', error instanceof Error ? error.name : 'Unknown')
    return respond(res, 503, { error: unavailable })
  }
}
