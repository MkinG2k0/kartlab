import type { IncomingMessage, ServerResponse } from 'node:http'

export class CommunityError extends Error {
  constructor(public readonly status: number, message: string) { super(message) }
}

export function respond(res: ServerResponse, status: number, data: unknown) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'private, no-store')
  res.setHeader('x-content-type-options', 'nosniff')
  res.end(status === 204 ? undefined : JSON.stringify(data))
}

export type BodyRequest = IncomingMessage & { body?: unknown }

function tooLarge(): never { throw new CommunityError(413, 'Сборка превышает допустимый размер.') }

export async function jsonBody(req: BodyRequest, maxBytes: number): Promise<unknown> {
  const mediaType = req.headers['content-type']?.split(';', 1)[0].trim().toLowerCase()
  if (mediaType !== 'application/json') throw new CommunityError(415, 'Ожидается JSON.')
  if (Number(req.headers['content-length']) > maxBytes) tooLarge()
  let body: unknown
  try { body = req.body }
  catch { throw new CommunityError(400, 'Не удалось прочитать данные запроса.') }
  if (body !== undefined) {
    if (typeof body !== 'string' && !Buffer.isBuffer(body)) {
      let size: number
      try { size = Buffer.byteLength(JSON.stringify(body)) }
      catch { throw new CommunityError(400, 'Не удалось прочитать данные запроса.') }
      if (size > maxBytes) tooLarge()
      return body
    }
    const raw = typeof body === 'string' ? body : body.toString('utf8')
    if (Buffer.byteLength(raw) > maxBytes) tooLarge()
    return decodeBody(raw)
  }
  let length = 0
  let exceeded = false
  const chunks: Buffer[] = []
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    length += buffer.length
    if (length > maxBytes) exceeded = true
    if (!exceeded) chunks.push(buffer)
    else break
  }
  if (exceeded) {
    req.resume()
    tooLarge()
  }
  return decodeBody(Buffer.concat(chunks).toString('utf8'))
}

function decodeBody(raw: string): unknown {
  try { return JSON.parse(raw) as unknown }
  catch { throw new CommunityError(400, 'Не удалось прочитать данные запроса.') }
}

export function allowMutation(req: IncomingMessage) {
  const origin = req.headers.origin
  const fetchSite = req.headers['sec-fetch-site']
  if (fetchSite !== undefined && fetchSite !== 'same-origin' && fetchSite !== 'none') {
    throw new CommunityError(403, 'Запрос должен быть отправлен с KartLab.')
  }
  // Browser requests always send Origin for mutations. Compare with the
  // request's own host so local and Vercel preview hosts are both supported.
  if (!origin || !req.headers.host) throw new CommunityError(403, 'Не указан источник запроса.')
  const protocol = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host)
    ? 'http:'
    : 'https:'
  if (origin !== protocol + '//' + req.headers.host) {
    throw new CommunityError(403, 'Запрос должен быть отправлен с KartLab.')
  }
}
