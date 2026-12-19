import { Move, RotateCw } from 'lucide-react'
import { type Part } from '@/entities/project'
import { type MoveTarget } from '../../lib/view'
import { MultiNodePoints, Points } from '../EditorFields'

type Props = {
  single: Part
  active: number
  activeNodeList: number[]
  activeNodeSet: ReadonlySet<number>
  selectNode: (index: number, focus?: boolean, mode?: boolean | 'toggle') => void
  patch: (changes: Partial<Part>) => void
  begin: (rotate: boolean) => void
  moveTarget: MoveTarget
}

export function CurvePointsInspector({
  single,
  active,
  activeNodeList,
  activeNodeSet,
  selectNode,
  patch,
  begin,
  moveTarget,
}: Props) {
  return (
    <>
      <h3>{single.pts.length === 2 ? 'Линия' : 'Кривая Безье'}</h3>
      {moveTarget === 'node' && activeNodeList.length > 1 && (
        <div className="multi-node-box">
          <div className="flex items-center justify-between gap-2">
            <b>Выбрано точек: {activeNodeList.length}</b>
            <button type="button" className="node-reset" onClick={() => selectNode(active, true, false)}>
              Сбросить
            </button>
          </div>
          <MultiNodePoints
            pts={single.pts}
            indices={activeNodeList}
            onChange={(nextPts) => patch({ pts: nextPts })}
          />
          <div className="node-actions">
            <button className="btn" onClick={() => begin(false)}>
              <Move />
              Переместить
            </button>
            <button className="btn" onClick={() => begin(true)}>
              <RotateCw />
              Повернуть
            </button>
          </div>
        </div>
      )}
      {single.pts.map((a, i) => (
        <div
          className={'point-row' + (moveTarget === 'node' && activeNodeSet.has(i) ? ' picked' : '')}
          key={single.id + i}
        >
          <p
            title="Клик — выбрать точку, Shift+клик — добавить или убрать"
            onClick={(e) => selectNode(i, true, e.shiftKey || e.ctrlKey ? 'toggle' : false)}
          >
            {!i ? 'Начало' : i === single.pts.length - 1 ? 'Конец' : 'Точка изгиба ' + i}
          </p>
          <Points a={a} set={(v) => patch({ pts: single.pts.map((pt, j) => (j === i ? v : pt)) })} />
        </div>
      ))}
    </>
  )
}
