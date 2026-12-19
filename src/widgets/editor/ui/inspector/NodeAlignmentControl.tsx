import { useId, useRef, useState } from 'react'
import { Crosshair } from 'lucide-react'
import { axes, normal, planes, type Plane } from '@/shared/lib/viewport'

type Props = {
  plane?: Plane
  referenceIndex?: number
  start: (plane: Plane) => void
  cancel: () => void
}

export function NodeAlignmentControl({ plane, start, cancel, referenceIndex }: Props) {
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
