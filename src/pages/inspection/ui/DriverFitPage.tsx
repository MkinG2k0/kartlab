import { useId, useMemo, useState, type FormEvent } from 'react'
import type { Project } from '@/entities/project'
import { useProjectWorkspace } from '@/entities/project/workspace'
import { dimensions, findPedals, fitDriver, initialSettings, readFitSettings, type DriverPose, type FitSettings, type Foot } from '@/features/driver-fit'
import { DriverFitViewport } from './DriverFitViewport'

const inputClass = 'block w-full min-w-0 rounded-md border border-neutral-700 bg-neutral-950 p-2 text-sm text-neutral-50 focus-visible:outline-2 focus-visible:outline-yellow-300'
const format = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 })
const mm = (value: number) => format.format(value) + ' мм'
const parsed = (value: string) => value.trim() ? Number(value.replace(',', '.')) : NaN
const resolved = <T,>(choices: T[], id: string, key: (entry: T) => string) =>
  id ? choices.find(entry => key(entry) === id) : choices.length === 1 ? choices[0] : undefined
const toValues = (settings: FitSettings) => Object.fromEntries(dimensions.map(([key]) => [key, String(settings.measures[key])]))

function PartChoice({ title, choices, value, missing, onChange }: {
  title: string; choices: { id: string; name: string }[]; value: string; missing: boolean; onChange: (id: string) => void
}) {
  const id = useId()
  return <div>
    <label htmlFor={id} className="block text-xs text-neutral-300">{title}</label>
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={inputClass}>
      <option value="">{choices.length ? 'Выбрать деталь' : 'Нет в видимой части модели'}</option>
      {missing && <option value={value} disabled>Деталь больше не видна или удалена</option>}
      {choices.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
    </select>
  </div>
}

function Observation({ label, pose }: { label: string; pose?: DriverPose }) {
  const distance = pose?.clearance
  return <div className="rounded-lg border border-neutral-800 bg-neutral-950/60 p-3">
    <h3 className="text-sm font-semibold">{label}</h3>
    <p className="mt-1 text-sm text-neutral-200">{!pose ? 'Не проверено' : pose.knee
      ? 'Нога достигает педали в этой позе' : 'Не найдена поза ноги с этими размерами'}</p>
    <p className={distance !== undefined && distance <= 0 ? 'text-sm text-rose-300' : 'text-sm text-neutral-400'}>
      {distance === undefined ? 'Колено — обод: не проверено' : distance <= 0
        ? 'Колено — обод: пересечение контура (' + mm(-distance) + ')'
        : 'Колено — обод: ≈ ' + mm(distance)}
    </p>
  </div>
}

export default function DriverFitPage({ project }: { project: Project }) {
  const storage = useProjectWorkspace()
  const [settings, setSettings] = useState(() => readFitSettings(storage.read('driverFit', project.id)))
  const [values, setValues] = useState(() => toValues(settings))
  const [travel, setTravel] = useState(() => settings.pedalTravel?.toString() ?? '')
  const [pressed, setPressed] = useState(false)
  const [status, setStatus] = useState('')
  const objects = useMemo(() => (project.objects ?? []).filter(object => !object.hidden), [project.objects])
  const seats = useMemo(() => objects.filter(object => object.type === 'seat'), [objects])
  const wheels = useMemo(() => objects.filter(object => object.type === 'steering'), [objects])
  const pedals = useMemo(() => findPedals(objects), [objects])
  const seat = resolved(seats, settings.seat, object => object.id)
  const wheel = resolved(wheels, settings.steering, object => object.id)
  const pedal = resolved(pedals, settings.pedal, option => option.key)
  const measures = useMemo(() => {
    const next = { ...settings.measures }
    for (const [key, , , min, max] of dimensions) {
      const n = parsed(values[key])
      if (!(n >= min && n <= max)) return undefined
      next[key] = n
    }
    return next
  }, [settings.measures, values])
  const pedalTravel = parsed(travel)
  const hasTravel = pedalTravel >= 0.1 && pedalTravel <= 70
  const rest = useMemo(() => seat && pedal && measures && fitDriver(seat, pedal, wheel, measures, settings.foot, 0),
    [seat, pedal, wheel, measures, settings.foot])
  const end = useMemo(() => hasTravel && seat && pedal && measures
    ? fitDriver(seat, pedal, wheel, measures, settings.foot, pedalTravel) : undefined,
    [hasTravel, seat, pedal, wheel, measures, settings.foot, pedalTravel])

  function change(patch: Partial<FitSettings>) {
    setSettings(previous => ({ ...previous, ...patch }))
    setStatus('')
  }
  function save(e: FormEvent) {
    e.preventDefault()
    if (!measures || (travel.trim() && !hasTravel)) return
    const saved = storage.write('driverFit', project.id, JSON.stringify({
      ...settings, seat: seat?.id ?? settings.seat, steering: wheel?.id ?? settings.steering,
      pedal: pedal?.key ?? settings.pedal, measures, pedalTravel: hasTravel ? pedalTravel : null,
    } satisfies FitSettings))
    setStatus(saved ? 'Настройки примерки записаны в проект.' : 'Не удалось сохранить настройки.')
  }
  function reset() {
    setSettings(initialSettings)
    setValues(toValues(initialSettings))
    setTravel('')
    setPressed(false)
    setStatus('')
  }

  return <main className="mx-auto max-w-[1500px] px-4 py-5 sm:px-7">
    <h2 className="text-xl font-semibold sm:text-2xl">Примерка водителя</h2>
    <p className="mb-4 mt-2 max-w-3xl text-sm text-neutral-300">
      Выберите сиденье, руль и одну педаль. Введите свои размеры для выбранной ноги.
      Примерка не двигает детали и не проверяет безопасность посадки.
    </p>
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-3">
        <DriverFitViewport project={project} seat={seat} pose={pressed && end ? end : rest} radius={measures?.kneeRadius ?? 55} />
        {(!seat || !pedal || !wheel) && <p className="text-sm text-neutral-400">
          Если нужной детали нет в списке, добавьте или покажите её в редакторе. Без руля можно проверить только досягаемость педали.
        </p>}
        <div className="flex flex-wrap gap-2" role="group" aria-label="Положение педали">
          <button type="button" className={pressed && end ? 'btn' : 'btn primary'} aria-pressed={!pressed || !end}
            onClick={() => setPressed(false)}>В покое</button>
          <button type="button" disabled={!end} className={pressed && end ? 'btn primary' : 'btn'} aria-pressed={Boolean(pressed && end)}
            onClick={() => setPressed(true)}>До упора</button>
        </div>
        <div className="grid gap-2 sm:grid-cols-2" aria-live="polite">
          <Observation label="В покое" pose={rest} />
          <Observation label="До упора" pose={end} />
        </div>
        <p className="text-xs leading-relaxed text-neutral-400">
          Проверяются две статические позы и контур колена относительно обода, не спицы, рама или весь ход педали.
          Голубой манекен виден сквозь детали. Положение стопы и контур тела упрощены; для окончательной компоновки проверьте посадку на макете.
        </p>
      </div>
      <form className="space-y-4 rounded-xl border border-neutral-800 bg-neutral-900 p-4" onSubmit={save}>
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold">Детали в модели</legend>
          <PartChoice title="Сиденье" choices={seats} value={seat?.id ?? settings.seat} missing={!!settings.seat && !seat} onChange={id => change({ seat: id })} />
          <PartChoice title="Рулевая" choices={wheels} value={wheel?.id ?? settings.steering} missing={!!settings.steering && !wheel} onChange={id => change({ steering: id })} />
          <PartChoice title="Педаль" choices={pedals.map(option => ({ id: option.key, name: option.label }))}
            value={pedal?.key ?? settings.pedal} missing={!!settings.pedal && !pedal} onChange={key => change({ pedal: key })} />
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs text-neutral-300">Нога
              <select className={inputClass} value={settings.foot} onChange={e => change({ foot: e.target.value as Foot })}>
                <option value="left">Левая</option><option value="right">Правая</option>
              </select>
            </label>
            <label className="text-xs text-neutral-300">Ход педали, °
              <input className={inputClass} value={travel} type="number" step="any" min={0.1} max={70} placeholder="Не измерен"
                onChange={e => { setTravel(e.target.value); setStatus('') }} />
            </label>
          </div>
          <p className="text-xs text-neutral-400">Угол от покоя до полного нажатия. Если он неизвестен, оставьте поле пустым.</p>
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Размеры водителя, мм</legend>
          <div className="grid grid-cols-2 gap-2">
            {dimensions.map(([key, label, , min, max]) => <label key={key} className="flex flex-col justify-end text-xs text-neutral-300">
              {label}
              <input className={inputClass} value={values[key]} type="number" step="any" min={min} max={max} required
                onChange={e => { setValues({ ...values, [key]: e.target.value }); setStatus('') }} />
            </label>)}
          </div>
          <p className="mt-2 text-xs text-neutral-400">Начальные значения условные. Чем точнее ваши замеры, тем полезнее примерка.</p>
        </fieldset>
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn primary" disabled={!measures || (!!travel.trim() && !hasTravel)}>Сохранить</button>
          <button type="button" className="btn" onClick={reset}>Сбросить</button>
        </div>
        {status && <p role="status" className="text-xs text-neutral-300">{status}</p>}
      </form>
    </div>
  </main>
}
