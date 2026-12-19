import { Move, RotateCw, Trash2 } from 'lucide-react'
import { type Part } from '@/entities/project'
import { MultiNodePoints } from '../EditorFields'

type Props = {
  single: Part
  active: number
  activeNodeList: number[]
  activeNodeSet: ReadonlySet<number>
  selectNode: (index: number, focus?: boolean, mode?: boolean | 'toggle') => void
  patch: (changes: Partial<Part>) => void
  begin: (rotate: boolean) => void
  setSelectedKnotsSmooth: (smooth: boolean) => void
  removeNode: () => void
}

export function SelectedKnotsInspector({
  single,
  active,
  activeNodeList,
  activeNodeSet,
  selectNode,
  patch,
  begin,
  setSelectedKnotsSmooth,
  removeNode,
}: Props) {
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <b>
          Выбрано узлов: {activeNodeList.length} из {single.pts.length}
        </b>
        <button type="button" className="node-reset" onClick={() => selectNode(active, true, false)}>
          Один узел
        </button>
      </div>
      {single.pts.length <= 32 && (
        <div className="node-chips" title="Клик — один узел, Shift+клик — добавить или убрать">
          {single.pts.map((_, i) => (
            <button
              key={i}
              type="button"
              className={'node-chip' + (activeNodeSet.has(i) ? ' on' : '')}
              onClick={(e) => selectNode(i, true, e.shiftKey || e.ctrlKey ? 'toggle' : false)}
            >
              {i + 1}
            </button>
          ))}
        </div>
      )}
      <MultiNodePoints
        pts={single.pts}
        indices={activeNodeList}
        onChange={(nextPts) => {
          const nextCorners = single.corners
            ?.map((c) => {
              let overlaps = false
              for (let idx = c.start; idx < c.start + c.count; idx++) {
                if (activeNodeSet.has(idx)) {
                  overlaps = true
                  break
                }
              }
              if (!overlaps) return c
              return c.mode === 'cut' && c.count === 1 ? { ...c, origin: nextPts[c.start] } : null
            })
            .filter((c): c is NonNullable<typeof c> => c !== null)
          patch({
            pts: nextPts,
            corners: nextCorners?.length ? nextCorners : undefined,
          })
        }}
      />
      <div className="switch wide mt-3">
        <button
          className={activeNodeList.every((i) => !single.knots![i].in && !single.knots![i].out) ? 'on' : ''}
          onClick={() => setSelectedKnotsSmooth(false)}
        >
          Угол
        </button>
        <button
          className={
            activeNodeList.every(
              (i) => (single.knots![i].in || single.knots![i].out) && !single.knots![i].split,
            )
              ? 'on'
              : ''
          }
          onClick={() => setSelectedKnotsSmooth(true)}
        >
          Плавный
        </button>
      </div>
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
      <button
        className="btn wide"
        disabled={single.pts.length - activeNodeList.length < (single.closed ? 3 : 2)}
        onClick={removeNode}
      >
        <Trash2 />
        Удалить узлы ({activeNodeList.length})
      </button>
    </>
  )
}
