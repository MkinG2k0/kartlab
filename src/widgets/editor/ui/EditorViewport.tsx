import type { ReactNode, Ref } from 'react'
import { LoaderCircle, Scissors, TriangleAlert } from 'lucide-react'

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

type JointStatusProps = {
  warnings: number
  pending: boolean
  progress: number
  joints: number
  caps: number
  openJoints: () => void
}

export function EditorJointStatus({
  warnings,
  pending,
  progress,
  joints,
  caps,
  openJoints,
}: JointStatusProps) {
  return (
    <button className={'joint-state ' + (warnings ? 'warning' : '')} onClick={openJoints}>
      {pending ? (
        <>
          <LoaderCircle className="animate-spin" />
          Расчёт стыков · {progress}%
        </>
      ) : warnings ? (
        <>
          <TriangleAlert />
          Проверьте стыки · {warnings}
        </>
      ) : (
        <>
          <Scissors />
          Стыки · {joints}
          {caps > 0 ? '　Заглушки · ' + caps : ''}
        </>
      )}
    </button>
  )
}
