import { fmt, type Coord } from '@/entities/project'
import { axes } from '@/shared/lib/viewport'
import type { Settings } from '../lib/view'

type Props = {
  settings: Pick<Settings, 'plane' | 'snap' | 'step'>
  zoomSteps: { move: number; angle: number }
  coords: Coord
}

export function EditorStatusBar({ settings, zoomSteps, coords }: Props) {
  return (
    <footer className="ed-foot">
      <span>Плоскость {settings.plane}</span>
      <span>
        {settings.snap
          ? `Шаг ${fmt(zoomSteps.move)} мм${zoomSteps.move !== settings.step ? ` (база ${fmt(settings.step)})` : ''} · Угол ${fmt(zoomSteps.angle)}°`
          : 'Без привязки'}
      </span>
      <div className="ml-auto flex gap-4">
        {coords.map((v, i) => (
          <span key={i}>
            <b>{axes[i]}</b> {fmt(v)}
          </span>
        ))}{' '}
        мм
      </div>
    </footer>
  )
}
