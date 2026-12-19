import type { Rotation } from '../../lib/view'
import { Circle, Square } from 'lucide-react'
import { profileAngle, rolledUp, type Part, type Profile } from '@/entities/project'
import { type PartHoverParam } from '@/entities/project/ui'
import { Num } from '../EditorFields'

type Props = {
  current: Profile
  mixed: boolean
  single: Part | undefined
  rotation: Pick<Rotation, 'roll'> | undefined
  applyProfile: (changes: Partial<Profile>) => void
  patch: (changes: Partial<Part>) => void
  setHoveredPartParam: React.Dispatch<React.SetStateAction<PartHoverParam | null>>
}

export function ProfileInspector({
  current,
  mixed,
  single,
  rotation,
  applyProfile,
  patch,
  setHoveredPartParam,
}: Props) {
  return (
    <section>
      <h3>Профиль</h3>
      <div className="switch wide">
        <button className={!current.round ? 'on' : ''} onClick={() => applyProfile({ round: false })}>
          <Square />
          Квадрат
        </button>
        <button className={current.round ? 'on' : ''} onClick={() => applyProfile({ round: true })}>
          <Circle />
          Круг
        </button>
      </div>
      {mixed && <p>Показано сечение первой детали. Изменения применятся ко всем выбранным.</p>}
      <div className="mt-3 grid gap-[7px]">
        <div
          onMouseEnter={() => setHoveredPartParam('w')}
          onMouseLeave={() => setHoveredPartParam((prev) => (prev === 'w' ? null : prev))}
        >
          <Num
            label={current.round ? 'Диаметр' : 'Длина стороны'}
            unit="мм"
            value={current.w}
            set={(w) => applyProfile({ w })}
          />
        </div>
        {!current.round && (
          <div
            onMouseEnter={() => setHoveredPartParam('h')}
            onMouseLeave={() => setHoveredPartParam((prev) => (prev === 'h' ? null : prev))}
          >
            <Num label="Высота" unit="мм" value={current.h} set={(h) => applyProfile({ h })} />
          </div>
        )}
        <div
          onMouseEnter={() => setHoveredPartParam('t')}
          onMouseLeave={() => setHoveredPartParam((prev) => (prev === 't' ? null : prev))}
        >
          <Num label="Стенка" unit="мм" value={current.t} set={(t) => applyProfile({ t })} />
        </div>
        {single && !single.round && (
          <div
            onMouseEnter={() => setHoveredPartParam('roll')}
            onMouseLeave={() => setHoveredPartParam((prev) => (prev === 'roll' ? null : prev))}
          >
            <Num
              label="Поворот профиля"
              unit="°"
              value={rotation?.roll ?? profileAngle(single)}
              readonly={!!rotation}
              set={(degrees) => patch({ up: rolledUp({ ...single, up: undefined }, degrees) })}
            />
          </div>
        )}
      </div>
    </section>
  )
}
