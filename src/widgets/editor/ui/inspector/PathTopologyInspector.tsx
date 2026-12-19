import { type ReactNode } from 'react'
import { Plus, Trash2 } from 'lucide-react'

type Props = {
  active: number
  closed: boolean
  pointCount: number
  insert: () => void
  open: () => void
  split: () => void
  close: () => void
  removeNode: () => void
  children: ReactNode
}

export function PathTopologyInspector({
  active,
  closed,
  pointCount,
  insert,
  open,
  split,
  close,
  removeNode,
  children,
}: Props) {
  return (
    <>
      <button className="btn wide" onClick={insert}>
        <Plus />
        {!closed && active === pointCount - 1 ? 'Вставить узел перед' : 'Вставить узел после'}
      </button>
      <button className="btn wide" disabled={pointCount <= (closed ? 3 : 2)} onClick={removeNode}>
        <Trash2 />
        Удалить узел
      </button>
      {children}
      {closed ? (
        <button className="btn wide" onClick={open}>
          Разомкнуть в узле
        </button>
      ) : (
        <>
          {active > 0 && active < pointCount - 1 && (
            <button className="btn wide" onClick={split}>
              Разделить в узле
            </button>
          )}
          {pointCount >= 3 && (
            <button className="btn wide" onClick={close}>
              Замкнуть контур
            </button>
          )}
        </>
      )}
    </>
  )
}
