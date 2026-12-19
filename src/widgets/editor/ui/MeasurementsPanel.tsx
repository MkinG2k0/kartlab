import { ArrowLeftRight, List, Pin, RotateCcw, X } from 'lucide-react'
import { fmt, type MeasurementPlane } from '@/entities/project'
import type { MeasurementMode, MeasurementReading } from '@/features/inspect-project'
import './measurements-panel.css'

const PLANES: { id: MeasurementPlane; label: string }[] = [
  { id: 'auto', label: 'Авто' },
  { id: 'XY', label: 'XY' },
  { id: 'XZ', label: 'XZ' },
  { id: 'YZ', label: 'YZ' },
]

const PLANE_COORD_NAME: Record<MeasurementPlane, string> = {
  auto: 'Вынос (мм)',
  XY: 'Плоскость Z (мм)',
  XZ: 'Плоскость Y (мм)',
  YZ: 'Плоскость X (мм)',
}

type Props = {
  mode: MeasurementMode
  changeMode: (mode: MeasurementMode) => void
  plane: MeasurementPlane
  changePlane: (plane: MeasurementPlane) => void
  offset?: number
  changeOffset: (offset: number | undefined) => void
  current?: MeasurementReading
  selected?: MeasurementReading
  saved: MeasurementReading[]
  showSaved: boolean
  canPin: boolean
  pin: () => void
  remove: (id: string) => void
  close: () => void
  onOpenLeftList?: () => void
}

export function MeasurementValues({ reading }: { reading: MeasurementReading }) {
  return (
    <dl className="measure-values mb-3 text-[13px] tabular-nums">
      {reading.dimensions.map(({ label, value }) => (
        <div key={label} className="flex items-baseline justify-between gap-2 py-1">
          <dt className="text-(--muted)">{label}</dt>
          <dd className="text-right">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function MeasurementsPanel({
  mode,
  changeMode,
  plane,
  changePlane,
  offset,
  changeOffset,
  current,
  selected,
  saved,
  showSaved,
  canPin,
  pin,
  remove,
  close,
  onOpenLeftList,
}: Props) {
  const editingSaved = !current && selected?.plane !== undefined ? selected : undefined
  const activeReading = editingSaved ?? current
  const activePlane = editingSaved?.plane ?? plane
  const showPlaneControls = mode === 'points' || Boolean(editingSaved)

  return (
    <>
      <header>
        <h2>Замеры</h2>
        <button type="button" className="icon" aria-label="Закрыть замеры" onClick={close}>
          <X size={17} />
        </button>
      </header>
      <section className="measure-panel">
        <div className="switch" aria-label="Способ замера">
          <button
            type="button"
            className={mode === 'navigate' ? 'on' : ''}
            aria-pressed={mode === 'navigate'}
            onClick={() => changeMode('navigate')}
          >
            Навигация
          </button>
          <button
            type="button"
            className={mode === 'item' ? 'on' : ''}
            aria-pressed={mode === 'item'}
            onClick={() => changeMode('item')}
          >
            Деталь
          </button>
          <button
            type="button"
            className={mode === 'points' ? 'on' : ''}
            aria-pressed={mode === 'points'}
            onClick={() => changeMode('points')}
          >
            Две точки
          </button>
        </div>

        {showPlaneControls && (
          <div className="measure-plane-box mt-3 flex flex-col gap-2">
            <span className="sub-label">Плоскость размера</span>
            <div
              className="plate-quick-seg measure-plane-seg [&>button]:flex-1"
              role="group"
              aria-label="Плоскость размера"
            >
              {PLANES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={activePlane === item.id ? 'on' : ''}
                  aria-pressed={activePlane === item.id}
                  onClick={() => changePlane(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            {activeReading && (activeReading.planeCoord !== undefined || offset !== undefined) && (
              <div className="measure-offset-row flex flex-col gap-1.5 rounded-[7px] border border-(--line) bg-[#14161b] px-2.5 py-2">
                <span className="measure-offset-label text-[12px] text-(--muted)">
                  {PLANE_COORD_NAME[activePlane]}:{' '}
                  <b className="text-[#e3e5e9] tabular-nums">{fmt(offset ?? activeReading.planeCoord ?? 0, 1)}</b>
                </span>
                <div className="measure-offset-actions flex items-center gap-1.5">
                  <button
                    type="button"
                    className="btn"
                    title="Вынести на противоположную сторону"
                    onClick={() => changeOffset(activeReading.oppositeCoord)}
                  >
                    <ArrowLeftRight size={13} /> Сторона
                  </button>
                  <button
                    type="button"
                    className="btn"
                    title="Сдвинуть ближе"
                    onClick={() => changeOffset(Math.round(((offset ?? activeReading.planeCoord ?? 0) - 20) * 10) / 10)}
                  >
                    −20
                  </button>
                  <button
                    type="button"
                    className="btn"
                    title="Сдвинуть дальше"
                    onClick={() => changeOffset(Math.round(((offset ?? activeReading.planeCoord ?? 0) + 20) * 10) / 10)}
                  >
                    +20
                  </button>
                  {offset !== undefined && (
                    <button
                      type="button"
                      className="icon"
                      title="Авто-вынос"
                      aria-label="Сбросить вынос"
                      onClick={() => changeOffset(undefined)}
                    >
                      <RotateCcw size={13} />
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {current ? (
          <div className="measure-current mt-4">
            <h3>{current.name}</h3>
            <MeasurementValues reading={current} />
            {current.overlay ? (
              <button type="button" className="btn wide" onClick={pin} disabled={!canPin}>
                <Pin size={15} />
                {canPin ? 'Закрепить замер' : 'Замер закреплён'}
              </button>
            ) : (
              <p>Деталь скрыта на сцене</p>
            )}
          </div>
        ) : editingSaved ? (
          <div className="measure-current mt-4">
            <h3>{editingSaved.name}</h3>
            <MeasurementValues reading={editingSaved} />
          </div>
        ) : (
          <p>
            {mode === 'navigate'
              ? 'Свободная навигация: ЛКМ или ПКМ — вращение, СКМ — панорама, колесо — зум. Выбранные и закреплённые замеры остаются видны.'
              : mode === 'item'
                ? 'Нажмите на деталь в сцене или во вкладке «Детали».'
                : 'Укажите две точки в сцене — работает привязка к углам, граням и поверхностям.'}
          </p>
        )}
      </section>
      <section className="measure-saved">
        {showSaved ? (
          <>
            <h3>Закреплённые {saved.length > 0 && <small>{saved.length}</small>}</h3>
            {saved.length === 0 && <p>Закреплённые замеры появятся здесь.</p>}
            {saved.map((reading) => (
              <div className="measure-saved-item" key={reading.id}>
                <div className="measure-saved-heading">
                  <strong>{reading.name}</strong>
                  <button
                    type="button"
                    className="icon"
                    aria-label={`Снять замер «${reading.name}»`}
                    onClick={() => remove(reading.id)}
                  >
                    <X size={15} />
                  </button>
                </div>
                <MeasurementValues reading={reading} />
                {!reading.overlay && <small>Деталь скрыта на сцене</small>}
              </div>
            ))}
          </>
        ) : (
          <div className="measure-left-hint">
            <p>
              Список замеров ({saved.length}) — во вкладке <strong>Замеры</strong> слева.
            </p>
            {onOpenLeftList && (
              <button type="button" className="btn wide" onClick={onOpenLeftList}>
                <List size={15} /> Открыть список замеров
              </button>
            )}
          </div>
        )}
      </section>
    </>
  )
}
