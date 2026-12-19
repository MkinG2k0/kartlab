import type { ReactNode, Ref } from 'react'
import { axisCubeFaces, cubeArrows } from '../lib/AxesOverlay'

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
      <div
        className="axes-cube"
        role="group"
        aria-label="Куб навигации"
        title="Перетащите куб для поворота вида"
        hidden
      >
        {axisCubeFaces.map(({ caption, label }, index) => (
          <button
            key={label}
            type="button"
            className="axes-cube-face"
            data-cube-face={index}
            aria-label={label}
            title={label}
          >
            {caption}
          </button>
        ))}
        {cubeArrows.map(({ direction }, index) => (
          <button
            key={direction}
            type="button"
            className="axes-cube-arrow"
            data-cube-arrow={index}
            data-direction={direction}
            hidden
          />
        ))}
      </div>
      {children}
    </div>
  )
}

export function EditorNoWebGLNotice() {
  return <div className="no-gl">Для 3D нужен WebGL 2. Включите аппаратное ускорение браузера.</div>
}
