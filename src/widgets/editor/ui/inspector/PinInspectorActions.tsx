import { Link2, Unlink } from 'lucide-react'

type Props = {
  pinSize: number | undefined
  canBind: boolean
  coincidentCount: number
  bindCurrentNode: () => void
  unbindSelection: () => void
}

export function PinInspectorActions({
  pinSize,
  canBind,
  coincidentCount,
  bindCurrentNode,
  unbindSelection,
}: Props) {
  return (
    <>
      {pinSize !== undefined && <p>Связано точек в узле: {pinSize}</p>}
      {canBind && (
        <button className="btn wide" onClick={bindCurrentNode}>
          <Link2 />
          Привязать точки ({coincidentCount})
        </button>
      )}
      {pinSize !== undefined && (
        <button className="btn wide" onClick={unbindSelection}>
          <Unlink />
          Разделить привязку
        </button>
      )}
    </>
  )
}
