import type { ServerResponse } from 'node:http'
import { Prisma } from '@prisma/client'
import { getSession } from '../server/auth/session.js'
import { dbConfigured } from '../server/db.js'
import { allowMutation, CommunityError, jsonBody, respond, type BodyRequest } from '../server/community/http.js'
import * as store from '../server/community/store.js'
import { commentBody, idOf, likeBody, MAX_PUBLICATION_BYTES, pageOf, publication } from '../server/community/validation.js'

const notFound = 'Сборка не найдена или уже снята с публикации.'

export default async function handler(req: BodyRequest, res: ServerResponse) {
  try {
    if (!dbConfigured()) throw new CommunityError(503, 'Сообщество KartLab пока недоступно.')
    const params = new URL(req.url ?? '/', 'http://localhost').searchParams
    const id = params.has('id') ? idOf(params.get('id')) : undefined
    const action = params.get('action')
    const method = req.method
    if (method === 'GET') {
      if (action !== null) throw new CommunityError(400, 'Неизвестный запрос.')
      const sort = params.get('sort') ?? 'latest'
      if (sort !== 'latest' && sort !== 'top' && sort !== 'mine') {
        throw new CommunityError(400, 'Неверный порядок сортировки.')
      }
      const user = await getSession(req)
      if (sort === 'mine' && !user) throw new CommunityError(401, 'Войдите в KartLab.')
      const local = sort === 'mine' && params.has('localProjectId') ? idOf(params.get('localProjectId')) : undefined
      const result = id
        ? await store.getBuild(id, pageOf(params.get('commentPage')), user?.id)
        : await store.listBuilds(sort, pageOf(params.get('page')), user?.id, local)
      return respond(res, 200, result)
    }
    const route = selectMutation(method, id, action)
    if (!route) {
      res.setHeader('Allow', 'GET, POST, PUT, DELETE')
      throw new CommunityError(405, 'Действие не поддерживается.')
    }
    allowMutation(req)
    const user = await getSession(req)
    if (!user) throw new CommunityError(401, 'Войдите в KartLab.')
    if (route === 'publish') {
      const input = publication(await jsonBody(req, MAX_PUBLICATION_BYTES))
      await store.consumeAllowance(user.id, 'publish')
      return respond(res, 200, await store.publishBuild(user.id, input))
    }
    if (route === 'comment') {
      const body = commentBody(await jsonBody(req, 12_500))
      await store.consumeAllowance(user.id, 'comment')
      return respond(res, 201, await store.addComment(id!, user.id, body))
    }
    await store.consumeAllowance(user.id, 'write')
    if (route === 'like') {
      return respond(res, 200, await store.setLike(id!, user.id, likeBody(await jsonBody(req, 1_024))))
    }
    if (route === 'delete-comment') await store.deleteComment(id!, idOf(params.get('commentId')), user.id)
    else await store.unpublishBuild(id!, user.id)
    return respond(res, 204, null)
  } catch (error) {
    if (error instanceof CommunityError) {
      if (error.status === 429) res.setHeader('Retry-After', '60')
      return respond(res, error.status, { error: error.message })
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2025' || error.code === 'P2003') return respond(res, 404, { error: notFound })
      if (['P1001', 'P1002', 'P1017', 'P2021', 'P2024'].includes(error.code)) {
        return respond(res, 503, { error: 'Сообщество KartLab временно недоступно.' })
      }
    }
    // Never log Prisma messages, incoming bodies or credentials.
    console.error('community request failed', error instanceof Error ? error.name : 'unknown')
    return respond(res, 500, { error: 'Не удалось выполнить действие. Попробуйте ещё раз.' })
  }
}

function selectMutation(method?: string, id?: string, action?: string | null) {
  if (method === 'POST' && !id && !action) return 'publish'
  if (method === 'POST' && id && action === 'comment') return 'comment'
  if (method === 'PUT' && id && action === 'like') return 'like'
  if (method === 'DELETE' && id && action === 'comment') return 'delete-comment'
  if (method === 'DELETE' && id && !action) return 'unpublish'
  return null
}
