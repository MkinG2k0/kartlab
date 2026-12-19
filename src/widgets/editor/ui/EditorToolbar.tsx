import type { ReactNode } from 'react'
import {
  Copy,
  FlipHorizontal2,
  Grid2X2,
  Magnet,
  MousePointer2,
  Move,
  PanelLeft,
  PanelRight,
  PenTool,
  Rotate3d,
  Ruler,
  Shapes,
  Slash,
  Spline,
  Trash2,
} from 'lucide-react'
import type { Projection3d } from '@/shared/lib/viewport'
import type { Settings, Tool } from '../lib/view'
import { EditorToolbarSettings, type EditorJointStatus } from './EditorToolbarSettings'
import type { EditorViewPresetsOptions } from './EditorViewPresets'

const drawingTools = [
  { key: 'select', label: 'Выбор', shortcut: 'V', Icon: MousePointer2 },
  { key: 'line', label: 'Линия', shortcut: 'L', Icon: Slash },
  { key: 'pen', label: 'Перо', shortcut: 'P', Icon: PenTool },
  { key: 'curve', label: 'Безье', shortcut: 'B', Icon: Spline },
  { key: 'measure', label: 'Замер', shortcut: 'M', Icon: Ruler },
] as const

type GridSettings = Pick<Settings, 'grid' | 'lines' | 'snap' | 'step' | 'plane' | 'height'>

type Props = {
  hidden: boolean
  left: boolean
  right: boolean
  toggleLeft: () => void
  toggleRight: () => void
  tool: Tool
  switchTool: (tool: Tool) => void
  addingObject: boolean
  addObject: () => void
  hasSelection: boolean
  rotating: boolean
  moveSelection: () => void
  rotateSelection: () => void
  duplicateSelection: () => void
  removeSelection: () => void
  settings: GridSettings
  axisSettings: (change: Partial<GridSettings>) => void
  projection3d: Projection3d
  setProjection3d: (value: Projection3d) => void
  iconsOnly: boolean
  setIconsOnly: (value: boolean) => void
  viewPresets?: EditorViewPresetsOptions
  symmetric: boolean
  toggleSymmetry: () => void
  hasAutoJoint: boolean
  jointStatus?: EditorJointStatus
  toggleAutoJoint: () => void
  openJoints: () => void
}

function Tools({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="tools grid shrink-0" role="group" aria-label={label}>
      <div className="flex items-center gap-1">{children}</div>
    </div>
  )
}

export function EditorToolbar({
  hidden,
  left,
  right,
  toggleLeft,
  toggleRight,
  tool,
  switchTool,
  addingObject,
  addObject,
  hasSelection,
  rotating,
  moveSelection,
  rotateSelection,
  duplicateSelection,
  removeSelection,
  settings,
  axisSettings,
  projection3d,
  setProjection3d,
  iconsOnly,
  setIconsOnly,
  viewPresets,
  symmetric,
  toggleSymmetry,
  hasAutoJoint,
  jointStatus,
  toggleAutoJoint,
  openJoints,
}: Props) {
  return (
    <div
      className={
        'toolbar relative items-center' + (hidden ? '' : ' flex') + (iconsOnly ? ' toolbar-icons-only' : '')
      }
      hidden={hidden}
    >
      <button
        className={'icon ' + (left ? 'enabled' : '')}
        title="Дерево деталей"
        aria-pressed={left}
        onClick={toggleLeft}
      >
        <PanelLeft />
      </button>
      <div className="scrollbar flex flex-1 items-center gap-3">
        <Tools label="Построение">
          {drawingTools.map(({ key, label, shortcut, Icon }) => (
            <button
              key={key}
              className={tool === key ? 'chosen' : ''}
              title={label + ' · ' + shortcut}
              aria-label={label}
              aria-pressed={tool === key}
              onClick={() => switchTool(key)}
            >
              <Icon />
              <span>{label}</span>
            </button>
          ))}
          <button
            className={addingObject ? 'chosen' : ''}
            title="Добавить примитив, объект или магистраль · O"
            aria-label="Добавить"
            onClick={addObject}
          >
            <Shapes />
            <span>Добавить</span>
          </button>
          <button
            className={symmetric ? 'chosen' : ''}
            title="Симметричное построение"
            aria-label="Симметрия"
            aria-pressed={symmetric}
            onClick={toggleSymmetry}
          >
            <FlipHorizontal2 />
            <span>Симметрия</span>
          </button>
        </Tools>
        <Tools label="Правка">
          <button disabled={!hasSelection} title="Переместить · G" aria-label="Сдвиг" onClick={moveSelection}>
            <Move />
            <span>Сдвиг</span>
          </button>
          <button
            disabled={!hasSelection}
            title="Вращать · R"
            aria-label="Поворот"
            aria-pressed={rotating}
            className={rotating ? 'chosen' : ''}
            onClick={rotateSelection}
          >
            <Rotate3d />
            <span>Поворот</span>
          </button>
          <button
            disabled={!hasSelection}
            title="Дублировать · Shift D"
            aria-label="Дублировать"
            onClick={duplicateSelection}
          >
            <Copy />
          </button>
          <button disabled={!hasSelection} title="Удалить · Delete" aria-label="Удалить" onClick={removeSelection}>
            <Trash2 />
          </button>
        </Tools>
      </div>
      <Tools label="Вид">
        <button
          className={settings.grid ? 'chosen' : ''}
          title={settings.grid ? 'Скрыть сетку' : 'Показать сетку'}
          aria-label="Сетка"
          aria-pressed={settings.grid}
          onClick={() => axisSettings({ grid: !settings.grid })}
        >
          <Grid2X2 />
          <span>Сетка</span>
        </button>
        <button
          className={settings.snap ? 'chosen' : ''}
          title="Привязка · S"
          aria-label="Привязка"
          aria-pressed={settings.snap}
          onClick={() => axisSettings({ snap: !settings.snap })}
        >
          <Magnet />
          <span>Привязка</span>
        </button>
        {!hidden && (
          <EditorToolbarSettings
            settings={settings}
            setLines={(lines) => axisSettings({ lines })}
            setStep={(step) => axisSettings({ step })}
            setHeight={(height) => axisSettings({ height })}
            projection3d={projection3d}
            setProjection3d={setProjection3d}
            iconsOnly={iconsOnly}
            setIconsOnly={setIconsOnly}
            viewPresets={viewPresets}
            hasAutoJoint={hasAutoJoint}
            jointStatus={jointStatus}
            toggleAutoJoint={toggleAutoJoint}
            openJoints={openJoints}
          />
        )}
      </Tools>
      <button
        className={'icon ' + (right ? 'enabled' : '')}
        title="Свойства"
        aria-pressed={right}
        onClick={toggleRight}
      >
        <PanelRight />
      </button>
    </div>
  )
}
