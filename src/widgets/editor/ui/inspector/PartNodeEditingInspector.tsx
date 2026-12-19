import type { ComponentProps, ReactNode } from 'react'
import type { Knot } from '@/entities/project'
import { ActiveKnotInspector } from './ActiveKnotInspector'
import { CornerDraftInspector } from './CornerDraftInspector'
import { CurvePointsInspector } from './CurvePointsInspector'
import { NodeAlignmentControl } from './NodeAlignmentControl'
import { PathTopologyInspector } from './PathTopologyInspector'
import { PinInspectorActions } from './PinInspectorActions'
import { SelectedKnotsInspector } from './SelectedKnotsInspector'

type Props = {
  points: ComponentProps<typeof CurvePointsInspector>
  knot?: Knot
  cornerDraft?: ComponentProps<typeof CornerDraftInspector>
  knotActions: Pick<ComponentProps<typeof ActiveKnotInspector>, 'setKnot' | 'editExistingCorner' | 'restoreExistingCorner'>
  topology: Pick<ComponentProps<typeof PathTopologyInspector>, 'insert' | 'open' | 'split' | 'close' | 'removeNode'>
  setSelectedKnotsSmooth: ComponentProps<typeof SelectedKnotsInspector>['setSelectedKnotsSmooth']
  pinActions: ComponentProps<typeof PinInspectorActions>
  alignment?: ComponentProps<typeof NodeAlignmentControl>
  cornerActions: ReactNode
}

export function PartNodeEditingInspector({
  points,
  knot,
  cornerDraft,
  knotActions,
  topology,
  setSelectedKnotsSmooth,
  pinActions,
  alignment,
  cornerActions,
}: Props) {
  const { moveTarget, ...knotPoints } = points
  const { single, active, activeNodeList, activeNodeSet, selectNode, patch } = knotPoints
  if (knot) {
    return (
      <section className="pen-edit">
        {cornerDraft ? (
          <CornerDraftInspector {...cornerDraft} />
        ) : moveTarget === 'node' && activeNodeList.length > 1 ? (
          <>
            {alignment && <NodeAlignmentControl {...alignment} />}
            <SelectedKnotsInspector
              {...knotPoints}
              setSelectedKnotsSmooth={setSelectedKnotsSmooth}
              removeNode={topology.removeNode}
            />
          </>
        ) : (
          <>
            <ActiveKnotInspector
              single={single}
              active={active}
              activeNodeSet={activeNodeSet}
              selectNode={selectNode}
              patch={patch}
              knot={knot}
              {...knotActions}
            />
            {alignment && <NodeAlignmentControl {...alignment} />}
            {cornerActions}
            {(knot.in || knot.out) && (
              <p>Потяните жёлтый маркер. С Alt направляющие двигаются независимо.</p>
            )}
            <PathTopologyInspector active={active} closed={!!single.closed} pointCount={single.pts.length} {...topology}>
              <PinInspectorActions {...pinActions} />
            </PathTopologyInspector>
          </>
        )}
      </section>
    )
  }
  if (single.knots) return null
  return (
    <section>
      <CurvePointsInspector {...points} />
      {alignment && <NodeAlignmentControl {...alignment} />}
      <PinInspectorActions {...pinActions} />
      {cornerActions}
    </section>
  )
}
