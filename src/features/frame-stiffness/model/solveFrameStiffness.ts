import { assembleBeam } from './assembleBeam'
import { assembleConnector, solveWithConstraints, type FrameConnector } from './connectorSystem'

/** Linear, small-displacement Euler–Bernoulli beam model. N, mm, rad internally. */
export type Vec3 = readonly [number, number, number]
export type FrameNode = { id: string; position: Vec3 }
export type FrameSection =
  | { kind: 'rect'; width: number; height: number; wall: number }
  | { kind: 'round'; diameter: number; wall: number }
/** The projection of up defines the local height (z) direction. */
export type FrameBeam = { id: string; fixture?: boolean; from: string; to: string; section: FrameSection; up?: Vec3; ends?: readonly [Vec3, Vec3] }
export type FrameStiffnessInput = {
  nodes: readonly FrameNode[]
  beams: readonly FrameBeam[]
  rear: readonly [string, string]
  /** A vertical +Z load is applied to the first node, -Z to the second. */
  front: readonly [string, string]
  connectors?: readonly FrameConnector[]
  forceN: number
  elasticModulusMPa: number
  shearModulusMPa: number
}
export type FrameStiffnessResult =
  | {
    ok: true
    torqueNm: number
    twistDeg: number
    stiffnessNmPerDeg: number
    displacements: Record<string, Vec3>
    rotations: Record<string, Vec3>
  }
  | { ok: false; error: string }

// Dense Cholesky is bounded so that interactive use cannot allocate an arbitrarily large matrix.
export const MAX_STIFFNESS_NODES = 160
export const MAX_STIFFNESS_BEAMS = 640
const MAX_COORD = 1e7
const MAX_DIMENSION = 1e4
const MIN_LENGTH = 0.01
const PIVOT_TOLERANCE = 1e-10
export const MAX_LINEAR_ROTATION_RAD = 0.1

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const mid = (a: Vec3, b: Vec3): Vec3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec3, b: Vec3): Vec3 =>
  [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const scale = (a: Vec3, t: number): Vec3 => [a[0] * t, a[1] * t, a[2] * t]
const norm = (a: Vec3) => Math.hypot(...a)
const unit = (a: Vec3) => scale(a, 1 / norm(a))
const boundedPositive = (n: number, max: number) => Number.isFinite(n) && n > 0 && n <= max
const finiteVec = (v: Vec3) => v.length === 3 && v.every(Number.isFinite)
const failure = (error: string): FrameStiffnessResult => ({ ok: false, error })

type SectionProps = { a: number; iy: number; iz: number; j: number }

function sectionProps(section: FrameSection): SectionProps | undefined {
  const t = section.wall
  if (!Number.isFinite(t) || t < 0) return
  if (section.kind === 'round') {
    const d = section.diameter
    if (!boundedPositive(d, MAX_DIMENSION) || t > d / 2) return
    const di = t === 0 ? 0 : d - 2 * t
    const a = Math.PI * (d ** 2 - di ** 2) / 4
    const i = Math.PI * (d ** 4 - di ** 4) / 64
    return { a, iy: i, iz: i, j: 2 * i }
  }
  const b = section.width
  const h = section.height
  const shortest = Math.min(b, h)
  if (!boundedPositive(b, MAX_DIMENSION) || !boundedPositive(h, MAX_DIMENSION) || t > shortest / 2) return
  // Treat wall=0, or a zero-size inner opening, as a solid profile.
  const solid = t === 0 || t === shortest / 2
  const bi = solid ? 0 : b - 2 * t
  const hi = solid ? 0 : h - 2 * t
  const a = b * h - bi * hi
  const iy = (b * h ** 3 - bi * hi ** 3) / 12
  const iz = (h * b ** 3 - hi * bi ** 3) / 12
  if (solid) {
    // Saint-Venant approximation for solid rectangular bars, not polar area moment.
    const long = Math.max(b, h)
    const ratio = shortest / long
    return { a, iy, iz, j: long * shortest ** 3 * (1 / 3 - 0.21 * ratio * (1 - ratio ** 4 / 12)) }
  }
  // Bredt–Batho, uniform-thickness closed thin wall, using the median line.
  // Limit the approximation rather than treating a thick rectangular opening as a thin wall.
  if (t / shortest > 0.15) return
  const medianArea = (b - t) * (h - t)
  const medianPerimeter = 2 * (b + h - 2 * t)
  return { a, iy, iz, j: 4 * medianArea ** 2 * t / medianPerimeter }
}

function beamAxes(delta: Vec3, up?: Vec3): readonly [Vec3, Vec3, Vec3] | undefined {
  const x = unit(delta)
  if (up !== undefined && (!finiteVec(up) || norm(up) <= 1e-12)) return
  let zRef = up ? unit(up) : [0, 0, 1] as const
  if (Math.abs(dot(x, zRef)) > 1 - 1e-10) {
    if (up) return
    zRef = [0, 1, 0]
  }
  const y = unit(cross(zRef, x))
  return [x, y, cross(x, y)]
}

/** Local stiffness, ordered [ux,uy,uz,rx,ry,rz] per node. */
function localStiffness(section: SectionProps, length: number, e: number, g: number) {
  const result = new Float64Array(144)
  const pair = (a: number, b: number, value: number) => {
    result[a * 12 + a] = result[b * 12 + b] = value
    result[a * 12 + b] = result[b * 12 + a] = -value
  }
  pair(0, 6, e * section.a / length)
  pair(3, 9, g * section.j / length)
  const bending = (dof: readonly number[], ei: number, sign: -1 | 1) => {
    const a = 12 * ei / length ** 3
    const b = sign * 6 * ei / length ** 2
    const c = 4 * ei / length
    const d = 2 * ei / length
    const terms = [[a, b, -a, b], [b, c, -b, d], [-a, -b, a, -b], [b, d, -b, c]]
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) result[dof[i] * 12 + dof[j]] = terms[i][j]
    }
  }
  bending([1, 5, 7, 11], e * section.iz, 1)
  bending([2, 4, 8, 10], e * section.iy, -1)
  return result
}

/** Diagonal scaling equilibrates translation and rotation before detecting a weak pivot. */
function solve(system: Float64Array, rhs: Float64Array): Float64Array | undefined {
  const n = rhs.length
  const scaling = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    const diag = system[i * n + i]
    if (!(diag > 0) || !Number.isFinite(diag)) return
    scaling[i] = 1 / Math.sqrt(diag)
  }
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) system[i * n + j] *= scaling[i] * scaling[j]
    rhs[i] *= scaling[i]
  }
  // Overwrite the populated lower triangle with the Cholesky factor.
  for (let i = 0; i < n; i++) {
    const row = i * n
    for (let j = 0; j <= i; j++) {
      const rowJ = j * n
      let sum = system[row + j]
      for (let k = 0; k < j; k++) sum -= system[row + k] * system[rowJ + k]
      if (i === j) {
        if (!(sum > PIVOT_TOLERANCE) || !Number.isFinite(sum)) return
        system[row + i] = Math.sqrt(sum)
      } else {
        system[row + j] = sum / system[rowJ + j]
      }
    }
  }
  for (let i = 0; i < n; i++) {
    const row = i * n
    for (let j = 0; j < i; j++) rhs[i] -= system[row + j] * rhs[j]
    rhs[i] /= system[row + i]
  }
  for (let i = n - 1; i >= 0; i--) {
    for (let j = i + 1; j < n; j++) rhs[i] -= system[j * n + i] * rhs[j]
    rhs[i] /= system[i * n + i]
  }
  for (let i = 0; i < n; i++) rhs[i] *= scaling[i]
  return rhs.every(Number.isFinite) ? rhs : undefined
}

export function solveFrameStiffness(input: FrameStiffnessInput): FrameStiffnessResult {
  const { nodes, beams, rear, front, forceN, elasticModulusMPa: e, shearModulusMPa: g } = input
  if (nodes.length > MAX_STIFFNESS_NODES || beams.length > MAX_STIFFNESS_BEAMS) {
    return failure(`Для расчёта поддерживается до ${MAX_STIFFNESS_NODES} узлов и ${MAX_STIFFNESS_BEAMS} участков.`)
  }
  if (!boundedPositive(forceN, 1e6) || !boundedPositive(e, 1e7) || !boundedPositive(g, 1e7)) {
    return failure('Проверьте силу нагрузки и модули упругости материала.')
  }
  const nodesById = new Map<string, { position: Vec3; dofs: number[]; adjacent: Set<string> }>()
  let free = 0
  for (const { id, position } of nodes) {
    if (!id || nodesById.has(id) || !finiteVec(position) || position.some((v) => Math.abs(v) > MAX_COORD)) {
      return failure('Есть повторяющийся узел или недопустимые координаты.')
    }
    const fixed = rear.includes(id)
    nodesById.set(id, { position, dofs: Array.from({ length: 6 }, () => fixed ? -1 : free++), adjacent: new Set() })
  }

  const [r0, r1, f0, f1] = [...rear, ...front].map((id) => nodesById.get(id))
  if (new Set([...rear, ...front]).size !== 4 || !r0 || !r1 || !f0 || !f1) {
    return failure('Укажите четыре разных узла: две задние опоры и две передние точки нагрузки.')
  }
  const axis = sub(mid(f0.position, f1.position), mid(r0.position, r1.position))
  const length = Math.hypot(axis[0], axis[1])
  if (length < MIN_LENGTH) return failure('Передняя и задняя пары не разделены по длине рамы.')
  const longitudinal: Vec3 = [axis[0] / length, axis[1] / length, 0]
  const transverse: Vec3 = [-longitudinal[1], longitudinal[0], 0]
  const frontDiff = sub(f0.position, f1.position)
  const rearDiff = sub(r0.position, r1.position)
  const validPair = (pair: Vec3) => {
    const width = Math.abs(dot(pair, transverse))
    // Reject appreciable pitch mixed into the intended longitudinal torque.
    return width >= MIN_LENGTH && Math.abs(dot(pair, longitudinal)) <= width * 0.05
  }
  if (!validPair(frontDiff) || !validPair(rearDiff)) {
    return failure('Передняя и задняя пары должны лежать поперёк рамы. Проверьте назначенные точки.')
  }
  const width = Math.abs(dot(frontDiff, transverse))

  const system = new Float64Array(free * free)
  const rhs = new Float64Array(free)
  const beamIds = new Set<string>()
  for (const beam of beams) {
    const a = nodesById.get(beam.from)
    const b = nodesById.get(beam.to)
    if (!beam.id || beamIds.has(beam.id) || !a || !b || a === b) {
      return failure('Участок рамы имеет повторяющийся идентификатор или неверные узлы.')
    }
    beamIds.add(beam.id)
    const [from, to] = beam.ends ?? [a.position, b.position]
    if (!finiteVec(from) || !finiteVec(to)) return failure('Недопустимые координаты участка рамы.')
    const delta = sub(to, from)
    const spanLength = norm(delta)
    const section = sectionProps(beam.section)
    const axes = spanLength >= MIN_LENGTH ? beamAxes(delta, beam.up) : undefined
    if (!section || !axes || Object.values(section).some((v) => !Number.isFinite(v) || v <= 0)) {
      return failure(`Участок «${beam.id}»: неподдерживаемое сечение, толщина, длина или ориентация.`)
    }
    a.adjacent.add(beam.to)
    b.adjacent.add(beam.from)
    assembleBeam(system, free, [...a.dofs, ...b.dofs], axes, localStiffness(section, spanLength, e, g),
      [sub(from, a.position), sub(to, b.position)])
  }
  const constraints: Float64Array[] = []
  for (const link of input.connectors ?? []) {
    const a = nodesById.get(link.from), b = nodesById.get(link.to)
    if (!a || !b || a === b || !assembleConnector(system, free, constraints, link, a, b)) {
      return failure('Проверьте геометрию шарнира или параметры пружин.')
    }
    a.adjacent.add(link.to)
    b.adjacent.add(link.from)
  }
  const reached = new Set([rear[0]])
  for (const id of reached) {
    for (const next of nodesById.get(id)!.adjacent) reached.add(next)
  }
  if (reached.size !== nodesById.size) {
    return failure('У рамы есть несоединённые участки. Проверьте связи между трубами.')
  }

  rhs[f0.dofs[2]] = forceN
  rhs[f1.dofs[2]] = -forceN
  const solution = solveWithConstraints(system, rhs, constraints, solve)
  if (!solution) return failure('Модель не закреплена или численно неустойчива. Проверьте соединения и опоры.')

  const twistRad = (solution[f0.dofs[2]] - solution[f1.dofs[2]]) / width
  const twistDeg = twistRad * 180 / Math.PI
  const torqueNm = forceN * width / 1000
  const stiffnessNmPerDeg = torqueNm / twistDeg
  if (!(twistRad > 0) || !Number.isFinite(stiffnessNmPerDeg)) {
    return failure('Угол не удалось надёжно определить по выбранным точкам.')
  }

  const displacements: Record<string, Vec3> = Object.create(null)
  const rotations: Record<string, Vec3> = Object.create(null)
  for (const [id, { dofs }] of nodesById) {
    const read = (dof: number) => dof < 0 ? 0 : solution[dof]
    const [dx, dy, dz, rx, ry, rz] = dofs.map(read)
    displacements[id] = [dx, dy, dz]
    rotations[id] = [rx, ry, rz]
    if (Math.hypot(rx, ry, rz) > MAX_LINEAR_ROTATION_RAD) {
      return failure('Для линейной модели деформация слишком велика. Уменьшите нагрузку и повторите расчёт.')
    }
  }
  if (twistRad > MAX_LINEAR_ROTATION_RAD) {
    return failure('Угол слишком велик для линейной модели. Уменьшите нагрузку.')
  }
  return { ok: true, torqueNm, twistDeg, stiffnessNmPerDeg, displacements, rotations }
}
