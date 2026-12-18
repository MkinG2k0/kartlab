import { Box3, Vector3, CubicBezierCurve3, Quaternion } from 'three'
export type Coord = [number, number, number]
export type CornerCut = { depth: number; cap?: boolean }
// Tangents are offsets from the anchor. Moving a knot moves its handles with it.
export type Knot = { in?: Coord; out?: Coord; split?: boolean; cut?: CornerCut }
export type Path = { pts: Coord[]; knots: Knot[]; closed?: boolean }
export type Profile = { round: boolean; w: number; h: number; t: number; color: string }
export type Symmetry = { enabled: boolean; axis: 0 | 1 | 2; origin: Coord }
export type MirrorLink = { peer: string; axis: 0 | 1 | 2; origin: Coord }
export type PinRef = { part: string; index: number }
export type PinGroup = { id: string; nodes: PinRef[] }
export type RouteKind = 'brake_hose' | 'wire' | 'harness' | 'fuel_hose' | 'coolant_hose' | 'cable'
export const ROUTE_KINDS: readonly RouteKind[] = [
  'brake_hose',
  'wire',
  'harness',
  'fuel_hose',
  'coolant_hose',
  'cable',
]
export type ObjectCategory = 'primitive' | 'object' | 'custom'
export type PrimitiveType = 'box' | 'cylinder' | 'torus' | 'sphere' | 'cone' | 'capsule' | 'prism' | 'plate'
export type AssemblyType =
  | 'wheel'
  | 'shock'
  | 'chain'
  | 'sprocket'
  | 'engine'
  | 'gearbox'
  | 'fuel_tank'
  | 'steering'
  | 'cv_joint'
  | 'seat'
  | 'pedals'
  | 'brake'
  | 'battery'
  | 'light'
  | 'bracket'
  | 'a_arm'
  | 'skid_plate'
  | 'rear_axle'
  | 'rear_swingarm'
  | 'pivot_bushing'
  | 'kart_pedal'
export type BuiltinObjectType = PrimitiveType | AssemblyType
export type SceneObjectType = BuiltinObjectType | 'custom'
export const PRIMITIVE_TYPES: readonly PrimitiveType[] = [
  'box',
  'cylinder',
  'torus',
  'sphere',
  'cone',
  'capsule',
  'prism',
  'plate',
]
export const ASSEMBLY_TYPES: readonly AssemblyType[] = [
  'wheel',
  'shock',
  'chain',
  'sprocket',
  'engine',
  'gearbox',
  'fuel_tank',
  'steering',
  'cv_joint',
  'seat',
  'pedals',
  'brake',
  'battery',
  'light',
  'bracket',
  'a_arm',
  'skid_plate',
  'rear_axle',
  'rear_swingarm',
  'pivot_bushing',
  'kart_pedal',
]
export const BUILTIN_OBJECT_TYPES: readonly BuiltinObjectType[] = [...PRIMITIVE_TYPES, ...ASSEMBLY_TYPES]
export const ALL_OBJECT_TYPES: readonly SceneObjectType[] = [...BUILTIN_OBJECT_TYPES, 'custom']

export type CustomParamKind = 'number' | 'toggle' | 'choice'
export type CustomParamOption = { value: number; label: string }
export type CustomParamDef = {
  key: string
  label: string
  kind: CustomParamKind
  unit?: string
  defaultValue: number
  min: number
  max: number
  step?: number
  integer?: boolean
  hint?: string
  options?: CustomParamOption[]
}
export type CustomSubObject = {
  id: string
  name: string
  type: BuiltinObjectType
  pos: Coord
  rot: Coord
  params: Record<string, number>
  color: string // hex or 'accent'
  opacity?: number
  hidden?: boolean
  group?: string
  mirror?: MirrorLink
  sourcePartIds?: string[]
}
export type CustomPart = Part
export type CustomSnapPoint = {
  id: string
  label: string
  pos: Coord
}
export type ParamBindingTargetProp =
  | 'posX'
  | 'posY'
  | 'posZ'
  | 'rotX'
  | 'rotY'
  | 'rotZ'
  | 'visible'
  | `param:${string}`
  | 'partW'
  | 'partH'
  | 'partT'
  | 'allPtsX'
  | 'allPtsY'
  | 'allPtsZ'
  | `pt:${number}:x`
  | `pt:${number}:y`
  | `pt:${number}:z`
export type ParamBinding = {
  id: string
  paramKey: string
  targetKind: 'item' | 'part' | 'snapPoint'
  targetId: string
  targetProp: ParamBindingTargetProp
  mode?: 'set' | 'delta' | 'expr'
  scale?: number
  offset?: number
  expr?: string
  visibleMode?: 'truthy' | 'falsy' | 'equals'
  equalsValue?: number
  min?: number
  max?: number
}
export type CustomObjectDef = {
  id: string
  name: string
  shortDesc?: string
  defaultColor: string
  date: number
  star?: boolean
  items: CustomSubObject[]
  parts: CustomPart[]
  paramDefs: CustomParamDef[]
  bindings: ParamBinding[]
  snapPoints?: CustomSnapPoint[]
  autoJoints?: boolean
  groups?: Project['groups']
  joints?: Project['joints']
  pins?: Project['pins']
  links?: Project['links']
}

export type SceneObject = {
  id: string
  name: string
  category: ObjectCategory
  type: SceneObjectType
  customId?: string
  customMirrorFlip?: [boolean, boolean, boolean]
  pos: Coord
  rot: Coord
  params: Record<string, number>
  color: string
  opacity?: number
  group?: string
  hidden?: boolean
  mirror?: MirrorLink
  sourcePartIds?: string[]
}
export type CornerFeature = {
  id: string
  origin: Coord
  start: number
  count: number
  mode: 'fillet' | 'chamfer' | 'cut'
  value: number
  cap?: boolean
  origKnot?: Knot
  origUp?: Coord
  prevOut?: Coord
  prevSplit?: boolean
  nextIn?: Coord
  nextSplit?: boolean
}
export type Part = Profile & {
  id: string
  name: string
  pts: Coord[]
  knots?: Knot[]
  corners?: CornerFeature[]
  closed?: boolean
  up?: Coord
  group?: string
  hidden?: boolean
  mirror?: MirrorLink
  route?: RouteKind
}
export type ObjectLinkNode = {
  kind: 'object' | 'part'
  id: string
  node: string | number
}
export type ObjectLink = {
  id: string
  a: ObjectLinkNode
  b: ObjectLinkNode
}
export type MeasurementPlane = 'auto' | 'XY' | 'XZ' | 'YZ'
export type MeasurementPin =
  | { id: string; kind: 'item'; itemId: string }
  | { id: string; kind: 'points'; points: [Coord, Coord]; plane?: MeasurementPlane; offset?: number; name?: string }

export type Project = {
  id: string
  name: string
  date: number
  star?: boolean
  parts: Part[]
  objects?: SceneObject[]
  groups: Record<string, string>
  joints?: JointRule[]
  pins?: PinGroup[]
  measurements?: MeasurementPin[]
  links?: ObjectLink[]
  customDefs?: CustomObjectDef[]
}
export type JointRule = {
  ids?: string[]
  mode: 'auto' | 'mitre' | 'butt'
  gap: number
  caps: boolean
}
export const uid = () => crypto.randomUUID()
export const base: Profile = { round: false, w: 30, h: 30, t: 2, color: '#ffbe18' }
export const palette = ['#ffbe18', '#f2543e', '#78b9fa', '#44d0a6', '#a68afc', '#c7d0de', '#57627a']
export const vec = (a: Coord) => new Vector3(...a)
export const xyz = (v: Vector3): Coord => v.toArray()
export const fmt = (n: number, decimals = 1) => Number(n.toFixed(decimals)).toString().replace('.', ',')
export const spec = (p: Profile, decimals = 1) =>
  (p.round ? 'Ø' + fmt(p.w, decimals) : fmt(p.w, decimals) + ' × ' + fmt(p.h, decimals)) + ' × ' + fmt(p.t, decimals)
export const empty = (name: string): Project => ({ id: uid(), date: Date.now(), name, parts: [], groups: {} })
export function bezier(pts: Coord[]) {
  return new CubicBezierCurve3(vec(pts[0]), vec(pts[1]), vec(pts[2]), vec(pts[3]))
}
// Adaptive integration of the speed of a cubic, independent of display tessellation.
export function lengthOf(pts: Coord[]) {
  if (pts.length === 2) return vec(pts[1]).distanceTo(vec(pts[0]))
  const [a, b, c] = pts.slice(1).map((p, i) => vec(p).sub(vec(pts[i])))
  const speed = (t: number) =>
    a
      .clone()
      .multiplyScalar((1 - t) ** 2)
      .addScaledVector(b, 2 * t * (1 - t))
      .addScaledVector(c, t * t)
      .length() * 3
  function sum(
    x: number,
    y: number,
    fx: number,
    fm: number,
    fy: number,
    prev: number,
    depth: number,
  ): number {
    const m = (x + y) / 2,
      l = speed((x + m) / 2),
      r = speed((m + y) / 2)
    const left = ((y - x) * (fx + 4 * l + fm)) / 12,
      right = ((y - x) * (fm + 4 * r + fy)) / 12
    const delta = left + right - prev
    return depth >= 18 || Math.abs(delta) < 1e-8
      ? left + right + delta / 15
      : sum(x, m, fx, l, fm, left, depth + 1) + sum(m, y, fm, r, fy, right, depth + 1)
  }
  return sum(0, 1, speed(0), speed(0.5), speed(1), 0, 0)
}
export const anchors = (p: Part) => (p.knots ? p.pts : [p.pts[0], p.pts.at(-1)!])
export function segments(p: Pick<Part, 'pts' | 'knots' | 'closed'>): Coord[][] {
  const { pts, knots } = p
  if (!knots) return [pts]
  const spans: Coord[][] = []
  for (let i = 0; i < pts.length - (p.closed ? 0 : 1); i++) {
    const j = (i + 1) % pts.length,
      a = pts[i],
      b = pts[j]
    const out = knots[i].out,
      incoming = knots[j].in
    if (!out && !incoming) {
      spans.push([a, b])
      continue
    }
    const first = out ? vec(a).add(vec(out)) : null
    const last = incoming ? vec(b).add(vec(incoming)) : null
    // Give a one-sided span a regular derivative at its corner for CAD sweeps.
    const control = (end: Coord, opposite: Coord, other: Vector3) =>
      vec(end).lerp(other.distanceTo(vec(end)) < 1e-6 ? vec(opposite) : other, 1 / 3)
    spans.push([a, xyz(first ?? control(a, b, last!)), xyz(last ?? control(b, a, first!)), b])
  }
  return spans
}
// Parts are replaced on edit. Reuse integrated lengths across mouse moves.
const lengths = new WeakMap<Part, number>()
export function partLength(p: Part) {
  const cached = lengths.get(p)
  if (cached !== undefined) return cached
  const n = segments(p).reduce((sum, pts) => sum + lengthOf(pts), 0)
  lengths.set(p, n)
  return n
}
export function mapKnots(knots: Knot[] | undefined, f: (v: Vector3) => Vector3) {
  return knots?.map((k) => ({ ...k, in: k.in && xyz(f(vec(k.in))), out: k.out && xyz(f(vec(k.out))) }))
}
export function startTangent(p: Part) {
  return vec(segments(p)[0][1]).sub(vec(p.pts[0])).normalize()
}
export function sideAxes(p: Part, tangent = startTangent(p)) {
  const up = p.up ? vec(p.up) : new Vector3(0, 0, 1)
  if (Math.abs(up.dot(tangent)) > 0.999999) up.set(0, 1, 0)
  if (Math.abs(up.dot(tangent)) > 0.999999) up.set(1, 0, 0)
  const u = up.cross(tangent).normalize()
  return { u, v: tangent.clone().cross(u) }
}
// The stored up vector is the common section reference for the mesh and CAD sweeps.
// Measure roll relative to the default section for this direction of the path.
export function profileAngle(p: Part) {
  const axis = startTangent(p)
  const reference = sideAxes({ ...p, up: undefined }, axis).v
  const current = sideAxes(p, axis).v
  return (Math.atan2(reference.clone().cross(current).dot(axis), reference.dot(current)) * 180) / Math.PI
}
export function rolledUp(p: Part, degrees: number) {
  const axis = startTangent(p)
  return xyz(sideAxes(p, axis).v.applyAxisAngle(axis, ((degrees % 360) * Math.PI) / 180))
}
export function center(parts: Part[]) {
  const mid = new Vector3()
  for (const p of parts) {
    const points = anchors(p)
    for (const a of points) mid.addScaledVector(vec(a), 1 / points.length)
  }
  return mid.divideScalar(parts.length || 1)
}
export function partCenter(parts: Part[]): Vector3 {
  if (!parts.length) return new Vector3(0, 0, 0)
  const box = new Box3()
  for (const p of parts) {
    for (const span of segments(p)) {
      if (span.length === 2) {
        box.expandByPoint(vec(span[0]))
        box.expandByPoint(vec(span[1]))
      } else {
        for (const pt of bezier(span).getPoints(16)) box.expandByPoint(pt)
      }
    }
  }
  return box.isEmpty() ? new Vector3(0, 0, 0) : box.getCenter(new Vector3())
}
export function mirrorGeometry(part: Part, axis: 0 | 1 | 2, origin: Coord) {
  const flipCoord = (c: Coord): Coord => {
    const out: Coord = [...c]
    out[axis] = 2 * origin[axis] - out[axis]
    return out
  }
  const flipVec = (c?: Coord): Coord | undefined => {
    if (!c) return undefined
    const out: Coord = [...c]
    out[axis] = -out[axis]
    return out
  }
  return {
    pts: part.pts.map(flipCoord),
    knots: part.knots?.map((k) => ({
      ...k,
      in: flipVec(k.in),
      out: flipVec(k.out),
      ...(k.cut ? { cut: { ...k.cut } } : {}),
    })),
    corners: part.corners?.map((c) => ({
      ...c,
      origin: flipCoord(c.origin),
      ...(c.origUp ? { origUp: flipVec(c.origUp) } : {}),
      ...(c.prevOut ? { prevOut: flipVec(c.prevOut) } : {}),
      ...(c.nextIn ? { nextIn: flipVec(c.nextIn) } : {}),
      ...(c.origKnot
        ? {
            origKnot: {
              ...c.origKnot,
              in: flipVec(c.origKnot.in),
              out: flipVec(c.origKnot.out),
            },
          }
        : {}),
    })),
    closed: part.closed,
    up: flipVec(part.up),
    round: part.round,
    w: part.w,
    h: part.h,
    t: part.t,
    color: part.color,
  }
}
export function mirrorPart(part: Part, axis: 0 | 1 | 2, origin: Coord): Part | null {
  const geom = mirrorGeometry(part, axis, origin)
  const { pts } = geom
  const sameCoord = (a: Coord, b: Coord) =>
    Math.abs(a[0] - b[0]) < 1e-4 && Math.abs(a[1] - b[1]) < 1e-4 && Math.abs(a[2] - b[2]) < 1e-4
  const n = pts.length
  const coincides = () => {
    if (!part.closed) {
      return (
        pts.every((pt, i) => sameCoord(pt, part.pts[i])) ||
        pts.every((pt, i) => sameCoord(pt, part.pts[n - 1 - i]))
      )
    }
    for (let shift = 0; shift < n; shift++) {
      if (
        pts.every((pt, i) => sameCoord(pt, part.pts[(i + shift) % n])) ||
        pts.every((pt, i) => sameCoord(pt, part.pts[(shift - i + n) % n]))
      )
        return true
    }
    return false
  }
  if (coincides()) return null
  return {
    ...part,
    ...geom,
    id: uid(),
    name: part.name + ' (симм.)',
    mirror: undefined,
  }
}
export function syncMirrors(parts: Part[], editedIds: Set<string>): Part[] {
  const byId = new Map(parts.map((p) => [p.id, p]))
  const updates = new Map<string, Part>()
  const handled = new Set<string>()
  const matchPts = (a: Coord[], b: Coord[]) =>
    a.length === b.length &&
    a.every(
      (pt, i) =>
        Math.abs(pt[0] - b[i][0]) < 1e-3 &&
        Math.abs(pt[1] - b[i][1]) < 1e-3 &&
        Math.abs(pt[2] - b[i][2]) < 1e-3,
    )
  for (const src of parts) {
    if (!src.mirror || !editedIds.has(src.id) || handled.has(src.id)) continue
    const peer = byId.get(src.mirror.peer)
    if (!peer) continue
    handled.add(src.id)
    handled.add(peer.id)
    const { axis, origin } = src.mirror
    if (!editedIds.has(peer.id)) {
      updates.set(peer.id, { ...peer, ...mirrorGeometry(src, axis, origin) })
    } else {
      const expected = mirrorGeometry(src, axis, origin).pts
      if (!matchPts(peer.pts, expected)) {
        const newOrigin: Coord = [...origin]
        newOrigin[axis] = (src.pts[0][axis] + peer.pts[0][axis]) / 2
        if (matchPts(peer.pts, mirrorGeometry(src, axis, newOrigin).pts)) {
          updates.set(src.id, { ...src, mirror: { ...src.mirror, origin: newOrigin } })
          updates.set(peer.id, { ...peer, mirror: { ...peer.mirror!, origin: newOrigin } })
        } else {
          updates.set(src.id, { ...src, mirror: undefined })
          updates.set(peer.id, { ...peer, mirror: undefined })
        }
      }
    }
  }
  return updates.size ? parts.map((p) => updates.get(p.id) ?? p) : parts
}
export function anchorIndices(p: Part): number[] {
  return p.knots ? p.pts.map((_, i) => i) : [0, p.pts.length - 1]
}
export function coincidentNodes(parts: Part[], coord: Coord, tol = 1.0): PinRef[] {
  const refs: PinRef[] = []
  const target = vec(coord)
  for (const p of parts) {
    if (p.hidden) continue
    for (const index of anchorIndices(p)) {
      if (vec(p.pts[index]).distanceTo(target) <= tol) refs.push({ part: p.id, index })
    }
  }
  return refs
}
export function pinAt(pins: PinGroup[] | undefined, partId: string, index: number): PinGroup | undefined {
  return pins?.find((g) => g.nodes.some((n) => n.part === partId && n.index === index))
}
function movePartAnchor(part: Part, index: number, target: Coord): Part {
  const old = part.pts[index]
  const pts = part.pts.map((pt, i) => (i === index ? ([...target] as Coord) : pt))
  if (!part.knots && part.pts.length === 4) {
    const dx = target[0] - old[0],
      dy = target[1] - old[1],
      dz = target[2] - old[2]
    if (index === 0) pts[1] = [pts[1][0] + dx, pts[1][1] + dy, pts[1][2] + dz]
    else if (index === 3) pts[2] = [pts[2][0] + dx, pts[2][1] + dy, pts[2][2] + dz]
  }
  return { ...part, pts }
}
export function bindNodesAt(
  parts: Part[],
  pins: PinGroup[] | undefined,
  partId: string,
  index: number,
  tol = 1.0,
): { parts: Part[]; pins: PinGroup[]; count: number } {
  const targetPart = parts.find((p) => p.id === partId)
  if (!targetPart || index < 0 || index >= targetPart.pts.length)
    return { parts, pins: pins ?? [], count: 0 }
  const targetCoord = targetPart.pts[index]
  const found = coincidentNodes(parts, targetCoord, tol)
  if (found.length < 2) return { parts, pins: pins ?? [], count: found.length }
  const current = pins ?? []
  const isFound = (n: PinRef) => found.some((f) => f.part === n.part && f.index === n.index)
  const touching: PinGroup[] = []
  const untouched: PinGroup[] = []
  for (const g of current) {
    if (g.nodes.some(isFound)) touching.push(g)
    else untouched.push(g)
  }
  const mergedMap = new Map<string, PinRef>()
  for (const g of touching) for (const n of g.nodes) mergedMap.set(n.part + ':' + n.index, n)
  for (const n of found) mergedMap.set(n.part + ':' + n.index, n)
  const merged = [...mergedMap.values()]
  let nextParts = parts
  for (const ref of merged) {
    nextParts = nextParts.map((p) => (p.id === ref.part ? movePartAnchor(p, ref.index, targetCoord) : p))
  }
  return {
    parts: nextParts,
    pins: [...untouched, { id: uid(), nodes: merged }],
    count: merged.length,
  }
}
export function unbindPins(
  pins: PinGroup[] | undefined,
  partIds: Set<string>,
  singleNode?: PinRef,
): PinGroup[] {
  if (!pins?.length) return []
  return pins
    .map((g) => ({
      ...g,
      nodes: g.nodes.filter((n) =>
        singleNode ? !(n.part === singleNode.part && n.index === singleNode.index) : !partIds.has(n.part),
      ),
    }))
    .filter((g) => g.nodes.length >= 2)
}
export function sanitizePins(parts: Part[], pins: PinGroup[] | undefined): PinGroup[] {
  if (!pins?.length) return []
  const byId = new Map(parts.map((p) => [p.id, p]))
  return pins
    .map((g) => {
      const seen = new Set<string>()
      const nodes: PinRef[] = []
      for (const n of g.nodes) {
        const part = byId.get(n.part)
        if (!part || !anchorIndices(part).includes(n.index)) continue
        const key = n.part + ':' + n.index
        if (seen.has(key)) continue
        seen.add(key)
        nodes.push(n)
      }
      return { ...g, nodes }
    })
    .filter((g) => g.nodes.length >= 2)
}
export function syncPins(
  parts: Part[],
  prevParts: Part[],
  pins: PinGroup[] | undefined,
  editedIds: Set<string>,
): { parts: Part[]; changed: Set<string> } {
  const changed = new Set<string>()
  if (!pins?.length) return { parts, changed }
  const prevById = new Map(prevParts.map((p) => [p.id, p]))
  const updates = new Map<string, Part>()
  for (const p of parts) {
    if (!editedIds.has(p.id)) continue
    const prev = prevById.get(p.id)
    if (!prev) continue
    for (const idx of anchorIndices(p)) {
      const oldC = prev.pts[idx],
        newC = p.pts[idx]
      if (!oldC || !newC) continue
      if (Math.hypot(newC[0] - oldC[0], newC[1] - oldC[1], newC[2] - oldC[2]) <= 1e-6) continue
      const group = pinAt(pins, p.id, idx)
      if (!group) continue
      for (const ref of group.nodes) {
        if (editedIds.has(ref.part)) continue
        const cur = updates.get(ref.part) ?? parts.find((x) => x.id === ref.part)
        if (!cur || ref.index >= cur.pts.length) continue
        updates.set(ref.part, movePartAnchor(cur, ref.index, newC))
        changed.add(ref.part)
      }
    }
  }
  return {
    parts: updates.size ? parts.map((p) => updates.get(p.id) ?? p) : parts,
    changed,
  }
}
export function syncAll(
  parts: Part[],
  prevParts: Part[],
  pins: PinGroup[] | undefined,
  editedIds: Set<string>,
): Part[] {
  const p1 = syncPins(parts, prevParts, pins, editedIds)
  const afterMirror = syncMirrors(p1.parts, new Set([...editedIds, ...p1.changed]))
  const mirroredIds = new Set<string>()
  afterMirror.forEach((p, i) => {
    if (p !== p1.parts[i]) mirroredIds.add(p.id)
  })
  if (!mirroredIds.size) return afterMirror
  return syncPins(afterMirror, p1.parts, pins, mirroredIds).parts
}
export function transform(
  parts: Part[],
  ids: Set<string>,
  offset: Vector3,
  axis?: Vector3,
  degrees = 0,
  point: number | Set<number> = -1,
  split = false,
) {
  const isSet = point instanceof Set
  const selectedParts = parts.filter((p) => ids.has(p.id))
  const pivot = (() => {
    if (isSet && point.size > 0 && selectedParts.length) {
      const mid = new Vector3()
      let count = 0
      for (const p of selectedParts) {
        for (const i of point) {
          if (i >= 0 && i < p.pts.length) {
            mid.add(vec(p.pts[i]))
            count++
          }
        }
      }
      if (count > 0) return mid.divideScalar(count)
    }
    return center(selectedParts)
  })()
  const q = axis ? new Quaternion().setFromAxisAngle(axis, (degrees * Math.PI) / 180) : null
  const hasPt = (i: number) => (isSet ? point.has(i) : point < 0 || i === point)
  const isWholePart = !isSet && point < 0
  return parts.map((p) =>
    !ids.has(p.id)
      ? p
      : {
          ...p,
          up: q && isWholePart ? xyz(sideAxes(p).v.applyQuaternion(q)) : p.up,
          knots: q
            ? isWholePart
              ? mapKnots(p.knots, (v) => v.applyQuaternion(q))
              : p.knots?.map((k, i) =>
                  hasPt(i)
                    ? {
                        ...k,
                        in: k.in && xyz(vec(k.in).applyQuaternion(q)),
                        out: k.out && xyz(vec(k.out).applyQuaternion(q)),
                      }
                    : k,
                )
            : !isSet && point >= p.pts.length
              ? moveHandle(p, point, offset, split)
              : p.knots,
          pts: p.pts.map((a, i) =>
            !hasPt(i)
              ? a
              : xyz(q ? vec(a).sub(pivot).applyQuaternion(q).add(pivot) : vec(a).add(offset)),
          ),
          corners: p.corners
            ?.map((c) => {
              if (isWholePart) {
                const mapV = (v?: Coord) => (v && q ? xyz(vec(v).applyQuaternion(q)) : v)
                return {
                  ...c,
                  origin: xyz(q ? vec(c.origin).sub(pivot).applyQuaternion(q).add(pivot) : vec(c.origin).add(offset)),
                  ...(c.origUp ? { origUp: mapV(c.origUp) } : {}),
                  ...(c.prevOut ? { prevOut: mapV(c.prevOut) } : {}),
                  ...(c.nextIn ? { nextIn: mapV(c.nextIn) } : {}),
                  ...(c.origKnot
                    ? {
                        origKnot: {
                          ...c.origKnot,
                          ...(c.origKnot.in ? { in: mapV(c.origKnot.in) } : {}),
                          ...(c.origKnot.out ? { out: mapV(c.origKnot.out) } : {}),
                        },
                      }
                    : {}),
                }
              }
              const overlaps = (() => {
                for (let idx = c.start; idx < c.start + c.count; idx++) {
                  if (idx < p.pts.length && hasPt(idx)) return true
                }
                return false
              })()
              if (overlaps) {
                if (c.mode === 'cut' && c.count === 1) {
                  return {
                    ...c,
                    origin: xyz(
                      q ? vec(c.origin).sub(pivot).applyQuaternion(q).add(pivot) : vec(c.origin).add(offset),
                    ),
                  }
                }
                return null
              }
              return c
            })
            .filter((c): c is CornerFeature => c !== null),
        },
  )
}
export function validProfile(p: Profile) {
  return (
    [p.w, p.h, p.t].every((n) => Number.isFinite(n) && n > 0 && n <= 100000) &&
    2 * p.t < (p.round ? p.w : Math.min(p.w, p.h))
  )
}
export function validPart(p: Part) {
  const coord = (pt: Coord) =>
    Array.isArray(pt) && pt.length === 3 && pt.every((n) => Number.isFinite(n) && Math.abs(n) <= 1e7)
  return (
    typeof p.name === 'string' &&
    typeof p.id === 'string' &&
    typeof p.round === 'boolean' &&
    /^#[a-f0-9]{6}$/i.test(p.color) &&
    (p.route === undefined || ROUTE_KINDS.includes(p.route)) &&
    (!p.group || typeof p.group === 'string') &&
    (!p.up || coord(p.up)) &&
    (!p.mirror ||
      (typeof p.mirror === 'object' &&
        typeof p.mirror.peer === 'string' &&
        [0, 1, 2].includes(p.mirror.axis) &&
        coord(p.mirror.origin))) &&
    validProfile(p) &&
    Array.isArray(p.pts) &&
    p.pts.every(coord) &&
    (p.knots !== undefined
      ? Array.isArray(p.knots) &&
        p.knots.length === p.pts.length &&
        p.pts.length >= (p.closed ? 3 : 2) &&
        p.knots.every(
          (k) =>
            k &&
            typeof k === 'object' &&
            [k.in, k.out].every((h) => h === undefined || (coord(h) && vec(h).length() > 1e-6)) &&
            (k.cut === undefined ||
              (typeof k.cut === 'object' &&
                k.cut !== null &&
                typeof k.cut.depth === 'number' &&
                Number.isFinite(k.cut.depth) &&
                k.cut.depth > 0 &&
                k.cut.depth <= 1e5 &&
                (k.cut.cap === undefined || typeof k.cut.cap === 'boolean'))),
        ) &&
        segments(p).every((s) => vec(s[0]).distanceTo(vec(s.at(-1)!)) > 1e-6)
      : !p.closed &&
        [2, 4].includes(p.pts.length) &&
        vec(p.pts[0]).distanceTo(vec(p.pts.at(-1)!)) > 1e-6 &&
        (p.pts.length === 2 ||
          (vec(p.pts[0]).distanceTo(vec(p.pts[1])) > 1e-6 && vec(p.pts[2]).distanceTo(vec(p.pts[3])) > 1e-6))) &&
    (p.corners === undefined ||
      (Array.isArray(p.corners) &&
        p.corners.every(
          (c) =>
            c &&
            typeof c === 'object' &&
            typeof c.id === 'string' &&
            coord(c.origin) &&
            Number.isInteger(c.start) &&
            c.start >= 0 &&
            Number.isInteger(c.count) &&
            c.count >= 1 &&
            c.start + c.count <= p.pts.length &&
            (c.mode === 'fillet' || c.mode === 'chamfer' || c.mode === 'cut') &&
            typeof c.value === 'number' &&
            Number.isFinite(c.value) &&
            c.value > 0 &&
            (!c.origUp || coord(c.origUp)) &&
            (!c.prevOut || coord(c.prevOut)) &&
            (!c.nextIn || coord(c.nextIn)),
        )))
  )
}
export function controls(p: Pick<Part, 'pts' | 'knots' | 'closed'>) {
  const result = p.pts.map((a, i) => ({ point: vec(a), index: i, anchor: i }))
  p.knots?.forEach((k, i) => {
    for (const [j, h] of [k.in, k.out].entries()) {
      if (h && (p.closed || (j === 0 ? i > 0 : i < p.pts.length - 1)))
        result.push({ point: vec(p.pts[i]).add(vec(h)), index: p.pts.length + 2 * i + j, anchor: i })
    }
  })
  return result
}
export function moveHandle(p: Part, index: number, offset: Vector3, split: boolean) {
  const i = Math.floor((index - p.pts.length) / 2)
  const side = (index - p.pts.length) % 2 ? 'out' : 'in',
    opp = side === 'in' ? 'out' : 'in'
  return p.knots?.map((k, j) => {
    if (i !== j || !k[side]) return k
    const d = vec(k[side]).add(offset)
    const linked = !split && !k.split && k[opp]
    if (d.length() < 1e-6) return linked ? {} : { ...k, [side]: undefined }
    return { ...k, [side]: xyz(d), [opp]: linked ? xyz(d.clone().negate()) : k[opp], split: split || k.split }
  })
}
export function validSceneObject(o: SceneObject): boolean {
  const coord = (pt: Coord, limit = 1e7) =>
    Array.isArray(pt) && pt.length === 3 && pt.every((n) => Number.isFinite(n) && Math.abs(n) <= limit)
  return (
    Boolean(o) &&
    typeof o === 'object' &&
    typeof o.id === 'string' &&
    typeof o.name === 'string' &&
    (o.category === 'primitive' || o.category === 'object' || o.category === 'custom') &&
    ALL_OBJECT_TYPES.includes(o.type) &&
    (o.type !== 'custom' || (o.category === 'custom' && typeof o.customId === 'string' && o.customId.length > 0)) &&
    (o.customMirrorFlip === undefined ||
      (Array.isArray(o.customMirrorFlip) &&
        o.customMirrorFlip.length === 3 &&
        o.customMirrorFlip.every((b) => typeof b === 'boolean'))) &&
    coord(o.pos, 1e7) &&
    coord(o.rot, 1e6) &&
    typeof o.color === 'string' &&
    /^#[a-f0-9]{6}$/i.test(o.color) &&
    (o.opacity === undefined || (Number.isFinite(o.opacity) && o.opacity >= 0.05 && o.opacity <= 1)) &&
    (!o.group || typeof o.group === 'string') &&
    (!o.mirror ||
      (typeof o.mirror === 'object' &&
        typeof o.mirror.peer === 'string' &&
        [0, 1, 2].includes(o.mirror.axis) &&
        coord(o.mirror.origin))) &&
    (o.sourcePartIds === undefined ||
      (Array.isArray(o.sourcePartIds) && o.sourcePartIds.every((id) => typeof id === 'string'))) &&
    Boolean(o.params) &&
    typeof o.params === 'object' &&
    !Array.isArray(o.params) &&
    Object.values(o.params).every((v) => typeof v === 'number' && Number.isFinite(v))
  )
}
export function parseProject(json: string): Project {
  const p = JSON.parse(json) as Project
  if (!validProject(p)) throw Error('Файл проекта повреждён')
  return { ...p, id: uid(), date: Date.now(), star: false }
}
export function validProject(p: Project): boolean {
  if (!p || !Array.isArray(p.parts) || (p.objects !== undefined && !Array.isArray(p.objects))) return false
  const objs = p?.objects ?? []
  const allIds = [...p.parts.map((part) => part?.id), ...objs.map((o) => o?.id)]
  return !(
    typeof p.name !== 'string' ||
    !p.groups ||
    Array.isArray(p.groups) ||
    typeof p.groups !== 'object' ||
    Object.values(p.groups).some((n) => typeof n !== 'string') ||
    !Array.isArray(p.parts) ||
    !p.parts.every((part) => part && validPart(part)) ||
    !objs.every((obj) => obj && validSceneObject(obj)) ||
    (p.joints !== undefined &&
      (!Array.isArray(p.joints) ||
        !p.joints.every(
          (r) =>
            r &&
            ['auto', 'mitre', 'butt'].includes(r.mode) &&
            typeof r.caps === 'boolean' &&
            Number.isFinite(r.gap) &&
            r.gap >= 0 &&
            r.gap <= 100 &&
            (!r.ids || (Array.isArray(r.ids) && r.ids.every((id) => typeof id === 'string'))),
        ))) ||
    new Set(allIds).size !== allIds.length ||
    (p.measurements !== undefined &&
      (!Array.isArray(p.measurements) ||
        !p.measurements.every((m) =>
          m && typeof m.id === 'string' &&
          (m.kind === 'item'
            ? allIds.includes(m.itemId)
            : m.kind === 'points' && Array.isArray(m.points) && m.points.length === 2 &&
              m.points.every((pt) => Array.isArray(pt) && pt.length === 3 && pt.every(Number.isFinite)) &&
              (m.plane === undefined || m.plane === 'auto' || m.plane === 'XY' || m.plane === 'XZ' || m.plane === 'YZ') &&
              (m.offset === undefined || Number.isFinite(m.offset)) &&
              (m.name === undefined || typeof m.name === 'string')
          ),
        ) ||
        new Set(p.measurements.map((m) => m.id)).size !== p.measurements.length)) ||
    p.parts.some((part) => part.group && !Object.hasOwn(p.groups, part.group)) ||
    objs.some((o) => o.group && !Object.hasOwn(p.groups, o.group)) ||
    p.parts.some(
      (part) =>
        part.mirror &&
        (part.mirror.peer === part.id || !p.parts.some((other) => other.id === part.mirror!.peer)),
    ) ||
    objs.some(
      (o) => o.mirror && (o.mirror.peer === o.id || !objs.some((other) => other.id === o.mirror!.peer)),
    ) ||
    objs.some(
      (o) => o.sourcePartIds && o.sourcePartIds.some((pid) => !p.parts.some((part) => part.id === pid)),
    ) ||
    (p.pins !== undefined &&
      (!Array.isArray(p.pins) ||
        !p.pins.every(
          (g) =>
            g &&
            typeof g.id === 'string' &&
            Array.isArray(g.nodes) &&
            g.nodes.every(
              (n) =>
                n &&
                typeof n.part === 'string' &&
                Number.isInteger(n.index) &&
                p.parts.some((part) => part.id === n.part && anchorIndices(part).includes(n.index)),
            ),
        ))) ||
    (p.links !== undefined &&
      (!Array.isArray(p.links) ||
        !p.links.every((l) => {
          const validEnd = (end: ObjectLinkNode | undefined) => {
            if (!end || typeof end !== 'object' || typeof end.id !== 'string') return false
            if (end.kind === 'object') {
              return typeof end.node === 'string' && objs.some((o) => o.id === end.id)
            }
            if (end.kind === 'part') {
              return (
                (end.node === 'mid' && p.parts.some((part) => part.id === end.id && part.pts.length >= 2)) ||
                (Number.isInteger(end.node) &&
                  p.parts.some((part) => part.id === end.id && anchorIndices(part).includes(end.node as number)))
              )
            }
            return false
          }
          return (
            Boolean(l) &&
            typeof l === 'object' &&
            typeof l.id === 'string' &&
            validEnd(l.a) &&
            validEnd(l.b) &&
            !(l.a.kind === l.b.kind && l.a.id === l.b.id)
          )
        })))
  )
}
export const download = (blob: Blob, name: string) => {
  const a = document.createElement('a')
  a.download = name
  a.href = URL.createObjectURL(blob)
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
export const backup = (p: Project, customDefs?: CustomObjectDef[]) => {
  const usedIds = new Set(
    (p.objects ?? []).filter((o) => o.type === 'custom' && o.customId).map((o) => o.customId!),
  )
  const embedded = customDefs?.filter((d) => usedIds.has(d.id))
  const payload: Project = embedded?.length ? { ...p, customDefs: embedded } : p
  return download(new Blob([JSON.stringify(payload)], { type: 'application/json' }), p.name + '.kart.json')
}
