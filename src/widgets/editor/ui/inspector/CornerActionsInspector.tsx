import { Radius, Scissors, X } from 'lucide-react'
import { fmt } from '@/entities/project'
import type { CornerMode } from '@/entities/project/geometry'
import type { FilletTarget } from '@/features/edit-project'

type Props = {
  target: FilletTarget
  startFillet: (target: FilletTarget, mode: CornerMode) => void
  clearCornerCut: (target: FilletTarget) => void
}

export function CornerActionsInspector({ target, startFillet, clearCornerCut }: Props) {
  const canFillet = target.info.maxRadius >= target.info.minRadius
  const canChamfer = Boolean(
    target.chamferInfo && target.chamferInfo.maxSetback >= target.chamferInfo.minSetback,
  )
  const canCut = Boolean(target.cutInfo && target.cutInfo.maxDepth >= target.cutInfo.minDepth)
  const hasExistingCut = Boolean(!target.peerId && target.cutInfo?.currentDepth)
  return (
    <>
      <button
        className="btn wide"
        disabled={!canFillet}
        onClick={() => startFillet(target, 'fillet')}
      >
        <Radius />
        Скруглить угол
      </button>
      {(canCut || canChamfer) && (
        <button
          className="btn wide"
          onClick={() => startFillet(target, canCut ? 'cut' : 'chamfer')}
        >
          <Scissors />
          {hasExistingCut ? 'Изменить обрезку угла' : 'Обрезать угол'}
        </button>
      )}
      {hasExistingCut && (
        <button className="btn wide" onClick={() => clearCornerCut(target)}>
          <X />
          Убрать обрезку угла
        </button>
      )}
      {target.peerName && (
        <small className="param-hint">
          Стык с «{target.peerName}» · угол {fmt(target.info.cornerDeg, 1)}°
        </small>
      )}
      {!canFillet && (
        <small className="param-hint">
          Стороны слишком короткие для скругления (нужно R ≥ {fmt(target.info.minRadius, 1)} мм)
        </small>
      )}
    </>
  )
}
