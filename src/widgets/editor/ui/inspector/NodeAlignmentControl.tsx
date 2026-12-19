import { useId, useRef, useState } from 'react'
import { Crosshair } from 'lucide-react'
import { axes, normal, planes, type Plane } from '@/shared/lib/viewport'

type Props = {
  plane?: Plane
  straightenPlane?: Plane
  referenceIndex?: number
  start: (plane: Plane) => void
  cancel: () => void
  allowAxis?: boolean
  partKey?: string
  span?: { count: number; totalNodes: number; apply: (first: number, second: number) => void }
  nodeSpan?: { range: readonly [number, number]; apply: () => void }
}

export function NodeAlignmentControl({ allowAxis = true, span, partKey, nodeSpan, straightenPlane, ...axisProps }: Props) {
  return (
    <>
      {allowAxis && <AxisAlignment {...axisProps} />}
      {nodeSpan && <div>
        <button type="button" className="btn wide mt-2" onClick={nodeSpan.apply}>
          Выпрямить между узлами {nodeSpan.range[0] + 1} и {nodeSpan.range[1] + 1} · {straightenPlane ?? '3D'}
        </button>
        {straightenPlane && <p>Только в виде {straightenPlane}. Координата {axes[normal(straightenPlane)]} сохранится.</p>}
      </div>}
      {span && <SpanAlignment key={partKey} {...span} plane={straightenPlane} />}
    </>
  )
}

function SpanAlignment({ count, totalNodes, apply, plane }: NonNullable<Props['span']> & { plane?: Plane }) {
  const [first, setFirst] = useState('')
  const [second, setSecond] = useState('')
  const valid = first !== '' && second !== '' && Number(first) < count && Number(second) < count &&
    Math.abs(Number(first) - Number(second)) >= 3
  const select = (label: string, value: string, set: (value: string) => void) => (
    <label className="min-w-0">
      {label}
      <select className="field" aria-label={label} value={value} onChange={(event) => set(event.target.value)}>
        <option value="">Выбрать</option>
        {Array.from({ length: count }, (_, i) => (
          <option value={i} key={i}>{i + 1}–{((i + 1) % totalNodes) + 1}</option>
        ))}
      </select>
    </label>
  )
  return (
    <details className="mt-2">
      <summary className="cursor-pointer">Выпрямить между участками</summary>
      <p>Выбери пары узлов начала и конца. Сами крайние участки не сдвинутся.</p>
      <div className="grid grid-cols-2 gap-2">
        {select('Первый участок', first, setFirst)}
        {select('Второй участок', second, setSecond)}
      </div>
      {!valid && first !== '' && second !== '' && <p>Между участками нужен хотя бы один промежуточный узел.</p>}
      <button type="button" className="btn wide mt-2" disabled={!valid} onClick={() => apply(Number(first), Number(second))}>
        На прямую между участками · {plane ?? '3D'}
      </button>
    </details>
  )
}

function AxisAlignment({ plane, start, cancel, referenceIndex }: Props) {
  const [choosing, setChoosing] = useState(false)
  const choicesId = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  if (referenceIndex !== undefined) {
    return (
      <div className="mb-2 mt-2">
        <p>Выровнять выбранные узлы · опорный узел {referenceIndex + 1}</p>
        <div className="switch wide" role="group" aria-label="Выровнять выбранные узлы по оси">
          {(['X', 'Y', 'Z'] as const).map((axis) => (
            <button type="button" key={axis} onClick={() => start(planes.find((p) => axes[normal(p)] === axis)!)}>
              {axis}
            </button>
          ))}
        </div>
      </div>
    )
  }
  if (plane) {
    return (
      <div className="mt-2 flex items-center justify-between gap-2">
        <span>
          Выберите узел · {plane} ({axes[normal(plane)]})
        </span>
        <button type="button" className="btn" onClick={cancel}>
          Отмена
        </button>
      </div>
    )
  }
  return (
    <div
      className="mt-2"
      onKeyDown={(event) => {
        if (!choosing || event.key !== 'Escape') return
        event.stopPropagation()
        setChoosing(false)
        trigger.current?.focus()
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="btn wide"
        aria-expanded={choosing}
        aria-controls={choicesId}
        onClick={() => setChoosing((open) => !open)}
      >
        <Crosshair aria-hidden="true" />
        Выровнять по плоскости
      </button>
      <div id={choicesId} hidden={!choosing}>
        <p>Будет скопирована только указанная координата опорного узла.</p>
        <div className="switch wide" role="group" aria-label="Плоскость выравнивания">
          {planes.map((option) => (
            <button
              type="button"
              key={option}
              onClick={() => {
                setChoosing(false)
                start(option)
              }}
            >
              {option} · {axes[normal(option)]}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
