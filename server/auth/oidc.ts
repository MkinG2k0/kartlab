import type { IncomingMessage, ServerResponse } from 'node:http'
import * as oidc from 'openid-client'
import { jwtVerify, SignJWT } from 'jose'
import { appOrigin, enabledProviders, errorReturnTo, readProvider, safeReturnTo, signingKey, type Provider } from './config.js'
import { cookie, cookieName, setCookie } from './cookies.js'
import { issueSession } from './session.js'

const ttl = 600
const audience = 'kartlab:oauth'
type Transaction = { state: string; verifier: string; nonce?: string; returnTo: string }

function options(provider: Provider) {
  const origin = appOrigin()
  const key = signingKey()
  const data = readProvider(provider)
  if (!origin || !key || !data || !enabledProviders().includes(provider)) throw new Error('AuthUnavailable')
  return { origin, key, data, callback: `${origin}/api/auth/callback/${provider}` }
}

async function discovery(provider: Provider, data: NonNullable<ReturnType<typeof readProvider>>) {
  // Telegram documents raw Base64(client_id:client_secret) for its Basic header,
  // and a separate client_id field. Leave the exchange and verification to OIDC.
  const telegramBasic: oidc.ClientAuth = (_issuer, _client, _body, headers) => {
    headers.set('Authorization', 'Basic ' + Buffer.from(data.id + ':' + data.secret).toString('base64'))
  }
  return oidc.discovery(new URL(data.issuer), data.id, { id_token_signed_response_alg: 'RS256' },
    provider === 'telegram' ? telegramBasic : oidc.ClientSecretPost(data.secret),
    { timeout: 8, execute: [oidc.enableNonRepudiationChecks] })
}

function txCookie(provider: Provider) {
  return cookieName(`oauth_${provider}`)
}

export function redirect(res: ServerResponse, target: string) {
  res.statusCode = 303
  res.setHeader('Location', target)
  res.end()
}

export async function startLogin(res: ServerResponse, provider: Provider, target: string | null) {
  const { callback, key, data } = options(provider)
  const configuration = await discovery(provider, data)
  const transaction: Transaction = {
    state: oidc.randomState(), verifier: oidc.randomPKCECodeVerifier(),
    ...(provider === 'google' ? { nonce: oidc.randomNonce() } : {}),
    returnTo: safeReturnTo(target),
  }
  const url = oidc.buildAuthorizationUrl(configuration, {
    redirect_uri: callback, scope: data.scope, state: transaction.state,
    code_challenge_method: 'S256', code_challenge: await oidc.calculatePKCECodeChallenge(transaction.verifier),
    ...(transaction.nonce ? { nonce: transaction.nonce } : {}),
  })
  const signed = await new SignJWT({ ...transaction, provider }).setProtectedHeader({ alg: 'HS256' })
    .setAudience(audience).setIssuedAt().setExpirationTime(`${ttl}s`).sign(key)
  setCookie(res, txCookie(provider), signed, ttl)
  redirect(res, url.href)
}

export async function finishLogin(req: IncomingMessage, res: ServerResponse, provider: Provider) {
  let returnTo = '/'
  try {
    const { callback, key, data } = options(provider)
    const value = cookie(req, txCookie(provider))
    setCookie(res, txCookie(provider), '', 0)
    if (!value || value.length > 4000) throw new Error('MissingTransaction')
    const { payload } = await jwtVerify(value, key, {
      audience, algorithms: ['HS256'], maxTokenAge: ttl, requiredClaims: ['exp'],
    })
    if (payload.provider !== provider || typeof payload.state !== 'string' || typeof payload.verifier !== 'string'
      || (provider === 'google' && typeof payload.nonce !== 'string')) throw new Error('InvalidTransaction')
    returnTo = safeReturnTo(payload.returnTo)
    const queryIndex = (req.url ?? '').indexOf('?')
    const url = new URL(callback)
    url.search = queryIndex < 0 ? '' : req.url!.slice(queryIndex)
    const config = await discovery(provider, data)
    const tokens = await oidc.authorizationCodeGrant(config, url, {
      expectedState: payload.state, pkceCodeVerifier: payload.verifier, idTokenExpected: true,
      ...(typeof payload.nonce === 'string' ? { expectedNonce: payload.nonce } : {}),
    }, provider === 'telegram' ? { client_id: data.id } : undefined)
    const claims = tokens.claims()
    if (!claims || typeof claims.sub !== 'string' || !claims.sub || claims.sub.length > 255) {
      throw new Error('MissingSubject')
    }
    const label = typeof claims.name === 'string' ? claims.name
      : typeof claims.preferred_username === 'string' ? claims.preferred_username : ''
    const name = label.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 100) || 'Участник KartLab'
    await issueSession(req, res, provider, claims.sub, name)
    redirect(res, returnTo)
  } catch (error) {
    // Only the error class; provider errors can contain tokens, codes or personal data.
    console.warn('KartLab login callback failed', provider, error instanceof Error ? error.name : 'Unknown')
    redirect(res, errorReturnTo(returnTo))
  }
}
