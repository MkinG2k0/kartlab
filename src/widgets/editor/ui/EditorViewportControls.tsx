import { Box, Eye, EyeOff, Focus, Grid2X2 } from 'lucide-react'
import { planes, type CameraView } from '@/shared/lib/viewport'
import type { Settings } from '../lib/view'
import { EditorMeasurementViewSettings } from './EditorToolbarSettings'

type ViewSettings = Pick<Settings, 'plane' | 'height' | 'grid'>

type Props = {
  settings: ViewSettings
  cameraView: CameraView
  axisSettings: (change: Partial<Pick<ViewSettings, 'grid' | 'height'>>) => void
  orient: (view: CameraView) => void
  frameSelection: () => void
  showMeasurementSettings: boolean
  objectVisibility?: { hidden: boolean; disabled: boolean; toggle: () => void }
}

export function EditorViewportControls({
  settings,
  cameraView,
  axisSettings,
  orient,
  frameSelection,
  showMeasurementSettings,
  objectVisibility,
}: Props) {
  return (
    <div className="stage-top">
      <div className="view-buttons">
        <button
          className={cameraView === '3D' ? 'enabled' : ''}
          aria-pressed={cameraView === '3D'}
          title="Изометрия"
          onClick={() => orient('3D')}
        >
          <Box /> 3D
        </button>
        {planes.map((pl, i) => (
          <button
            key={pl}
            className={cameraView === pl ? 'enabled' : ''}
            aria-pressed={cameraView === pl}
            title={['Сверху', 'Спереди', 'Справа'][i]}
            onClick={() => orient(pl)}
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
        {objectVisibility && (
          <button
            type="button"
            className={objectVisibility.hidden ? 'enabled' : ''}
            title={objectVisibility.hidden ? 'Показать объекты и трассы' : 'Скрыть объекты и трассы'}
            aria-label="Скрыть объекты"
            aria-pressed={objectVisibility.hidden}
            disabled={objectVisibility.disabled}
            onClick={objectVisibility.toggle}
          >
            {objectVisibility.hidden ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
          </button>
        )}
        {showMeasurementSettings && (
          <EditorMeasurementViewSettings settings={settings} setHeight={(height) => axisSettings({ height })} />
        )}
      </div>
    </div>
  )
}
