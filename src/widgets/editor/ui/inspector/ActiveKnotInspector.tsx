import { ChevronRight, RotateCcw, Radius, ChevronLeft } from 'lucide-react'
import { fmt, type Knot, type Part } from '@/entities/project'
import { smoothKnot } from '@/entities/project/geometry'
import { Points } from '../EditorFields'

type Props = {
  single: Part
  active: number
  activeNodeSet: ReadonlySet<number>
  knot: Knot
  selectNode: (index: number, focus?: boolean, mode?: boolean | 'toggle') => void
  patch: (changes: Partial<Part>) => void
  setKnot: (knot: Knot) => void
  editExistingCorner: (partId: string, id: string) => void
  restoreExistingCorner: (partId: string, id: string) => void
}

export function ActiveKnotInspector({
  single,
  active,
  activeNodeSet,
  knot,
  selectNode,
  patch,
  setKnot,
  editExistingCorner,
  restoreExistingCorner,
}: Props) {
  return (
    <>
      <div className="flex items-center justify-between">
        <button
          className="icon"
          title="Предыдущий узел"
          disabled={active === 0}
          onClick={() => selectNode(active - 1)}
        >
          <ChevronLeft />
        </button>
        <b>
          Узел {active + 1} из {single.pts.length}
        </b>
        <button
          className="icon"
          title="Следующий узел"
          disabled={active === single.pts.length - 1}
          onClick={() => selectNode(active + 1)}
        >
          <ChevronRight />
        </button>
      </div>
      {single.pts.length <= 32 && (
        <div className="node-chips" title="Shift+клик — выбрать несколько узлов">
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
      <Points
        a={single.pts[active]}
        set={(v) => {
          const nextCorners = single.corners
            ?.map((c) => {
              if (active >= c.start && active < c.start + c.count) {
                return c.mode === 'cut' ? { ...c, origin: v } : null
              }
              return c
            })
            .filter((c): c is NonNullable<typeof c> => c !== null)
          patch({
            pts: single.pts.map((a, i) => (i === active ? v : a)),
            corners: nextCorners?.length ? nextCorners : undefined,
          })
        }}
      />
      <div className="switch wide mt-3">
        <button
          className={!knot.in && !knot.out ? 'on' : ''}
          onClick={() => setKnot(knot.cut ? { cut: knot.cut } : {})}
        >
          Угол
        </button>
        <button
          className={(knot.in || knot.out) && !knot.split ? 'on' : ''}
          onClick={() => setKnot(smoothKnot(single, active))}
        >
          Плавный
        </button>
      </div>
      {(() => {
        const activeCorner = single.corners?.find((c) => active >= c.start && active < c.start + c.count)
        if (!activeCorner || activeCorner.mode === 'cut') return null
        const lbl =
          activeCorner.mode === 'fillet'
            ? `Скругление R${fmt(activeCorner.value, 1)} мм`
            : `Фаска D${fmt(activeCorner.value, 1)} мм`
        return (
          <>
            <button className="btn wide" onClick={() => editExistingCorner(single.id, activeCorner.id)}>
              <Radius />
              Изменить: {lbl}
            </button>
            <button className="btn wide" onClick={() => restoreExistingCorner(single.id, activeCorner.id)}>
              <RotateCcw />
              Восстановить острый угол
            </button>
          </>
        )
      })()}
    </>
  )
}
