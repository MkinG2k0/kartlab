import { MAX_LINEAR_ROTATION_RAD, type FrameStiffnessResult, type Vec3 } from './solveFrameStiffness'

export function scaleFrameLoad(basis: FrameStiffnessResult, from: number, to: number): FrameStiffnessResult {
  if (!basis.ok) return basis
  if (!(Number.isFinite(to) && to > 0 && to <= 1e6 && Number.isFinite(from) && from > 0)) {
    return { ok: false, error: 'Проверьте силу нагрузки.' }
  }
  const factor = to / from
  if (basis.twistDeg * Math.PI / 180 * factor > MAX_LINEAR_ROTATION_RAD ||
    Object.values(basis.rotations).some((r) => Math.hypot(...r) * factor > MAX_LINEAR_ROTATION_RAD)) {
    return { ok: false, error: 'Для линейной модели деформация слишком велика. Уменьшите нагрузку.' }
  }
  if (factor === 1) return basis
  const map = (source: Record<string, Vec3>): Record<string, Vec3> => Object.fromEntries(
    Object.entries(source).map(([id, [x, y, z]]) => [id, [x * factor, y * factor, z * factor] as Vec3]),
  )
  return { ...basis, torqueNm: basis.torqueNm * factor, twistDeg: basis.twistDeg * factor,
    displacements: map(basis.displacements), rotations: map(basis.rotations) }
}
