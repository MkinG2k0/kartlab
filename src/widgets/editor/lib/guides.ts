import {
  Box3,
  BufferGeometry,
  EdgesGeometry,
  LineCurve3,
  Matrix3,
  Mesh,
  Object3D,
  Raycaster,
  Vector2,
  Vector3,
} from 'three'
import { anchors, bezier, segments, vec, type CustomSnapPoint, type Part, type SceneObject } from '@/entities/project'
import { objectSnapPoints } from '@/entities/project/catalog'
import { meshPartIdAtPoint } from './scenePicking'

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

type EdgeSnapData = {
  edges: Float32Array
  corners: Float32Array
}

const edgeSnapCache = new WeakMap<BufferGeometry, EdgeSnapData>()

function getEdgeSnapData(geom: BufferGeometry): EdgeSnapData {
  const cached = edgeSnapCache.get(geom)
  if (cached) return cached

  const edgesGeo = new EdgesGeometry(geom, 24)
  const posAttr = edgesGeo.getAttribute('position')
  const edges = posAttr ? new Float32Array(posAttr.array as ArrayLike<number>) : new Float32Array(0)
  edgesGeo.dispose()

  const verts = new Map<string, { pos: [number, number, number]; dirs: Vector3[] }>()
  const addVert = (x: number, y: number, z: number, dir: Vector3) => {
    const key = `${Math.round(x * 1000)},${Math.round(y * 1000)},${Math.round(z * 1000)}`
    let entry = verts.get(key)
    if (!entry) {
      entry = { pos: [x, y, z], dirs: [] }
      verts.set(key, entry)
    }
    entry.dirs.push(dir)
  }

  for (let i = 0; i + 5 < edges.length; i += 6) {
    const ax = edges[i], ay = edges[i + 1], az = edges[i + 2]
    const bx = edges[i + 3], by = edges[i + 4], bz = edges[i + 5]
    const dir = new Vector3(bx - ax, by - ay, bz - az)
    if (dir.lengthSq() < 1e-10) continue
    dir.normalize()
    addVert(ax, ay, az, dir)
    addVert(bx, by, bz, dir.clone().negate())
  }

  const cornerList: number[] = []
  for (const { pos, dirs } of verts.values()) {
    if (!dirs.length) continue
    if (dirs.length !== 2 || dirs[0].dot(dirs[1]) > -0.94) {
      cornerList.push(pos[0], pos[1], pos[2])
    }
  }

  const data: EdgeSnapData = { edges, corners: new Float32Array(cornerList) }
  edgeSnapCache.set(geom, data)
  return data
}

export type MeasureSnapHit = {
  point: Vector3
  id: string
  label: string
  kind: 'corner' | 'edge' | 'face' | 'node'
  normal?: Vector3
}

function screenBoxContainsCursor(box: Box3, matrixWorld: Mesh['matrixWorld'], project: ProjectPoint, cursor: Vector2, pad: number) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  const pt = new Vector3()
  for (let ix = 0; ix < 2; ix++) {
    for (let iy = 0; iy < 2; iy++) {
      for (let iz = 0; iz < 2; iz++) {
        pt.set(
          ix ? box.max.x : box.min.x,
          iy ? box.max.y : box.min.y,
          iz ? box.max.z : box.min.z,
        ).applyMatrix4(matrixWorld)
        const s = project(pt)
        if (s.x < minX) minX = s.x
        if (s.x > maxX) maxX = s.x
        if (s.y < minY) minY = s.y
        if (s.y > maxY) maxY = s.y
      }
    }
  }
  return cursor.x >= minX - pad && cursor.x <= maxX + pad && cursor.y >= minY - pad && cursor.y <= maxY + pad
}

/**
 * 3D measurement snap against visible mesh corners ("Угол"), sharp edges ("Грань"),
 * faces ("Поверхность"), and centerline/object snap anchors.
 */
export function findMeasurementSnap(
  raycaster: Raycaster,
  objectRoot: Object3D,
  parts: Part[],
  project: ProjectPoint,
  cursor: Vector2,
  objects: SceneObject[] = [],
  constructionPoints: CustomSnapPoint[] = [],
): MeasureSnapHit | undefined {
  const meshes: Mesh[] = []
  objectRoot.traverse((child) => {
    if (child instanceof Mesh && typeof child.userData.id === 'string') {
      meshes.push(child)
    }
  })

  const hits = meshes.length ? raycaster.intersectObjects(meshes, false) : []
  const rayHit = hits[0]
  const rayOrigin = raycaster.ray.origin
  const rayDir = raycaster.ray.direction
  const maxDepth = rayHit ? rayHit.distance + 18 : Infinity
  const depthOf = (pt: Vector3) => pt.clone().sub(rayOrigin).dot(rayDir)

  const candidates = new Set<Mesh>()
  if (rayHit && rayHit.object instanceof Mesh) candidates.add(rayHit.object)
  for (const mesh of meshes) {
    const geom = mesh.geometry
    if (!geom.boundingBox) geom.computeBoundingBox()
    if (!geom.boundingBox) continue
    mesh.updateWorldMatrix(true, false)
    if (screenBoxContainsCursor(geom.boundingBox, mesh.matrixWorld, project, cursor, 16)) {
      candidates.add(mesh)
    }
  }

  let bestCorner: { hit: MeasureSnapHit; distSq: number; depth: number } | undefined
  const cornerThreshSq = 12 * 12
  const v = new Vector3()

  for (const mesh of candidates) {
    const data = getEdgeSnapData(mesh.geometry)
    for (let i = 0; i + 2 < data.corners.length; i += 3) {
      v.set(data.corners[i], data.corners[i + 1], data.corners[i + 2]).applyMatrix4(mesh.matrixWorld)
      const depth = depthOf(v)
      if (depth > maxDepth) continue
      const dSq = project(v).distanceToSquared(cursor)
      if (dSq <= cornerThreshSq) {
        if (!bestCorner || dSq < bestCorner.distSq - 4 || (Math.abs(dSq - bestCorner.distSq) <= 4 && depth < bestCorner.depth)) {
          bestCorner = {
            hit: { point: v.clone(), id: meshPartIdAtPoint(mesh, v), label: 'Угол', kind: 'corner' },
            distSq: dSq,
            depth,
          }
        }
      }
    }
  }
  if (bestCorner) return bestCorner.hit

  const guideHit = findGuide(parts, project, cursor, undefined, objects, constructionPoints)
  if (guideHit && depthOf(guideHit.point) <= maxDepth) {
    return { point: guideHit.point, id: guideHit.id, label: guideHit.label, kind: 'node' }
  }

  let bestEdge: { hit: MeasureSnapHit; distSq: number; depth: number } | undefined
  const edgeThreshSq = 10 * 10
  const va = new Vector3()
  const vb = new Vector3()
  const ab2 = new Vector2()
  const ac2 = new Vector2()

  for (const mesh of candidates) {
    const data = getEdgeSnapData(mesh.geometry)
    for (let i = 0; i + 5 < data.edges.length; i += 6) {
      va.set(data.edges[i], data.edges[i + 1], data.edges[i + 2]).applyMatrix4(mesh.matrixWorld)
      vb.set(data.edges[i + 3], data.edges[i + 4], data.edges[i + 5]).applyMatrix4(mesh.matrixWorld)
      const sa = project(va)
      const sb = project(vb)
      ab2.copy(sb).sub(sa)
      const len2 = ab2.lengthSq()
      if (len2 < 1e-6) continue
      ac2.copy(cursor).sub(sa)
      const f = Math.max(0, Math.min(1, ac2.dot(ab2) / len2))
      const projPt = sa.clone().addScaledVector(ab2, f)
      const dSq = projPt.distanceToSquared(cursor)
      if (dSq > edgeThreshSq) continue
      const worldPt = va.clone().lerp(vb, f)
      const depth = depthOf(worldPt)
      if (depth > maxDepth) continue
      const isMid = va.distanceToSquared(vb) > 64 && Math.abs(f - 0.5) < 0.08
      const label = isMid ? 'Середина грани' : 'Грань'
      if (!bestEdge || dSq < bestEdge.distSq - 3 || (Math.abs(dSq - bestEdge.distSq) <= 3 && depth < bestEdge.depth)) {
        bestEdge = {
          hit: { point: worldPt, id: meshPartIdAtPoint(mesh, worldPt), label, kind: 'edge' },
          distSq: dSq,
          depth,
        }
      }
    }
  }
  if (bestEdge) return bestEdge.hit

  if (rayHit && rayHit.object instanceof Mesh) {
    let normal: Vector3 | undefined
    if (rayHit.face) {
      const normalMat = new Matrix3().getNormalMatrix(rayHit.object.matrixWorld)
      normal = rayHit.face.normal.clone().applyMatrix3(normalMat).normalize()
      if (normal.dot(rayDir) > 0) normal.negate()
    }
    return {
      point: rayHit.point.clone(),
      id: meshPartIdAtPoint(rayHit.object, rayHit.point),
      label: 'Поверхность',
      kind: 'face',
      normal,
    }
  }
}
