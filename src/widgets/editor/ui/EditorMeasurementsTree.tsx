import { Ruler, Trash2, X } from 'lucide-react'
import type { MeasurementReading } from '@/features/inspect-project'
import { MeasurementValues } from './MeasurementsPanel'

type Props = {
  active: boolean
  readings: readonly MeasurementReading[]
  selectedMeasurementId?: string
  activate: () => void
  start: (mode: 'item' | 'points') => void
  select: (id: string) => void
  remove: (id: string) => void
  removeAll: () => void
}

export function EditorMeasurementsTree({
  active,
  readings,
  selectedMeasurementId,
  activate,
  start,
  select,
  remove,
  removeAll,
}: Props) {
  return (
    <div className="tree-tabpanel" role="tabpanel" aria-labelledby="left-tab-measurements">
      <header>
        <h2>
          Замеры <small>{readings.length}</small>
        </h2>
        {!active ? (
          <button type="button" className="btn tree-measure-toggle" onClick={() => activate()}>
            <Ruler size={14} /> Включить
          </button>
        ) : (
          readings.length > 0 && (
            <button
              type="button"
              className="icon"
              title="Удалить все замеры"
              aria-label="Удалить все замеры"
              onClick={removeAll}
            >
              <Trash2 />
            </button>
          )
        )}
      </header>
      <div className="tree-list tree-measures">
        {!active && readings.length > 0 && (
          <p className="tree-measure-note">
            В обычном режиме замеры скрыты. Нажмите «Включить» или выберите замер, чтобы показать их на
            3D-сцене.
          </p>
        )}
        {readings.length === 0 ? (
          <div className="empty-tree">
            <Ruler />
            <p>Нет закреплённых замеров</p>
            <button type="button" className="btn" onClick={() => start('item')}>
              Измерить деталь
            </button>
            <button type="button" className="btn" onClick={() => start('points')}>
              Две точки
            </button>
          </div>
        ) : (
          readings.map((reading) => {
            const isSelected = reading.id === selectedMeasurementId
            const planeBadge = reading.plane ? (reading.plane === 'auto' ? '3D' : reading.plane) : 'Бокс'
            return (
              <div
                key={reading.id}
                className={'measure-saved-item tree-measure-item' + (isSelected ? ' is-selected' : '')}
              >
                <div className="measure-saved-heading">
                  <button type="button" className="tree-measure-select" onClick={() => select(reading.id)}>
                    <span className="measure-plane-badge">{planeBadge}</span>
                    <strong>{reading.name}</strong>
                    {reading.summary && <small className="measure-summary">{reading.summary}</small>}
                  </button>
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
            )
          })
        )}
      </div>
    </div>
  )
}
