import { Pin, X } from 'lucide-react'
import type { MeasurementMode, MeasurementReading } from './measurements'

type Props = {
  mode: MeasurementMode
  changeMode: (mode: MeasurementMode) => void
  current?: MeasurementReading
  saved: MeasurementReading[]
  canPin: boolean
  pin: () => void
  remove: (id: string) => void
  close: () => void
}

function Values({ reading }: { reading: MeasurementReading }) {
  return (
    <dl className="measure-values">
      {reading.dimensions.map(({ label, value }) => (
        <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
      ))}
    </dl>
  )
}

export function MeasurementsPanel({ mode, changeMode, current, saved, canPin, pin, remove, close }: Props) {
  return (
    <>
      <header>
        <h2>Замеры</h2>
        <button type="button" className="icon" aria-label="Закрыть замеры" onClick={close}><X size={17} /></button>
      </header>
      <section className="measure-panel">
        <div className="switch" aria-label="Способ замера">
          <button type="button" className={mode === 'item' ? 'on' : ''} aria-pressed={mode === 'item'} onClick={() => changeMode('item')}>Деталь</button>
          <button type="button" className={mode === 'points' ? 'on' : ''} aria-pressed={mode === 'points'} onClick={() => changeMode('points')}>Две точки</button>
        </div>
        {current ? (
          <div className="measure-current">
            <h3>{current.name}</h3>
            <Values reading={current} />
            {current.overlay ? (
              <button type="button" className="btn wide" onClick={pin} disabled={!canPin}>
                <Pin size={15} />{canPin ? 'Закрепить замер' : 'Замер закреплён'}
              </button>
            ) : <p>Деталь скрыта на сцене</p>}
          </div>
        ) : (
          <p>{mode === 'item' ? 'Нажмите на деталь в сцене или в списке.' : 'Укажите две точки в сцене.'}</p>
        )}
      </section>
      <section className="measure-saved">
        <h3>Закреплённые {saved.length > 0 && <small>{saved.length}</small>}</h3>
        {saved.length === 0 && <p>Закреплённые замеры появятся здесь.</p>}
        {saved.map((reading) => (
          <div className="measure-saved-item" key={reading.id}>
            <div className="measure-saved-heading">
              <strong>{reading.name}</strong>
              <button type="button" className="icon" aria-label={`Снять замер «${reading.name}»`} onClick={() => remove(reading.id)}><X size={15} /></button>
            </div>
            <Values reading={reading} />
            {!reading.overlay && <small>Деталь скрыта на сцене</small>}
          </div>
        ))}
      </section>
    </>
  )
}
