import { Box, Focus, Grid2X2 } from 'lucide-react'
import { axes, normal, planes, type Plane } from '@/shared/lib/viewport'
import type { Settings } from '../lib/view'
import { Num } from './EditorFields'

type ViewSettings = Pick<Settings, 'plane' | 'height' | 'grid'>

type Props = {
  settings: ViewSettings
  axisSettings: (change: Partial<ViewSettings>) => void
  orient: (plane: Plane | '3D') => void
  frameSelection: () => void
  showHeight: boolean
}

export function EditorViewportControls({
  settings,
  axisSettings,
  orient,
  frameSelection,
  showHeight,
}: Props) {
  return (
    <div className="stage-top">
      <div className="view-buttons">
        <button title="Изометрия" onClick={() => orient('3D')}>
          <Box /> 3D
        </button>
        {planes.map((pl, i) => (
          <button
            key={pl}
            className={settings.plane === pl ? 'enabled' : ''}
            title={['Сверху', 'Спереди', 'Справа'][i]}
            onClick={() => {
              axisSettings({ plane: pl, height: 0 })
              orient(pl)
            }}
          >
            {pl}
          </button>
        ))}
        <button title="Вписать модель · F" onClick={frameSelection}>
          <Focus />
        </button>
        <button
          className={settings.grid ? 'enabled' : ''}
          title={settings.grid ? 'Скрыть сетку' : 'Показать сетку'}
          aria-pressed={settings.grid}
          onClick={() => axisSettings({ grid: !settings.grid })}
        >
          <Grid2X2 />
        </button>
      </div>
      {showHeight && (
        <Num
          label={axes[normal(settings.plane)]}
          value={settings.height}
          set={(height) => axisSettings({ height })}
          unit="мм"
        />
      )}
    </div>
  )
}
