import { RotateCcw } from 'lucide-react'
import type { SectionAxis, SectionConfig } from '@/features/inspect-project'
import { Num } from './EditorFields'

type Props = {
  section: SectionConfig
  bounds: { min: number; max: number }
  onEnabledChange: (enabled: boolean) => void
  onAxisChange: (axis: SectionAxis) => void
  onOffsetChange: (offset: number) => void
  onOptionsChange: (
    options: Partial<Pick<SectionConfig, 'angleA' | 'angleB' | 'flip' | 'showContours' | 'showPlane'>>,
  ) => void
  reset: () => void
  close?: () => void
}

type AngleInputProps = { label: string; value: number; change: (angle: number) => void }

function AngleInput({ label, value, change }: AngleInputProps) {
  return (
    <div className="param-field">
      <Num label={label} unit="°" value={value} set={(angle) => change(Math.max(-85, Math.min(85, angle)))} />
      <input
        type="range"
        className="param-range"
        aria-label={label + ' ползунок'}
        min={-85}
        max={85}
        step={1}
        value={value}
        onChange={(e) => change(Number(e.target.value))}
      />
    </div>
  )
}

export function EditorSectionPanel({
  section,
  bounds,
  onEnabledChange,
  onAxisChange,
  onOffsetChange,
  onOptionsChange,
  reset,
  close,
}: Props) {
  return (
    <div className="inspect-body">
      <label className="inspect-check">
        <input
          type="checkbox"
          checked={section.enabled}
          onChange={(e) => onEnabledChange(e.target.checked)}
        />
        <span>Разрез активен</span>
      </label>
      <span className="sub-label">Плоскость среза</span>
      <div className="plate-quick-seg" role="group" aria-label="Ось сечения">
        {(
          [
            ['X', 'X (YZ)'],
            ['Y', 'Y (XZ)'],
            ['Z', 'Z (XY)'],
          ] as const
        ).map(([axis, label]) => (
          <button
            key={axis}
            type="button"
            className={section.axis === axis ? 'on' : ''}
            onClick={() => onAxisChange(axis)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="param-field mt-2">
        <Num label="Расстояние" unit="мм" value={section.offset} set={onOffsetChange} />
        <input
          type="range"
          className="param-range"
          aria-label="Расстояние ползунок"
          min={bounds.min}
          max={bounds.max}
          step={5}
          value={Math.max(bounds.min, Math.min(bounds.max, section.offset))}
          onChange={(e) => onOffsetChange(Number(e.target.value))}
        />
      </div>
      <AngleInput label="Угол 1" value={section.angleA} change={(angleA) => onOptionsChange({ angleA })} />
      <AngleInput label="Угол 2" value={section.angleB} change={(angleB) => onOptionsChange({ angleB })} />
      <div className="inspect-two-btn mt-2" role="group" aria-label="Сторона среза">
        <button
          type="button"
          className={!section.flip ? 'on' : ''}
          onClick={() => onOptionsChange({ flip: false })}
        >
          Эта сторона
        </button>
        <button
          type="button"
          className={section.flip ? 'on' : ''}
          onClick={() => onOptionsChange({ flip: true })}
        >
          Обратная
        </button>
      </div>
      <label className="inspect-check mt-2">
        <input
          type="checkbox"
          checked={section.showContours}
          onChange={(e) => onOptionsChange({ showContours: e.target.checked })}
        />
        <span>Контур среза</span>
      </label>
      <label className="inspect-check">
        <input
          type="checkbox"
          checked={section.showPlane}
          onChange={(e) => onOptionsChange({ showPlane: e.target.checked })}
        />
        <span>Показать плоскость</span>
      </label>
      <div className="inspect-actions mt-2">
        <button type="button" className="btn" onClick={reset}>
          <RotateCcw size={13} />
          Сбросить
        </button>
        {close && <button type="button" className="btn primary" onClick={close}>
          Готово
        </button>}
      </div>
    </div>
  )
}
