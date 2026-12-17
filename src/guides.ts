import { Vector2, Vector3, LineCurve3 } from 'three'
import { anchors, bezier, segments, vec, type CustomSnapPoint, type Part, type SceneObject } from './model'
import { objectSnapPoints } from './sceneObjects'

// Cache model-space samples. Only the projection changes when the camera moves.
function buildGuides(part: Part) {
  return {
    points: anchors(part).map(vec),
    spans: segments(part).map((pts) => {
      const curve = pts.length === 2 ? new LineCurve3(vec(pts[0]), vec(pts[1])) : bezier(pts)
      return { curve, samples: curve.getPoints(pts.length === 2 ? 1 : 64) }
    }),
  }
}
const cache = new WeakMap<Part, ReturnType<typeof buildGuides>>()
function guides(part: Part) {
  let data = cache.get(part)
  if (!data) {
    data = buildGuides(part)
    cache.set(part, data)
  }
  return data
}

type ProjectPoint = (p: Vector3) => Vector2
type Hit = { point: Vector3; id: string; label: string }
export function findGuide(
  parts: Part[],
  project: ProjectPoint,
  cursor: Vector2,
  ignore?: string,
  objects: SceneObject[] = [],
  constructionPoints: CustomSnapPoint[] = [],
): Hit | undefined {
  const visible = parts.filter((p) => !p.hidden && p.id !== ignore)
  let best: Hit | undefined,
    distance = 12 ** 2
  for (const part of visible) {
    for (const point of guides(part).points) {
      const d = project(point).distanceToSquared(cursor)
      if (d < distance) {
        best = { point, id: part.id, label: 'Узел' }
        distance = d
      }
    }
  }
  for (const anchor of constructionPoints) {
    const point = vec(anchor.pos)
    const d = project(point).distanceToSquared(cursor)
    if (d < distance) {
      best = { point, id: anchor.id, label: anchor.label }
      distance = d
    }
  }
  if (best) return best
  distance = 10 ** 2
  for (const part of visible) {
    for (const { curve, samples } of guides(part).spans) {
      if (samples.length !== 2) continue
      const middle = curve.getPoint(0.5),
        d = project(middle).distanceToSquared(cursor)
      if (d < distance) {
        best = { point: middle, id: part.id, label: 'Середина' }
        distance = d
      }
    }
  }
  if (best) return best
  distance = 11 ** 2
  for (const obj of objects) {
    if (obj.hidden || obj.id === ignore) continue
    for (const { point, label } of objectSnapPoints(obj, parts)) {
      const d = project(point).distanceToSquared(cursor)
      if (d < distance) {
        best = { point, id: obj.id, label }
        distance = d
      }
    }
  }
  if (best) return best
  distance = 9 ** 2
  for (const part of visible) {
    for (const { curve, samples } of guides(part).spans) {
      const n = samples.length - 1
      let a = project(samples[0]),
        min = Infinity,
        t = 0
      for (let i = 0; i < n; i++) {
        const b = project(samples[i + 1]),
          ab = b.clone().sub(a)
        const f = Math.max(0, Math.min(1, cursor.clone().sub(a).dot(ab) / (ab.lengthSq() || 1)))
        const d = a.addScaledVector(ab, f).distanceToSquared(cursor)
        if (d < min) {
          min = d
          t = (i + f) / n
        }
        a = b
      }
      if (min > 14 ** 2) continue
      // Refine on the original cubic to keep the result on its 3D centreline.
      if (n > 1) {
        const dist = (u: number) => project(curve.getPoint(u)).distanceToSquared(cursor)
        let l = Math.max(0, t - 1 / n),
          r = Math.min(1, t + 1 / n)
        for (let i = 0; i < 48; i++) {
          const x = (l * 2 + r) / 3,
            y = (l + r * 2) / 3
          if (dist(x) < dist(y)) r = y
          else l = x
        }
        t = (l + r) / 2
      }
      const point = curve.getPoint(t),
        d = project(point).distanceToSquared(cursor)
      if (d < distance) {
        best = { point, id: part.id, label: 'На линии' }
        distance = d
      }
    }
  }
  return best
}

export function paintGuides(
  canvas: HTMLCanvasElement,
  parts: Part[],
  selected: Set<string>,
  project: ProjectPoint,
) {
  const ctx = canvas.getContext('2d')!
  const scale = Math.min(window.devicePixelRatio, 2)
  const width = canvas.clientWidth,
    height = canvas.clientHeight
  if (!width || !height) return
  if (canvas.width !== Math.round(width * scale) || canvas.height !== Math.round(height * scale)) {
    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(height * scale)
  }
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.clearRect(0, 0, width, height)
  ctx.lineJoin = 'round'
  const nodes = new Map<string, { pos: Vector2; shared: boolean; active: boolean }>()
  const paths = [new Path2D(), new Path2D()]
  for (const part of parts) {
    const active = selected.has(part.id),
      path = paths[Number(active)]
    const { spans, points } = guides(part)
    for (const { curve, samples } of spans) {
      const a = project(samples[0]),
        b = project(samples.at(-1)!)
      path.moveTo(a.x, a.y)
      if ('v3' in curve) {
        const c = project(curve.v1),
          d = project(curve.v2)
        path.bezierCurveTo(c.x, c.y, d.x, d.y, b.x, b.y)
      } else path.lineTo(b.x, b.y)
    }
    for (const point of points) {
      const key = point
        .toArray()
        .map((n) => Math.round(n * 1e6))
        .join(',')
      const node = nodes.get(key)
      if (node) {
        node.shared = true
        node.active ||= active
      } else nodes.set(key, { pos: project(point), shared: false, active })
    }
  }
  paths.forEach((path, i) => {
    ctx.strokeStyle = '#061521d9'
    ctx.lineWidth = i ? 4 : 3.5
    ctx.stroke(path)
    ctx.strokeStyle = i ? '#ffcd42' : '#72defb'
    ctx.lineWidth = i ? 2.4 : 1.55
    ctx.stroke(path)
  })
  for (const { pos, shared, active } of nodes.values()) {
    if (active && selected.size === 1 && !shared) continue // keep the editable markers exposed
    ctx.beginPath()
    ctx.arc(pos.x, pos.y, shared ? 4 : 3.6, 0, Math.PI * 2)
    ctx.fillStyle = shared ? '#59efb4' : active ? '#ffcd42' : '#f0fcff'
    ctx.strokeStyle = '#081928'
    ctx.lineWidth = 1.6
    ctx.fill()
    ctx.stroke()
  }
}
