import type { ReactNode, Ref } from 'react'

type Props = {
  canvas: Ref<HTMLCanvasElement>
  inspecting: boolean
  showLines: boolean
  children: ReactNode
}

export function EditorViewport({ canvas, inspecting, showLines, children }: Props) {
  return (
    <div className={'stage' + (inspecting ? ' inspect-active' : '')}>
      <canvas aria-label="Рабочая область 3D" ref={canvas} onContextMenu={(e) => e.preventDefault()} />
      <canvas className="guides" hidden={!showLines} aria-hidden="true" />
      <div className="snap-marker" hidden />
      <canvas className="axes" width={180} height={180} aria-hidden="true" />
      {children}
    </div>
  )
}

export function EditorNoWebGLNotice() {
  return <div className="no-gl">Для 3D нужен WebGL 2. Включите аппаратное ускорение браузера.</div>
}
