import { Check, Rotate3d, X } from 'lucide-react'
import { axes, normal, planes } from '@/shared/lib/viewport'
import { profileAxis, type Rotation } from '../lib/view'

type Props = {
  rotation: Rotation
  allRound: boolean
  chooseAxis: (axis: number) => void
  inputAngle: (angle: string) => void
  cancel: () => void
  finish: () => void
}

export function EditorRotationPanel({ rotation, allRound, chooseAxis, inputAngle, cancel, finish }: Props) {
  return (
    <div className="rotation-panel" role="group" aria-label="Поворот детали">
      <div className="rotation-row">
        {planes.map((plane) => {
          const i = normal(plane)
          return (
            <button
              key={plane}
              title={'Плоскость ' + plane + ' · Ось ' + axes[i]}
              aria-pressed={rotation.axis === i}
              onClick={() => chooseAxis(i)}
            >
              <kbd style={{ color: ['#ef7372', '#61cf94', '#73aaff'][i] }}>{axes[i]}</kbd>
              {plane}
            </button>
          )
        })}
        <button
          aria-pressed={rotation.axis === profileAxis}
          title="Повернуть сечение каждой трубы · R R"
          onClick={() => chooseAxis(profileAxis)}
        >
          <Rotate3d />
          Вдоль трубы
        </button>
      </div>
      <div className="rotation-row">
        <label className="number">
          <input
            aria-label="Угол поворота"
            inputMode="decimal"
            value={rotation.value}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => inputAngle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') cancel()
              else if (e.key === 'Enter') finish()
              else if (['KeyX', 'KeyY', 'KeyZ', 'KeyR'].includes(e.code) && !e.ctrlKey && !e.metaKey) {
                e.preventDefault()
                chooseAxis(e.code === 'KeyR' ? profileAxis : axes.indexOf(e.code.slice(3)))
              }
            }}
          />
          <em>°</em>
        </label>
        <button aria-label="Отменить поворот" title="Отменить · Esc" onClick={cancel}>
          <X />
        </button>
        <button
          className="btn primary"
          aria-label="Применить поворот"
          title="Применить · Enter"
          onClick={finish}
        >
          <Check />
        </button>
      </div>
      <small>
        {rotation.axis === profileAxis && allRound
          ? 'Круглое сечение выглядит одинаково при любом угле'
          : (rotation.dragOnly ? 'Тяните мышью в сцене' : 'Двигайте мышью') +
            ' или введите угол · Enter — применить · Esc — отменить'}
      </small>
    </div>
  )
}
