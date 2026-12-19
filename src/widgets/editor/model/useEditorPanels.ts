import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'

export const LEFT_PANEL_MIN = 180
export const LEFT_PANEL_MAX = 520
const LEFT_PANEL_DEFAULT = 245
export const RIGHT_PANEL_MIN = 220
export const RIGHT_PANEL_MAX = 560
const RIGHT_PANEL_DEFAULT = 286
const STAGE_MIN_WIDTH = 300

function loadPanelWidth(
  key: string,
  fallback: number,
  min: number,
  max: number,
) {
  try {
    const raw = Number(localStorage.getItem(key))
    if (Number.isFinite(raw) && raw > 0)
      return Math.max(min, Math.min(max, Math.round(raw)))
  } catch {
    /* Storage may be unavailable. */
  }
  return fallback
}

export function defaultLeftWidth() {
  return window.innerWidth <= 1250 ? 214 : LEFT_PANEL_DEFAULT
}

export function defaultRightWidth() {
  return window.innerWidth <= 1250 ? 261 : RIGHT_PANEL_DEFAULT
}

export function useEditorPanels(showTemplateInspector?: boolean) {
  const [left, toggleLeft] = useState(window.innerWidth > 1000),
    [right, toggleRight] = useState(window.innerWidth > 760)
  useEffect(() => {
    if (!showTemplateInspector) return
    toggleRight(true)
    if (window.innerWidth <= 760) toggleLeft(false)
  }, [showTemplateInspector])
  const [leftWidth, setLeftWidth] = useState(() =>
    loadPanelWidth(
      'kartlab.panel.leftWidth',
      defaultLeftWidth(),
      LEFT_PANEL_MIN,
      LEFT_PANEL_MAX,
    ),
  )
  const [rightWidth, setRightWidth] = useState(() =>
    loadPanelWidth(
      'kartlab.panel.rightWidth',
      defaultRightWidth(),
      RIGHT_PANEL_MIN,
      RIGHT_PANEL_MAX,
    ),
  )
  const [resizingPanel, setResizingPanel] = useState<'left' | 'right' | null>(
    null,
  )
  const workRef = useRef<HTMLElement>(null)
  useEffect(() => {
    try {
      localStorage.setItem('kartlab.panel.leftWidth', String(leftWidth))
    } catch {
      /* Ignore storage errors. */
    }
  }, [leftWidth])
  useEffect(() => {
    try {
      localStorage.setItem('kartlab.panel.rightWidth', String(rightWidth))
    } catch {
      /* Ignore storage errors. */
    }
  }, [rightWidth])
  const clampPanelWidth = (side: 'left' | 'right', next: number) => {
    const min = side === 'left' ? LEFT_PANEL_MIN : RIGHT_PANEL_MIN
    const hardMax = side === 'left' ? LEFT_PANEL_MAX : RIGHT_PANEL_MAX
    const totalW = workRef.current?.clientWidth || window.innerWidth
    const otherW =
      side === 'left' ? (right ? rightWidth : 0) : left ? leftWidth : 0
    const availMax = Math.max(min, totalW - otherW - STAGE_MIN_WIDTH)
    return Math.round(Math.max(min, Math.min(hardMax, availMax, next)))
  }
  const startPanelResize = (
    side: 'left' | 'right',
    e: ReactPointerEvent<HTMLDivElement>,
  ) => {
    if (e.button !== 0) return
    e.preventDefault()
    const startX = e.clientX
    const startW = side === 'left' ? leftWidth : rightWidth
    setResizingPanel(side)
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX
      const raw = side === 'left' ? startW + dx : startW - dx
      const clamped = clampPanelWidth(side, raw)
      if (side === 'left') setLeftWidth(clamped)
      else setRightWidth(clamped)
    }
    const onUp = () => {
      setResizingPanel(null)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }
  const handleResizerKey = (
    side: 'left' | 'right',
    e: KeyboardEvent<HTMLDivElement>,
  ) => {
    const step = e.shiftKey ? 40 : 16
    if (e.key === 'Home') {
      e.preventDefault()
      if (side === 'left') setLeftWidth(defaultLeftWidth())
      else setRightWidth(defaultRightWidth())
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      const dir = e.key === 'ArrowRight' ? 1 : -1
      const delta = side === 'left' ? dir * step : -dir * step
      if (side === 'left')
        setLeftWidth((w) => clampPanelWidth('left', w + delta))
      else setRightWidth((w) => clampPanelWidth('right', w + delta))
    }
  }
  return {
    left,
    toggleLeft,
    right,
    toggleRight,
    leftWidth,
    setLeftWidth,
    rightWidth,
    setRightWidth,
    resizingPanel,
    workRef,
    startPanelResize,
    handleResizerKey,
  }
}
