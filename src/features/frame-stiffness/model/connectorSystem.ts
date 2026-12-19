import type { Vec3 } from './solveFrameStiffness'

export type FrameConnector = {
  from: string; to: string; atFrom: Vec3; atTo: Vec3
} & ({ kind: 'rigid' } | { kind: 'hinge'; axis: Vec3 } | { kind: 'spring'; rate: number })
type Site = { position: Vec3; dofs: number[] }
type Term = [number, number]
const cross = (a: Vec3, b: Vec3): Vec3 =>
  [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const unit = (v: Vec3): Vec3 => {
  const d = Math.hypot(...v)
  return [v[0] / d, v[1] / d, v[2] / d]
}
const axes: Vec3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]

/** Exact displacement relation at an eccentric joint, or a uniaxial spring. */
export function assembleConnector(K: Float64Array, n: number, rows: Float64Array[],
  link: FrameConnector, a: Site, b: Site): boolean {
  if (![link.atFrom, link.atTo].every((v) => v.length === 3 && v.every(Number.isFinite))) return false
  function row(dir: Vec3, rotation: boolean) {
    const out = new Float64Array(n)
    for (const [site, at, sign] of [[a, link.atFrom, -1], [b, link.atTo, 1]] as const) {
      const moments = rotation ? dir : cross(sub(at, site.position), dir)
      for (let i = 0; i < 3; i++) {
        const d = site.dofs[i], r = site.dofs[i + 3]
        if (!rotation && d >= 0) out[d] += sign * dir[i]
        if (r >= 0) out[r] += sign * moments[i]
      }
    }
    return out
  }
  if (link.kind === 'spring') {
    const d = sub(link.atTo, link.atFrom)
    if (!(Math.hypot(...d) > 0.01 && link.rate > 0 && link.rate <= 10000)) return false
    const terms = nonzero(row(unit(d), false))
    for (const [i, x] of terms) for (const [j, y] of terms) if (j <= i) K[i * n + j] += link.rate * x * y
    return true
  }
  rows.push(...axes.map((direction) => row(direction, false)))
  if (link.kind === 'rigid') rows.push(...axes.map((direction) => row(direction, true)))
  else {
    if (!(Math.hypot(...link.axis) > 0.01 && link.axis.every(Number.isFinite))) return false
    const axis = unit(link.axis)
    const u = unit(cross(axis, Math.abs(axis[2]) < 0.8 ? axes[2] : axes[0]))
    rows.push(row(u, true), row(cross(axis, u), true))
  }
  return true
}

function nonzero(row: Float64Array): Term[] {
  const terms: Term[] = []
  row.forEach((v, i) => { if (Math.abs(v) > 1e-12) terms.push([i, v]) })
  return terms
}

/** Eliminate homogeneous constraints without penalty stiffness. K stores its lower triangle. */
export function solveWithConstraints(K: Float64Array, f: Float64Array, rows: Float64Array[],
  solve: (matrix: Float64Array, rhs: Float64Array) => Float64Array | undefined) {
  if (!rows.length) return solve(K, f)
  const n = f.length
  // Scale by the structural diagonal before choosing pivots, so errors do not
  // depend on the mixed millimetre/radian units of the connector relations.
  const scales = Float64Array.from(f, (_, i) => 1 / Math.sqrt(K[i * n + i]))
  if (!scales.every(Number.isFinite)) return
  const C = rows.map((row) => {
    const coefficients = row.map((v, i) => v * scales[i])
    const max = coefficients.reduce((d, v) => Math.max(d, Math.abs(v)), 0)
    return max > 0 ? coefficients.map((v) => v / max) : coefficients
  })
  const pivots: number[] = []
  for (let p = 0; p < C.length; p++) {
    let magnitude = 1e-10, chosen = -1, col = -1
    for (let r = p; r < C.length; r++) for (let j = 0; j < n; j++) {
      const v = Math.abs(C[r][j])
      if (v > magnitude) { magnitude = v; chosen = r; col = j }
    }
    if (chosen < 0) break
    ;[C[p], C[chosen]] = [C[chosen], C[p]]
    const pivot = C[p][col]
    C[p] = C[p].map((v) => v / pivot)
    C.forEach((row, i) => {
      if (i !== p && Math.abs(row[col]) > 1e-14) {
        const factor = row[col]
        row.forEach((_, j) => { row[j] -= factor * C[p][j] })
        row[col] = 0
      }
    })
    pivots.push(col)
  }
  const remaining = Array.from(f.keys()).filter((i) => !pivots.includes(i))
  const m = remaining.length
  if (!m) return
  const T: Term[][] = Array.from({ length: n }, () => [])
  remaining.forEach((i, j) => { T[i].push([j, scales[i]]) })
  pivots.forEach((i, row) => remaining.forEach((idx, j) => {
    if (Math.abs(C[row][idx]) > 1e-12) T[i].push([j, -C[row][idx] * scales[i]])
  }))
  const A = new Float64Array(m * m), rhs = new Float64Array(m)
  const acc = new Float64Array(m)
  for (let i = 0; i < n; i++) {
    acc.fill(0)
    for (let j = 0; j < n; j++) {
      const value = i >= j ? K[i * n + j] : K[j * n + i]
      if (value) for (const [b, v] of T[j]) acc[b] += value * v
    }
    for (const [a, u] of T[i]) {
      rhs[a] += u * f[i]
      for (let b = 0; b <= a; b++) A[a * m + b] += u * acc[b]
    }
  }
  const solution = solve(A, rhs)
  return solution && Float64Array.from(T.map((terms) => terms.reduce((sum, [i, v]) => sum + v * solution[i], 0)))
}
