import { useCallback, useEffect, useRef, useState } from 'react'
import type { McpLogEntry, McpStatusInfo } from '@/shared/api/mcp/mcpStatus'
import { buildLiveCatalog, executeMcpMethod, type McpAppApi } from './commands'

function getMcpPort(): number | null {
  if (typeof window === 'undefined') return null
  const params = new URLSearchParams(window.location.search)
  const explicit = params.get('mcpPort')
  if (explicit) {
    const n = Number(explicit)
    return Number.isFinite(n) && n > 0 ? n : null
  }
  const host = window.location.hostname
  if (host === 'localhost' || host === '127.0.0.1' || host === '') return 4177
  return null
}

function sanitizeResultForLog(result: unknown): { logged: unknown; imagePreview?: string } {
  if (result && typeof result === 'object' && 'dataUrl' in result) {
    const obj = result as Record<string, unknown>
    const dataUrl = typeof obj.dataUrl === 'string' ? obj.dataUrl : undefined
    const rest: Record<string, unknown> = { ...obj }
    if (dataUrl) rest.dataUrl = `[PNG ${Math.round(dataUrl.length / 1024)} KB]`
    return { logged: rest, imagePreview: dataUrl }
  }
  return { logged: result }
}

const MAX_MCP_LOGS = 100

export function useAppMcpBridge(api: McpAppApi, ready: boolean): {
  status: McpStatusInfo
  logs: McpLogEntry[]
  clearLogs: () => void
} {
  const apiRef = useRef(api)
  apiRef.current = api
  const port = getMcpPort()
  const [connected, setConnected] = useState(false)
  const [connectedAt, setConnectedAt] = useState<number | null>(null)
  const [lastActivityAt, setLastActivityAt] = useState<number | null>(null)
  const [logs, setLogs] = useState<McpLogEntry[]>([])
  const [reconnectTick, setReconnectTick] = useState(0)

  const reconnect = useCallback(() => {
    setReconnectTick((n) => n + 1)
  }, [])

  const clearLogs = useCallback(() => {
    setLogs([])
  }, [])

  useEffect(() => {
    if (!port || !ready) return
    let ws: WebSocket | null = null
    let timer = 0
    let disposed = false

    const connect = () => {
      if (disposed) return
      try {
        ws = new WebSocket(`ws://127.0.0.1:${port}`)
      } catch {
        timer = window.setTimeout(connect, 3000)
        return
      }
      ws.onopen = () => {
        setConnected(true)
        setConnectedAt(Date.now())
        const active = apiRef.current.getEditor()?.getProject()
        ws?.send(
          JSON.stringify({
            type: 'hello',
            info: { screen: active ? 'editor' : 'home', projectName: active?.name ?? null },
            catalog: buildLiveCatalog(),
          }),
        )
      }
      ws.onmessage = async (ev) => {
        let msg: { id?: string; method?: string; params?: Record<string, unknown> }
        try {
          msg = JSON.parse(String(ev.data))
        } catch {
          return
        }
        if (!msg.id || !msg.method) return
        const entryId = `${Date.now()}-${msg.id}`
        const startedAt = performance.now()
        const now = Date.now()
        const params = msg.params ?? {}
        setLastActivityAt(now)
        setLogs((prev) =>
          [
            {
              id: entryId,
              time: now,
              method: 'kartlab_' + msg.method,
              params,
              status: 'pending' as const,
            },
            ...prev,
          ].slice(0, MAX_MCP_LOGS),
        )
        try {
          const result = await executeMcpMethod(apiRef.current, msg.method, params)
          const durationMs = Math.round(performance.now() - startedAt)
          const { logged, imagePreview } = sanitizeResultForLog(result)
          setLogs((prev) =>
            prev.map((item) =>
              item.id === entryId
                ? { ...item, status: 'ok', durationMs, result: logged, imagePreview }
                : item,
            ),
          )
          ws?.send(JSON.stringify({ id: msg.id, result }))
        } catch (err) {
          const durationMs = Math.round(performance.now() - startedAt)
          const error = err instanceof Error ? err.message : String(err)
          setLogs((prev) =>
            prev.map((item) =>
              item.id === entryId ? { ...item, status: 'error', durationMs, error } : item,
            ),
          )
          ws?.send(JSON.stringify({ id: msg.id, error }))
        }
      }
      ws.onclose = () => {
        setConnected(false)
        setConnectedAt(null)
        ws = null
        if (!disposed) timer = window.setTimeout(connect, 3000)
      }
      ws.onerror = () => {
        ws?.close()
      }
    }

    connect()
    return () => {
      disposed = true
      clearTimeout(timer)
      ws?.close()
      setConnected(false)
    }
  }, [port, ready, reconnectTick])

  return {
    status: {
      connected,
      port,
      url: port ? `ws://127.0.0.1:${port}` : null,
      connectedAt,
      lastActivityAt,
      busy: logs.some((x) => x.status === 'pending'),
      reconnect,
    },
    logs,
    clearLogs,
  }
}
