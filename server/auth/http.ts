import type { IncomingMessage, ServerResponse } from 'node:http'
import { appOrigin, asProvider, enabledProviders, errorReturnTo, type Provider } from './config.js'
import { finishLogin, redirect, startLogin } from './oidc.js'
import { getSession, revokeSession } from './session.js'

function prepare(res: ServerResponse) {
  res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('X-Content-Type-Options', 'nosniff')
}

function json(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(body))
}

function method(res: ServerResponse, allow: 'GET' | 'POST') {
  res.setHeader('Allow', allow)
  return json(res, 405, { error: 'METHOD_NOT_ALLOWED' })
}

export async function authRequest(req: IncomingMessage, res: ServerResponse) {
  prepare(res)
  const query = new URL(req.url ?? '/', 'http://localhost').searchParams
  try {
    switch (query.get('action') ?? 'session') {
      case 'session':
        if (req.method !== 'GET') return method(res, 'GET')
        return json(res, 200, { user: await getSession(req), providers: enabledProviders() })
      case 'signin': {
        if (req.method !== 'GET') return method(res, 'GET')
        const provider = asProvider(query.get('provider'))
        if (!provider) return json(res, 400, { error: 'UNKNOWN_PROVIDER' })
        return await signInRequest(req, res, provider)
      }
      case 'logout':
        if (req.method !== 'POST') return method(res, 'POST')
        if (!appOrigin() || req.headers.origin !== appOrigin()) return json(res, 403, { error: 'ORIGIN_REJECTED' })
        await revokeSession(req, res)
        return json(res, 200, { user: null })
      default:
        return json(res, 404, { error: 'NOT_FOUND' })
    }
  } catch (error) {
    console.warn('KartLab auth request failed', error instanceof Error ? error.name : 'Unknown')
    return json(res, 503, { error: 'AUTH_UNAVAILABLE' })
  }
}

export async function signInRequest(req: IncomingMessage, res: ServerResponse, provider: Provider) {
  prepare(res)
  if (req.method !== 'GET') return method(res, 'GET')
  const query = new URL(req.url ?? '/', 'http://localhost').searchParams
  try {
    await startLogin(res, provider, query.get('returnTo'))
  } catch {
    redirect(res, errorReturnTo(query.get('returnTo') ?? '/'))
  }
}

export async function callbackRequest(req: IncomingMessage, res: ServerResponse, provider: Provider) {
  prepare(res)
  if (req.method !== 'GET') return method(res, 'GET')
  return finishLogin(req, res, provider)
}
