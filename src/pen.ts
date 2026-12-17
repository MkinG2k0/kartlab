import { anchors, segments, vec, xyz, type Coord, type Knot, type Part, type Path } from './model'

export function mirrored(delta: Coord): Knot {
  return { in: xyz(vec(delta).negate()), out: delta }
}
export function smoothKnot(p: Part, i: number): Knot {
  const pts = p.pts,
    n = pts.length,
    o = vec(pts[i])
  const a = i || p.closed ? vec(pts[(i + n - 1) % n]) : undefined
  const b = i < n - 1 || p.closed ? vec(pts[(i + 1) % n]) : undefined
  const dir = (b ?? o).clone().sub(a ?? o)
  const length = Math.min(a?.distanceTo(o) ?? Infinity, b?.distanceTo(o) ?? Infinity)
  if (dir.length() < 1e-6) return {}
  return mirrored(xyz(dir.setLength(length / 3)))
}
export const near = (a: Coord, b: Coord) => vec(a).distanceTo(vec(b)) < 1e-6
// Subdivide the exact cubic by de Casteljau, leaving its shape untouched.
export function insertKnot(part: Part, i: number): Path {
  const span = segments(part)[i]
  const pts = part.pts.slice(),
    knots = part.knots!.slice(),
    j = (i + 1) % pts.length
  const mid = (a: Coord, b: Coord) => xyz(vec(a).lerp(vec(b), 0.5))
  const delta = (to: Coord, from: Coord) => xyz(vec(to).sub(vec(from)))
  if (span.length === 2) {
    pts.splice(i + 1, 0, mid(span[0], span[1]))
    knots.splice(i + 1, 0, {})
  } else {
    const [a, b, c, d] = span,
      ab = mid(a, b),
      bc = mid(b, c),
      cd = mid(c, d)
    const left = mid(ab, bc),
      right = mid(bc, cd),
      point = mid(left, right)
    knots[i] = { ...knots[i], out: delta(ab, a), split: true }
    knots[j] = { ...knots[j], in: delta(cd, d), split: true }
    pts.splice(i + 1, 0, point)
    knots.splice(i + 1, 0, { in: delta(left, point), out: delta(right, point) })
  }
  return { pts, knots, closed: part.closed }
}
export function toPath(p: Part): Path {
  if (p.knots) return { pts: p.pts, knots: p.knots, closed: p.closed }
  const [a, b] = anchors(p)
  return {
    pts: [a, b],
    knots:
      p.pts.length === 2
        ? [{}, {}]
        : [{ out: xyz(vec(p.pts[1]).sub(vec(a))) }, { in: xyz(vec(p.pts[2]).sub(vec(b))) }],
  }
}
export function reversePath(path: Path): Path {
  return {
    ...path,
    pts: [...path.pts].reverse(),
    knots: [...path.knots].reverse().map((k) => ({
      ...(k.out ? { in: k.out } : {}),
      ...(k.in ? { out: k.in } : {}),
      ...(k.split ? { split: true } : {}),
    })),
  }
}
function reverse(path: Path) {
  const rev = reversePath(path)
  path.pts = rev.pts
  path.knots = rev.knots
}
function junction(left: Knot, right: Knot): Knot {
  return { in: left.in, out: right.out, split: true }
}
export function openPathAt(part: Part, index: number): Path {
  if (!part.closed || !part.knots) throw Error('Выберите замкнутый контур.')
  const n = part.pts.length
  const idx = ((index % n) + n) % n
  const pts: Coord[] = []
  const knots: Knot[] = []
  for (let k = 0; k < n; k++) {
    const src = (idx + k) % n
    pts.push(part.pts[src])
    knots.push({ ...part.knots[src] })
  }
  pts.push(part.pts[idx])
  const at = part.knots[idx]
  knots[0] = at.out ? { out: at.out } : {}
  knots.push(at.in ? { in: at.in } : {})
  return { pts, knots, closed: false }
}
export function splitPathAt(part: Part, index: number): [Path, Path] {
  if (part.closed || !part.knots) throw Error('Выберите открытый контур.')
  if (index <= 0 || index >= part.pts.length - 1) throw Error('Выберите внутренний узел для разделения.')
  const at = part.knots[index]
  const left: Path = {
    pts: part.pts.slice(0, index + 1),
    knots: [...part.knots.slice(0, index), at.in ? { in: at.in } : {}],
    closed: false,
  }
  const right: Path = {
    pts: part.pts.slice(index),
    knots: [at.out ? { out: at.out } : {}, ...part.knots.slice(index + 1)],
    closed: false,
  }
  return [left, right]
}
export function closePath(part: Part): Path {
  if (!part.knots) throw Error('Преобразуйте деталь в контур.')
  if (part.pts.length >= 4 && near(part.pts[0], part.pts.at(-1)!)) {
    const pts = part.pts.slice(0, -1)
    const knots = part.knots.slice(0, -1)
    knots[0] = junction(part.knots.at(-1)!, part.knots[0])
    return { pts, knots, closed: true }
  }
  return { pts: part.pts, knots: part.knots, closed: true }
}
// Consume a chain in either direction, irrespective of selection order.
export function joinParts(parts: Part[]): Path {
  const first = parts[0]
  if (parts.some((p) => p.closed || p.hidden)) throw Error('Выберите открытые видимые линии.')
  if (
    parts.some(
      (p) => p.round !== first.round || p.t !== first.t || p.w !== first.w || (!p.round && p.h !== first.h),
    )
  )
    throw Error('Для соединения задайте одинаковое сечение всем деталям.')
  const pool = parts.map((p) => {
    const path = toPath(p)
    return { pts: path.pts.slice(), knots: path.knots.slice() }
  })
  const ends = pool.flatMap((p) => [p.pts[0], p.pts.at(-1)!])
  if (ends.some((a) => ends.filter((b) => near(a, b)).length > 2))
    throw Error('В цепочке есть развилка. Выберите один путь.')
  const main = pool.shift()!
  while (pool.length) {
    const findNext = () =>
      pool.findIndex((p) => near(main.pts.at(-1)!, p.pts[0]) || near(main.pts.at(-1)!, p.pts.at(-1)!))
    let i = findNext()
    if (i < 0) {
      reverse(main)
      i = findNext()
    }
    if (i < 0) throw Error('Концы соседних линий должны совпадать.')
    const next = pool.splice(i, 1)[0]
    if (!near(main.pts.at(-1)!, next.pts[0])) reverse(next)
    main.knots.push(junction(main.knots.pop()!, next.knots[0]), ...next.knots.slice(1))
    main.pts.push(...next.pts.slice(1))
  }
  const closed = near(main.pts[0], main.pts.at(-1)!)
  if (closed) {
    main.pts.pop()
    main.knots[0] = junction(main.knots.pop()!, main.knots[0])
    if (main.pts.length < 3) throw Error('Для контура нужны три узла.')
  }
  return { ...main, closed }
}
export function simplifyCollinearPath(path: Path): Path {
  const pts = path.pts.slice()
  const knots = path.knots.slice()
  const cosTol = Math.cos((0.5 * Math.PI) / 180)
  const minPts = path.closed ? 3 : 2
  let changed = true
  while (changed && pts.length > minPts) {
    changed = false
    const n = pts.length
    const start = path.closed ? 0 : 1
    const end = path.closed ? n : n - 1
    for (let i = start; i < end; i++) {
      const prev = (i - 1 + n) % n
      const next = (i + 1) % n
      const k = knots[i],
        kp = knots[prev],
        kn = knots[next]
      if (k.in || k.out || kp.out || kn.in) continue
      const d1 = vec(pts[i]).sub(vec(pts[prev]))
      const d2 = vec(pts[next]).sub(vec(pts[i]))
      if (d1.length() < 1e-6 || d2.length() < 1e-6) continue
      if (d1.normalize().dot(d2.normalize()) >= cosTol) {
        pts.splice(i, 1)
        knots.splice(i, 1)
        changed = true
        break
      }
    }
  }
  return { pts, knots, closed: path.closed }
}
