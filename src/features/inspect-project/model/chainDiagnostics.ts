import { chainEnds, fmt, sprocketNode, wheelPitch, type SceneObject } from '@/entities/project'
import { chainPath, objectBasis, objectSnapPoints } from '@/entities/project/catalog'

// Layout warning thresholds, not manufacturing or load acceptance limits.
export const CHAIN_ALIGNMENT_TOLERANCE = {
  angleDeg: 0.1,
  offsetMm: 0.1,
} as const
export type ChainDiagnosticCode =
  | 'pitch-mismatch'
  | 'axis-angle'
  | 'plane-offset'
  | 'sprocket-width'
  | 'chain-too-short'
  | 'sag-limit'
export type ChainDiagnostic = {
  code: ChainDiagnosticCode
  end?: 0 | 1
  value?: number
  tolerance?: number
}

/** Inspect the actual mates, never the orientation inferred by fitChain. */
export function analyzeChainDiagnostics(
  chain: SceneObject,
  mates: readonly (SceneObject | undefined)[],
) {
  const path = chainPath(chain.params)
  const diagnostics: ChainDiagnostic[] = []
  const points = chainEnds(chain)
  const axes = mates.slice(0, 2).map((mate) => mate && objectBasis(mate)[1].normalize())
  mates.forEach((mate, i) => {
    if (!mate || i > 1) return
    const snap = objectSnapPoints(mate).find((point) => point.label === sprocketNode(mate).node)
    if (snap) points[i] = snap.point.clone()
    if (Math.abs(wheelPitch(mate) - chain.params.pitch) > 0.01)
      diagnostics.push({ code: 'pitch-mismatch', end: i as 0 | 1 })
    if ((mate.params.sprocketThickness ?? mate.params.thickness) >= chain.params.innerWidth)
      diagnostics.push({ code: 'sprocket-width', end: i as 0 | 1 })
  })
  const direction = points[1].clone().sub(points[0])
  const angleDeg =
    axes[0] && axes[1]
      ? (Math.acos(Math.min(1, Math.max(0, Math.abs(axes[0].dot(axes[1]))))) * 180) / Math.PI
      : null
  const availableAxes = axes.filter((axis) => axis !== undefined)
  const offsetMm = availableAxes.length
    ? Math.max(...availableAxes.map((axis) => Math.abs(axis.dot(direction))))
    : null
  if (angleDeg !== null && angleDeg > CHAIN_ALIGNMENT_TOLERANCE.angleDeg)
    diagnostics.push({
      code: 'axis-angle',
      value: angleDeg,
      tolerance: CHAIN_ALIGNMENT_TOLERANCE.angleDeg,
    })
  if (offsetMm !== null && offsetMm > CHAIN_ALIGNMENT_TOLERANCE.offsetMm)
    diagnostics.push({
      code: 'plane-offset',
      value: offsetMm,
      tolerance: CHAIN_ALIGNMENT_TOLERANCE.offsetMm,
    })
  if (path.target < path.minimum - 0.01)
    diagnostics.push({
      code: 'chain-too-short',
      value: path.minimum - path.target,
    })
  if (path.target > path.length + 0.01) diagnostics.push({ code: 'sag-limit' })
  return {
    path,
    diagnostics,
    angleDeg,
    offsetMm,
    tolerance: CHAIN_ALIGNMENT_TOLERANCE,
  }
}

/** Keep existing UI/MCP wording while deriving both surfaces from the same facts. */
export function formatChainDiagnostic(diagnostic: ChainDiagnostic, surface: 'ui' | 'mcp' = 'ui') {
  const label = diagnostic.end === undefined ? '' : `Центр ${diagnostic.end + 1}`
  switch (diagnostic.code) {
    case 'pitch-mismatch':
      return surface === 'mcp'
        ? label + ' — шаг звезды отличается от шага цепи'
        : 'Шаг звёзд различается. Проверьте диаметры и число зубьев.'
    case 'sprocket-width':
      return surface === 'mcp'
        ? label + ' — проверьте ширину венца'
        : 'Венец шире зазора между пластинами.'
    case 'chain-too-short':
      return surface === 'mcp'
        ? 'Заданная длина меньше натянутого контура'
        : `Не хватает ${fmt(diagnostic.value ?? 0)} мм. Показана натянутая цепь.`
    case 'sag-limit':
      return surface === 'mcp'
        ? 'Превышен предел провисания'
        : 'Превышен предел провисания. Уменьшите длину.'
    case 'axis-angle':
      return `Оси звёзд не параллельны: ${fmt(diagnostic.value ?? 0, 2)}°. Совместите оси венцов.`
    case 'plane-offset':
      return `Звёзды смещены друг относительно друга на ${fmt(diagnostic.value ?? 0, 2)} мм. Совместите плоскости венцов.`
  }
}
