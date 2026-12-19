import { Crosshair } from 'lucide-react'
import { type SceneObject, vec, xyz } from '@/entities/project'
import { fitShockToEndpoints, shockEndpoints } from '@/entities/project/catalog'
import { type MoveTarget } from '../../lib/view'
import { Points } from '../EditorFields'

type Props = {
  singleObj: SceneObject
  active: number
  moveTarget: MoveTarget
  selectNode: (index: number, focus?: boolean) => void
  reposition: () => void
  onFit: (object: SceneObject) => void
}

export function ShockInspector({ singleObj, active, moveTarget, selectNode, reposition, onFit }: Props) {
  const [shockBot, shockTop] = shockEndpoints(singleObj)
  const applyShockEndpoints = (
    nextBot: ReturnType<typeof vec>,
    nextTop: ReturnType<typeof vec>,
    fixedEnd: 0 | 1,
  ) => {
    const fitted = fitShockToEndpoints(singleObj, nextBot, nextTop, fixedEnd)
    onFit(fitted)
  }
  return (
    <section>
      <h3>Ушки амортизатора</h3>
      <div className="plate-quick-seg mb-3" role="group" aria-label="Режим перемещения амортизатора">
        <button type="button" className={moveTarget !== 'node' ? 'on' : ''} onClick={() => selectNode(-1)}>
          Весь
        </button>
        <button
          type="button"
          className={moveTarget === 'node' && active !== 1 ? 'on' : ''}
          onClick={() => selectNode(0, true)}
        >
          Нижн. ухо
        </button>
        <button
          type="button"
          className={moveTarget === 'node' && active === 1 ? 'on' : ''}
          onClick={() => selectNode(1, true)}
        >
          Верх. ухо
        </button>
      </div>
      <div role="group" aria-label="Нижн. ухо">
        <span className="sub-label">Нижн. ухо</span>
        <Points a={xyz(shockBot)} set={(coord) => applyShockEndpoints(vec(coord), shockTop, 1)} />
      </div>
      <div role="group" aria-label="Верх. ухо" className="mt-2">
        <span className="sub-label">Верх. ухо</span>
        <Points a={xyz(shockTop)} set={(coord) => applyShockEndpoints(shockBot, vec(coord), 0)} />
      </div>
      <button type="button" className="btn wide mt-2" onClick={reposition}>
        <Crosshair />
        Растянуть по 2 точкам…
      </button>
    </section>
  )
}
