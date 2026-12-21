import type { IncomingMessage, ServerResponse } from 'node:http'
import { appOrigin } from './config.js'

export function cookie(req: IncomingMessage, name: string) {
  for (const pair of (req.headers.cookie ?? '').split(';')) {
    const item = pair.trim()
    if (item.startsWith(name + '=')) return item.slice(name.length + 1)
  }
  return null
}

export function cookieName(name: string) {
  return appOrigin()?.startsWith('http:') ? `kartlab_${name}` : `__Host-kartlab_${name}`
}

export function setCookie(res: ServerResponse, name: string, value: string, seconds: number) {
  const previous = res.getHeader('Set-Cookie')
  const existing = Array.isArray(previous) ? previous.map(String) : previous ? [String(previous)] : []
  const secure = name.startsWith('__Host-') ? '; Secure' : ''
  res.setHeader('Set-Cookie', [...existing,
    `${name}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; SameSite=Lax${secure}`])
}
