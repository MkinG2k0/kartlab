import type { Coord, Symmetry } from '@/entities/project'
import { axes } from '@/shared/lib/viewport'
import { Points } from './EditorFields'

type ScenePick = { kind: 'plate'; partCount: number } | { kind: 'link' | 'fixed-link'; objectName: string }

export function EditorScenePickNotice({ mode, done }: { mode: ScenePick; done: () => void }) {
  if (mode.kind === 'plate') {
    return (
      <div className="symmetry-bar" role="group" aria-label="Выбор границ пластины">
        <span className="bar-label">Границы пластины ({mode.partCount})</span>
        <button className="on" onClick={done}>
          Готово
        </button>
      </div>
    )
  }
  return (
    <div className="symmetry-bar" role="group" aria-label="Привязка объекта к узлу">
      <span className="bar-label">
        {mode.kind === 'fixed-link'
          ? `Кликните целевой объект (например, маятник или рычаг), чтобы закрепить «${mode.objectName}» без сдвига`
          : `Выберите деталь или объект для «${mode.objectName}»`}
      </span>
      <button className="on" onClick={done}>
        Отмена
      </button>
    </div>
  )
}

type Props = {
  symmetry: Symmetry
  setAxis: (axis: Symmetry['axis']) => void
  setOrigin: (origin: Coord) => void
  pickingOrigin: boolean
  toggleOriginPicking: () => void
  mirror?: () => void
}

export function EditorSymmetryControls({
  symmetry,
  setAxis,
  setOrigin,
  pickingOrigin,
  toggleOriginPicking,
  mirror,
}: Props) {
  return (
    <div className="symmetry-bar" role="group" aria-label="Настройки симметрии">
      <span className="bar-label">Ось</span>
      <div className="seg">
        {axes.map((ax, i) => (
          <button
            key={ax}
            className={symmetry.axis === i ? 'on' : ''}
            onClick={() => setAxis(i as Symmetry['axis'])}
          >
            {ax}
          </button>
        ))}
      </div>
      <Points a={symmetry.origin} set={(origin) => setOrigin(origin)} />
      <button className={pickingOrigin ? 'on' : ''} onClick={toggleOriginPicking}>
        Указать точку
      </button>
      <button onClick={() => setOrigin([0, 0, 0])}>Центр</button>
      {mirror && <button onClick={mirror}>Отразить</button>}
    </div>
  )
}
