import { createServer } from 'node:http'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createServer as createVite } from 'vite'
import { authRequest, callbackRequest, signInRequest } from '../server/auth/http.js'
import { asProvider } from '../server/auth/config.js'
import community from '../api/community.js'
import profileProjects from '../api/profile/projects.js'

const port = Number(process.env.PORT ?? 5174)
const host = '127.0.0.1'
process.env.KARTLAB_ORIGIN ??= `http://${host}:${port}`

async function api(req: IncomingMessage, res: ServerResponse) {
  const pathname = new URL(req.url ?? '/', 'http://localhost').pathname
  if (pathname === '/api/community') return community(req, res)
  if (pathname === '/api/profile/projects') return profileProjects(req, res)
  if (pathname === '/api/auth') return authRequest(req, res)
  const match = /^\/api\/auth\/(callback\/)?([^/]+)$/.exec(pathname)
  const provider = asProvider(match?.[2] ?? null)
  if (provider) return match?.[1] ? callbackRequest(req, res, provider) : signInRequest(req, res, provider)
  res.writeHead(404, { 'Content-Type': 'application/json' }).end('{"error":"NOT_FOUND"}')
}

const server = createServer((req, res) => {
  if (req.url?.startsWith('/api/')) {
    void api(req, res).catch(() => {
      if (!res.headersSent) res.writeHead(500).end()
      else res.destroy()
    })
  } else vite.middlewares(req, res)
})
const vite = await createVite({ server: { middlewareMode: true, hmr: { server } } })
server.listen(port, host, () => console.log(`KartLab + community: http://${host}:${port}`))
