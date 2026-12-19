export type McpLogEntry = {
  id: string
  time: number
  method: string
  params: Record<string, unknown>
  status: 'pending' | 'ok' | 'error'
  durationMs?: number
  result?: unknown
  error?: string
  imagePreview?: string
}

export type McpStatusInfo = {
  connected: boolean
  port: number | null
  url: string | null
  connectedAt: number | null
  lastActivityAt: number | null
  busy: boolean
  reconnect: () => void
}
