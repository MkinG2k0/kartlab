export type Provider = 'google' | 'telegram'

const settings = {
  google: { issuer: 'https://accounts.google.com', scope: 'openid profile' },
  telegram: { issuer: 'https://oauth.telegram.org', scope: 'openid profile' },
}

export function asProvider(value: string | null): Provider | null {
  return value === 'google' || value === 'telegram' ? value : null
}

export function readProvider(provider: Provider) {
  const name = provider.toUpperCase()
  const id = process.env[`AUTH_${name}_ID`]?.trim()
  const secret = process.env[`AUTH_${name}_SECRET`]?.trim()
  return id && secret ? { id, secret, ...settings[provider] } : null
}

export function appOrigin(): string | null {
  try {
    const url = new URL(process.env.KARTLAB_ORIGIN ?? '')
    if (url.username || url.password || url.origin !== url.href.slice(0, -1)) return null
    if (url.protocol === 'https:') return url.origin
    if (url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)
      && !process.env.VERCEL_ENV) return url.origin
    return null
  } catch {
    return null
  }
}

export function signingKey(): Uint8Array | null {
  const secret = process.env.AUTH_SECRET
  if (!secret || !/^[A-Za-z0-9_-]{43,128}$/.test(secret)) return null
  const key = Buffer.from(secret, 'base64url')
  return key.length >= 32 ? key : null
}

export function enabledProviders(): Provider[] {
  return appOrigin() && signingKey() && process.env.DATABASE_URL
    ? (['google', 'telegram'] as const).filter(readProvider)
    : []
}

// KartLab only uses the root path with hash-based application routes.
export function safeReturnTo(value: unknown): string {
  if (typeof value !== 'string' || value.length > 700 || /[\u0000-\u0020\u007f\\]/.test(value)) return '/'
  if (value !== '/' && !value.startsWith('/#')) return '/'
  return '/' + new URL(value, 'https://kartlab.invalid').hash
}

export function errorReturnTo(target: string): string {
  return '/?auth=failed' + safeReturnTo(target).slice(1)
}
