import { createHash, randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { db } from '../db.js'
import { cookie, cookieName, setCookie } from './cookies.js'
import type { Provider } from './config.js'

const ttl = 30 * 24 * 60 * 60
const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex')
const userSelect = { id: true, name: true } as const

function readToken(req: IncomingMessage) {
  const value = cookie(req, cookieName('session'))
  return value && /^[A-Za-z0-9_-]{43}$/.test(value) ? value : null
}

export async function getSession(req: IncomingMessage): Promise<{ id: string; name: string } | null> {
  const token = readToken(req)
  if (!token || !process.env.DATABASE_URL) return null
  const session = await db().authSession.findUnique({
    where: { tokenHash: tokenHash(token) },
    select: { expiresAt: true, user: { select: userSelect } },
  })
  return session && session.expiresAt > new Date() ? session.user : null
}

export async function revokeSession(req: IncomingMessage, res: ServerResponse) {
  const token = readToken(req)
  if (token && process.env.DATABASE_URL) {
    await db().authSession.deleteMany({ where: { tokenHash: tokenHash(token) } })
  }
  setCookie(res, cookieName('session'), '', 0)
}

export async function issueSession(req: IncomingMessage, res: ServerResponse,
  provider: Provider, subject: string, name: string) {
  const where = { provider_subject: { provider, subject } }
  const include = { user: { select: userSelect } }
  // The provider namespace is part of the key. Never auto-link by name/email.
  let account = await db().authAccount.findUnique({ where, include })
  if (!account) {
    try {
      account = await db().authAccount.create({
        data: { provider, subject, user: { create: { name } } }, include,
      })
    } catch (error) {
      if (!(error && typeof error === 'object' && 'code' in error && error.code === 'P2002')) throw error
      account = await db().authAccount.findUniqueOrThrow({ where, include })
    }
  }
  const old = readToken(req)
  const fresh = randomBytes(32).toString('base64url')
  const now = new Date()
  await db().$transaction([
    db().authSession.deleteMany({
      where: { OR: [
        { userId: account.user.id, expiresAt: { lte: now } },
        ...(old ? [{ tokenHash: tokenHash(old) }] : []),
      ] },
    }),
    db().authSession.create({
      data: { tokenHash: tokenHash(fresh), userId: account.user.id, expiresAt: new Date(+now + ttl * 1000) },
    }),
  ])
  setCookie(res, cookieName('session'), fresh, ttl)
}
