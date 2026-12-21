import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import { after, before, test } from 'node:test'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import { authRequest, callbackRequest } from '../server/auth/http.js'
import { safeReturnTo } from '../server/auth/config.js'
import { db } from '../server/db.js'

const scope = process.env.KARTLAB_TEST_DATABASE_URL
const providers = { google: 'https://accounts.google.com', telegram: 'https://oauth.telegram.org' } as const
const { privateKey, publicKey } = await generateKeyPair('RS256')
const jwk = { ...await exportJWK(publicKey), kid: 'kartlab-test', use: 'sig', alg: 'RS256' }
const network = globalThis.fetch
const server = createServer((req, res) => {
  const match = /^\/api\/auth\/callback\/(google|telegram)\?/.exec(req.url ?? '')
  if (match) void callbackRequest(req, res, match[1] as keyof typeof providers)
  else void authRequest(req, res)
})
const flow = new Map<string, { issuer: string; nonce?: string; verifier: string }>()
let origin = ''

before(async () => {
  if (!scope) return
  server.listen(0, '127.0.0.1')
  await new Promise<void>((resolve) => server.once('listening', resolve))
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  origin = `http://127.0.0.1:${address.port}`
  Object.assign(process.env, {
    DATABASE_URL: scope,
    KARTLAB_ORIGIN: origin,
    AUTH_SECRET: randomBytes(32).toString('base64url'),
    AUTH_GOOGLE_ID: 'test-google', AUTH_GOOGLE_SECRET: 'test-google-secret',
    AUTH_TELEGRAM_ID: 'test-telegram', AUTH_TELEGRAM_SECRET: 'test-telegram-secret',
  })
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input.toString())
    const provider = (Object.keys(providers) as (keyof typeof providers)[]).find((key) => providers[key] === url.origin)
    if (!provider) return network(input, init)
    const issuer = providers[provider]
    if (url.pathname === '/.well-known/openid-configuration') return Response.json({
      issuer, authorization_endpoint: issuer + '/authorize', token_endpoint: issuer + '/token',
      jwks_uri: issuer + '/keys', response_types_supported: ['code'], subject_types_supported: ['public'],
      id_token_signing_alg_values_supported: ['RS256'], code_challenge_methods_supported: ['S256'],
    })
    if (url.pathname === '/keys') return Response.json({ keys: [jwk] })
    if (url.pathname === '/token') {
      const headers = new Headers(init?.headers)
      const form = new URLSearchParams(init?.body as URLSearchParams)
      const attempt = flow.get(form.get('code') ?? '')
      if (!attempt || attempt.issuer !== issuer) return Response.json({ error: 'invalid_grant' }, { status: 400 })
      flow.delete(form.get('code')!)
      assert.equal(form.get('code_verifier'), attempt.verifier)
      assert.equal(form.get('redirect_uri'), origin + '/api/auth/callback/' + provider)
      if (provider === 'telegram') {
        assert.equal(headers.get('authorization'), 'Basic ' + Buffer.from('test-telegram:test-telegram-secret').toString('base64'))
        assert.equal(form.get('client_id'), 'test-telegram')
      } else {
        assert.equal(form.get('client_secret'), 'test-google-secret')
        assert.equal(form.get('client_id'), 'test-google')
      }
      const id_token = await new SignJWT({ name: 'Участник теста', ...(attempt.nonce ? { nonce: attempt.nonce } : {}) })
        .setProtectedHeader({ alg: 'RS256', kid: 'kartlab-test' }).setIssuer(issuer)
        .setSubject('same-provider-subject').setIssuedAt().setExpirationTime('5m')
        .setAudience('test-' + provider).sign(privateKey)
      return Response.json({ access_token: 'fixture-only', token_type: 'Bearer', id_token })
    }
    throw new Error('Unexpected mocked provider request')
  }
})

after(async () => {
  globalThis.fetch = network
  if (scope) {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
    await db().$disconnect()
  }
})

test('login return target stays on the KartLab root and its hash routes', () => {
  assert.equal(safeReturnTo('/#community/publish/123'), '/#community/publish/123')
  assert.equal(safeReturnTo('/#деталь'), '/#%D0%B4%D0%B5%D1%82%D0%B0%D0%BB%D1%8C')
  for (const route of ['//example.org', '/\\outside', 'https://outside.test/', '/api/community', '/#bad\nheader']) {
    assert.equal(safeReturnTo(route), '/')
  }
})

test('both OIDC providers establish distinct DB sessions; logout revokes the cookie', { skip: !scope }, async () => {
  const identities = []
  for (const [provider, issuer] of Object.entries(providers)) {
    const url = origin + '/api/auth?action=signin&provider=' + provider
      + '&returnTo=' + encodeURIComponent('/#community/publish/123')
    const start = await fetch(url, { redirect: 'manual' })
    assert.equal(start.status, 303)
    assert.equal(start.headers.get('cache-control'), 'private, no-store')
    const login = new URL(start.headers.get('location') ?? '')
    assert.equal(login.origin, issuer)
    assert.equal(login.searchParams.get('code_challenge_method'), 'S256')
    const signedCookie = start.headers.getSetCookie()[0]
    assert.match(signedCookie, /HttpOnly; SameSite=Lax/)
    const transaction = signedCookie.split(';')[0]
    const payload = JSON.parse(Buffer.from(transaction.split('.')[1], 'base64url').toString())
    const code = randomBytes(16).toString('hex')
    const state = login.searchParams.get('state')
    flow.set(code, { issuer, nonce: login.searchParams.get('nonce') ?? undefined, verifier: payload.verifier })
    const callback = await fetch(origin + '/api/auth/callback/' + provider + '?code=' + code + '&state=' + state,
      { redirect: 'manual', headers: { cookie: transaction } })
    assert.equal(callback.headers.get('location'), '/#community/publish/123')
    const cookies = callback.headers.getSetCookie()
    const session = cookies.find((value) => value.startsWith('kartlab_session='))?.split(';')[0]
    assert.ok(session)
    const headers = { cookie: session }
    const current = await fetch(origin + '/api/auth?action=session', { headers }).then((res) => res.json())
    assert.equal(current.user.name, 'Участник теста')
    identities.push(current.user.id)
    assert.equal((await fetch(origin + '/api/auth?action=logout', {
      method: 'POST', headers: { ...headers, origin },
    })).status, 200)
    const revoked = await fetch(origin + '/api/auth', { headers }).then((res) => res.json())
    assert.equal(revoked.user, null)
  }
  assert.notEqual(identities[0], identities[1])
})

test('callback without a matching browser transaction never creates a session', { skip: !scope }, async () => {
  const response = await fetch(origin + '/api/auth/callback/google?code=unused&state=unused', { redirect: 'manual' })
  assert.equal(response.status, 303)
  assert.equal(response.headers.get('location'), '/?auth=failed')
  assert.ok(response.headers.getSetCookie().every((value) => !value.startsWith('kartlab_session=')))
})
