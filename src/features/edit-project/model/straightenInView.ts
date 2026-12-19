import { segments, type Coord, type Part } from '@/entities/project'
import { normal, type Plane } from '@/shared/lib/viewport'

/** In an orthographic view change only the slope coordinate. The run coordinate
 * and the depth are held fixed, so the adjacent projection stays identical. */
export function straightenInView(part: Part, start: number, end: number, plane: Plane) {
  const a = part.pts[start], b = part.pts[end]
  const depth = normal(plane)
  const [u,v] = ([0,1,2] as const).filter((axis) => axis !== depth)
  const run = Math.abs(b[u]-a[u]) >= Math.abs(b[v]-a[v]) ? u : v
  const rise = run === u ? v : u
  const delta = b[run]-a[run]
  if (Math.abs(delta) < 1e-4) throw Error('Опорные узлы совпадают в виде '+plane+'. Выберите другой вид.')
  const time = (point: Coord) => (point[run]-a[run])/delta
  const points = part.pts.slice(start,end+1)
  if (points.some((point,i) => i>0 && time(point) <= time(points[i-1])+1e-8)) {
    throw Error('В этом виде узлы идут назад по выбранному участку. Выберите другой вид или выпрямите в 3D.')
  }
  const corrected = (point: Coord): Coord => {
    const next: Coord = [...point]
    next[rise] = a[rise]+(b[rise]-a[rise])*time(point)
    return Math.abs(next[rise]-point[rise]) <= 1e-6 ? point : next
  }
  const projected = points.map((point,i) => i===0 || i===points.length-1 ? point : corrected(point))
  const knots = part.knots!.slice()
  if (knots.some((k,i) => (i>=start && i<end && k.out) || (i>start && i<=end && k.in))) {
    // Adjust only the active coordinate of actual cubic control points. If
    // a handle was implicit, materialize it to preserve the other projection.
    const allSpans = segments(part)
    for (let i=start; i<end; i++) {
      const curve = allSpans[i]
      if (curve.length !== 4) continue
      const adjust = (j: number, name: 'in' | 'out', control: Coord) => {
        const point = projected[j-start]
        const target = corrected(control)
        const offset = target.map((value,axis) => value-point[axis]) as Coord
        const current = knots[j][name]
        if (!current || offset.some((value,axis) => Math.abs(value-current[axis]) > 1e-6)) {
          knots[j] = { ...knots[j], [name]:offset }
        }
      }
      adjust(i,'out',curve[1])
      adjust(i+1,'in',curve[2])
    }
  }
  return { projected, knots }
}
