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
  Scissors,
  Shapes,
  Slash,
  Spline,
  Trash2,
  Waypoints,
} from 'lucide-react'
import type { Settings, Tool } from '../lib/view'
import { Num } from './EditorFields'

const drawingTools = [
  { key: 'select', label: 'Выбор', shortcut: 'V', Icon: MousePointer2 },
  { key: 'line', label: 'Линия', shortcut: 'L', Icon: Slash },
  { key: 'pen', label: 'Перо', shortcut: 'P', Icon: PenTool },
  { key: 'curve', label: 'Безье', shortcut: 'B', Icon: Spline },
  { key: 'measure', label: 'Замер', shortcut: 'M', Icon: Ruler },
] as const

type GridSettings = Pick<Settings, 'grid' | 'lines' | 'snap' | 'step'>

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
  symmetric: boolean
  toggleSymmetry: () => void
  hasAutoJoint: boolean
  hasJoints: boolean
  toggleAutoJoint: () => void
  openJoints: () => void
}

function Tools({ children }: { children: ReactNode }) {
  return <div className="tools flex items-center">{children}</div>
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
  symmetric,
  toggleSymmetry,
  hasAutoJoint,
  hasJoints,
  toggleAutoJoint,
  openJoints,
}: Props) {
  return (
    <div className={'toolbar items-center' + (hidden ? '' : ' flex')} hidden={hidden}>
      <button className={'icon ' + (left ? 'enabled' : '')} title="Дерево деталей" onClick={toggleLeft}>
        <PanelLeft />
      </button>
      <div className="scrollbar flex items-center">
        <Tools>
          {drawingTools.map(({ key, label, shortcut, Icon }) => (
            <button
              key={key}
              className={tool === key ? 'chosen' : ''}
              title={label + ' · ' + shortcut}
              onClick={() => switchTool(key)}
            >
              <Icon />
              <span>{label}</span>
            </button>
          ))}
          <button
            className={addingObject ? 'chosen' : ''}
            title="Добавить примитив, объект или магистраль · O"
            onClick={addObject}
          >
            <Shapes />
            <span>Добавить</span>
          </button>
        </Tools>
        <Tools>
          <button disabled={!hasSelection} title="Переместить · G" onClick={moveSelection}>
            <Move />
            <span>Сдвиг</span>
          </button>
          <button
            disabled={!hasSelection}
            title="Вращать · R"
            className={rotating ? 'chosen' : ''}
            onClick={rotateSelection}
          >
            <Rotate3d />
            <span>Поворот</span>
          </button>
          <button disabled={!hasSelection} title="Дублировать · Shift D" onClick={duplicateSelection}>
            <Copy />
          </button>
          <button disabled={!hasSelection} title="Удалить · Delete" onClick={removeSelection}>
            <Trash2 />
          </button>
        </Tools>
        <Tools>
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
            className={settings.lines ? 'chosen' : ''}
            title="Все линии · J"
            aria-label="Все линии"
            aria-pressed={settings.lines}
            onClick={() => axisSettings({ lines: !settings.lines })}
          >
            <Waypoints />
            <span>Все линии</span>
          </button>
          <button
            className={settings.snap ? 'chosen' : ''}
            title="Привязка · S"
            onClick={() => axisSettings({ snap: !settings.snap })}
          >
            <Magnet />
            <span>Привязка</span>
          </button>
          <Num label="Шаг" unit="мм" value={settings.step} set={(step) => axisSettings({ step })} />
          <button
            className={symmetric ? 'chosen' : ''}
            title="Симметричное построение"
            aria-pressed={symmetric}
            onClick={toggleSymmetry}
          >
            <FlipHorizontal2 />
            <span>Симметрия</span>
          </button>
          <button
            className={hasAutoJoint ? 'chosen' : ''}
            title="Автоматическая подрезка врезок труб"
            aria-pressed={hasAutoJoint}
            onClick={toggleAutoJoint}
          >
            <Scissors />
            <span>Авто-врез</span>
          </button>
          <button
            title="Обработка стыков"
            aria-label="Стыки"
            className={hasJoints ? 'enabled' : ''}
            onClick={openJoints}
          >
            <Scissors />
            <span>Стыки</span>
          </button>
        </Tools>
      </div>
      <button className={'icon ml-auto ' + (right ? 'enabled' : '')} title="Свойства" onClick={toggleRight}>
        <PanelRight />
      </button>
    </div>
  )
}
