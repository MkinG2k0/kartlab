import type { Vec3 } from './solveFrameStiffness'

const cross = (a: Vec3, b: Vec3): Vec3 =>
  [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

export function assembleBeam(
  system: Float64Array, size: number, indices: readonly number[],
  axes: readonly [Vec3, Vec3, Vec3], local: Float64Array, offsets: readonly [Vec3, Vec3],
) {
  // At a welded eccentric connection the tube's axis does not move. Its
  // endpoint receives u_node + rotation × offset, and the same rotation.
  // T transforms the joint DOFs to the local tube DOFs; assemble Tᵀ K T.
  const transform = new Float64Array(144)
  for (let end = 0; end < 2; end++) {
    const n = end * 6
    for (let axis = 0; axis < 3; axis++) {
      const row = n + axis, moment = cross(offsets[end], axes[axis])
      for (let k = 0; k < 3; k++) {
        transform[row * 12 + n + k] = axes[axis][k]
        transform[(row + 3) * 12 + n + k + 3] = axes[axis][k]
        transform[row * 12 + n + k + 3] = moment[k]
      }
    }
  }
  const kt = new Float64Array(144)
  for (let i = 0; i < 12; i++)
    for (let k = 0; k < 12; k++) {
      const entry = local[i * 12 + k]
      if (!entry) continue
      for (let j = 0; j < 12; j++) kt[i * 12 + j] += entry * transform[k * 12 + j]
    }
  for (let i = 0; i < 12; i++) {
    if (indices[i] < 0) continue
    for (let j = 0; j < 12; j++) {
      if (indices[j] < 0 || indices[j] > indices[i]) continue
      let kij = 0
      for (let k = 0; k < 12; k++) kij += transform[k * 12 + i] * kt[k * 12 + j]
      system[indices[i] * size + indices[j]] += kij
    }
  }
}
