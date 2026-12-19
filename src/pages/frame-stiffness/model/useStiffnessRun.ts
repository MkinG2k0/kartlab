import { useMemo, useState } from 'react'
import { scaleFrameLoad, solveFrameStiffness, type CombinedModel } from '@/features/frame-stiffness'
import { sameConditions, type Conditions } from './comparison'

type Model = CombinedModel
type Run = { model: Model; conditions: Conditions; outcome: ReturnType<typeof solveFrameStiffness> }
type Picks = readonly [string, string, string, string]
const basisForce = 1

export const validTestLoad = (force: number) => Number.isFinite(force) && force > 0 && force <= 1e6

export function useStiffnessRun(model: Model, picks: Picks, conditions: Conditions, ready: boolean) {
  const [basis, setBasis] = useState<Run | null>(null)
  const setup = { ...conditions, forceN: basisForce }
  const matches = basis && basis.model === model && sameConditions(basis.conditions, setup) &&
    basis.conditions.nodes.every((node, i) => node.id === picks[i])
  const outcome = useMemo(() => matches && ready && validTestLoad(conditions.forceN) && basis
    ? scaleFrameLoad(basis.outcome, basisForce, conditions.forceN) : null, [matches, ready, basis, conditions.forceN])

  function calculate() {
    if (!ready || !model.ok) return
    const outcome = solveFrameStiffness({
      nodes: model.nodes, beams: model.beams, connectors: model.rig?.connectors,
      rear: [picks[0], picks[1]], front: [picks[2], picks[3]], forceN: basisForce,
      elasticModulusMPa: setup.elasticModulusMPa, shearModulusMPa: setup.shearModulusMPa,
    })
    setBasis({ model, conditions: setup, outcome })
  }
  return { outcome, calculate, stale: Boolean(basis && !matches), hasBasis: Boolean(matches) }
}
