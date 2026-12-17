import * as T from 'three'
import type { CutMesh } from './joints'
import { bezier, segments, sideAxes, vec, type Part, type SceneObject } from './model'
import { buildSceneObjectMesh } from './sceneObjects'
import { buildRouteFittings, getRoutePreset } from './routes'

// Parallel-transport the section along each span. Both sides of a sharp
// corner share a cut in the bisector plane, but keep separate face normals.
function stations(p: Part, fine: boolean) {
  const spans = segments(p).map((pts) => ({
    pts,
    curve: pts.length === 4 ? bezier(pts) : null,
    start: vec(pts[1]).sub(vec(pts[0])).normalize(),
    end: vec(pts.at(-1)!)
      .sub(vec(pts.at(-2)!))
      .normalize(),
  }))
  const radius = p.round ? p.w / 2 : Math.hypot(p.w, p.h) / 2
  function miter(axis: T.Vector3, other?: T.Vector3) {
    if (!other) return new T.Vector3()
    const dot = axis.dot(other)
    return other
      .clone()
      .addScaledVector(axis, -dot)
      .divideScalar(Math.max(1 + dot, 0.0001))
  }
  let previous = spans[0].start
  const frame = sideAxes(p, previous)
  let length = 0,
    last: T.Vector3 | undefined
  const rows: {
    origin: T.Vector3
    axis: T.Vector3
    u: T.Vector3
    v: T.Vector3
    cut: T.Vector3
    join: boolean
    length: number
  }[] = []
  spans.forEach(({ pts, curve, start, end }, i) => {
    const before = spans[i - 1] ?? (p.closed ? spans.at(-1) : undefined)
    const after = spans[i + 1] ?? (p.closed ? spans[0] : undefined)
    const a = miter(start, before?.end),
      b = miter(end, after?.start)
    const steps = curve ? (fine ? 256 : 48) : 1
    for (let j = 0; j <= steps; j++) {
      const t = j / steps
      const origin = curve ? curve.getPoint(t) : vec(pts[j])
      const axis = j === 0 ? start : j === steps ? end : curve!.getTangent(t)
      const q = new T.Quaternion().setFromUnitVectors(previous, axis)
      frame.u.applyQuaternion(q)
      frame.v.applyQuaternion(q)
      previous = axis
      if (last) length += origin.distanceTo(last)
      last = origin
      if (
        j > 0 &&
        j < steps &&
        (origin.distanceTo(vec(pts[0])) <= radius * a.length() ||
          origin.distanceTo(vec(pts.at(-1)!)) <= radius * b.length())
      )
        continue
      const cut = j === 0 ? a : j === steps ? b : new T.Vector3()
      rows.push({
        origin,
        axis,
        u: frame.u.clone(),
        v: frame.v.clone(),
        cut,
        join: j === 0 && i !== 0,
        length,
      })
    }
  })
  if (p.closed) {
    const first = rows[0],
      last = rows.at(-1)!
    const u = last.u.clone().applyQuaternion(new T.Quaternion().setFromUnitVectors(last.axis, first.axis))
    const twist = Math.atan2(u.clone().cross(first.u).dot(first.axis), u.dot(first.u))
    for (const row of rows) {
      row.u.applyAxisAngle(row.axis, (twist * row.length) / length)
      row.v.applyAxisAngle(row.axis, (twist * row.length) / length)
    }
  }
  return rows
}

// A pair of rings per station with annular end faces. Transport the section
// along the path without introducing extra twist at inflection points.
export function tube(p: Part, fine = false) {
  const positions: number[] = [],
    normals: number[] = [],
    index: number[] = []
  const rows = stations(p, fine),
    steps = rows.length - 1
  const n = p.round ? (fine ? 128 : 40) : 4
  let { u, v } = rows[0]
  const corner = (i: number, inside: boolean) => {
    const t = inside ? p.t : 0,
      a = (i * 2 * Math.PI) / n
    return p.round
      ? u
          .clone()
          .multiplyScalar(Math.cos(a))
          .addScaledVector(v, Math.sin(a))
          .multiplyScalar(p.w / 2 - t)
      : u
          .clone()
          .multiplyScalar((i === 0 || i === 3 ? 1 : -1) * (p.w / 2 - t))
          .addScaledVector(v, (i < 2 ? 1 : -1) * (p.h / 2 - t))
  }
  function vertex(x: T.Vector3, normal: T.Vector3) {
    positions.push(x.x, x.y, x.z)
    normals.push(normal.x, normal.y, normal.z)
  }
  for (let s = 0; s <= steps; s++) {
    const { origin, axis, cut, join } = rows[s]
    u = rows[s].u
    v = rows[s].v
    const position = (d: T.Vector3, k: number) =>
      join || (p.closed && s === steps)
        ? new T.Vector3().fromArray(positions, 3 * (join ? k - 4 * n : k - s * 4 * n))
        : origin.clone().add(d).addScaledVector(axis, -d.dot(cut))
    for (const inside of [false, true])
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n,
          k = positions.length / 3,
          old = k - 4 * n
        const x = corner(i, inside),
          y = corner(j, inside)
        const normal = y.clone().sub(x).cross(axis).normalize()
        const dir = inside ? -1 : 1
        vertex(position(x, k), (p.round ? x.normalize() : normal.clone()).multiplyScalar(dir))
        vertex(position(y, k + 1), (p.round ? y.normalize() : normal.clone()).multiplyScalar(dir))
        if (s && !join)
          index.push(
            ...(inside ? [old, k, old + 1, k, k + 1, old + 1] : [old, old + 1, k, k, old + 1, k + 1]),
          )
      }
  }
  if (!p.closed)
    for (const end of [0, 1]) {
      const offset = end * steps * n * 4
      const normal = end ? rows[steps].axis : rows[0].axis.clone().negate()
      for (let i = 0; i < n; i++) {
        const k = positions.length / 3,
          a = offset + 2 * i
        for (const idx of [a, a + 1, a + n * 2, a + n * 2 + 1])
          vertex(new T.Vector3().fromArray(positions, idx * 3), normal)
        index.push(...(end ? [k, k + 1, k + 2, k + 2, k + 1, k + 3] : [k, k + 2, k + 1, k + 2, k + 3, k + 1]))
      }
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  g.setIndex(index)
  return g
}
export function cutGeometry(data: CutMesh) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(data.vertices, 3))
  g.setIndex(data.triangles)
  if (data.normals.length === data.vertices.length)
    g.setAttribute('normal', new T.Float32BufferAttribute(data.normals, 3))
  else g.computeVertexNormals()
  return g
}
export function member(p: Part, sel = false, cut?: CutMesh) {
  const preset = p.route ? getRoutePreset(p.route) : null
  const mat = preset
    ? new T.MeshStandardMaterial({
        color: p.color,
        roughness: preset.roughness,
        metalness: preset.metalness,
        side: T.DoubleSide,
        emissive: sel ? 0x141820 : 0,
      })
    : new T.MeshPhongMaterial({
        color: p.color,
        shininess: 27,
        specular: 0x555555,
        side: T.DoubleSide,
        emissive: sel ? 0x141820 : 0,
      })
  const m = new T.Mesh(cut ? cutGeometry(cut) : tube(p), mat)
  m.userData.id = p.id
  if (p.route) {
    m.add(buildRouteFittings(p, sel))
  }
  if (sel) {
    const pts = segments(p).flatMap((span) =>
      span.length === 2 ? span.map(vec) : bezier(span).getPoints(80),
    )
    const geometry = new T.BufferGeometry().setFromPoints(pts)
    const axis = new T.Line(
      geometry,
      new T.LineBasicMaterial({ color: 0x68f7ff, transparent: true, depthTest: false }),
    )
    axis.renderOrder = 8
    m.add(axis)
  }
  if (!p.round) {
    const edge = new T.LineSegments(
      new T.EdgesGeometry(m.geometry, 42),
      new T.LineBasicMaterial({
        color: sel ? 0xffffff : 0xfffaff,
        transparent: true,
        opacity: sel ? 0.64 : 0.22,
      }),
    )
    m.add(edge)
  }
  return m
}
export function lighting(scene: T.Scene) {
  const sky = new T.HemisphereLight(0xfffcf8, 0x8991ab, 1.35)
  sky.position.set(0, 0, 1)
  scene.add(sky)
  for (const [x, y, z, i] of [
    [-2, -3, 6, 2.25],
    [1, 4, 2, 2.35],
    [-5, 1, 1, 1.1],
    [2, 1, -2, 0.45],
  ]) {
    const light = new T.DirectionalLight(0xffffff, i)
    light.position.set(x, y, z)
    scene.add(light)
  }
}
export function release(o: T.Object3D) {
  o.traverse((child) => {
    if (child instanceof T.Mesh || child instanceof T.Line || child instanceof T.Points) {
      child.geometry.dispose()
      if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose())
      else child.material.dispose()
    }
  })
  o.clear()
}
export const iso = new T.Vector3(-0.72, -1, 0.58).normalize()
export function fit(camera: T.OrthographicCamera, obj: T.Object3D, margin: number) {
  const box = new T.Box3()
  camera.updateMatrixWorld()
  obj.updateMatrixWorld(true)
  const m = new T.Matrix4()
  obj.traverse((o) => {
    if (!(o instanceof T.Mesh || o instanceof T.Points)) return
    const attr = o.geometry.getAttribute('position'),
      v = new T.Vector3()
    m.multiplyMatrices(camera.matrixWorldInverse, o.matrixWorld)
    for (let i = 0; i < attr.count; i++)
      box.expandByPoint(v.fromBufferAttribute(attr, i).applyMatrix4(m))
  })
  const c = box.getCenter(new T.Vector3()),
    size = box.getSize(new T.Vector3())
  camera.position
    .copy(c.applyMatrix4(camera.matrixWorld))
    .addScaledVector(camera.getWorldDirection(new T.Vector3()), -10000)
  camera.zoom = Math.min((camera.right * 2) / (size.x || 1800), (camera.top * 2) / (size.y || 1000)) * margin
  camera.updateProjectionMatrix()
}
let previewRenderer: T.WebGLRenderer
export function preview(canvas: HTMLCanvasElement, parts: Part[], objects: SceneObject[] = []) {
  const width = canvas.width,
    height = canvas.height
  previewRenderer ??= new T.WebGLRenderer({ antialias: true, alpha: true })
  const r = previewRenderer
  r.setSize(width, height, false)
  const scene = new T.Scene()
  lighting(scene)
  const camera = new T.OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, 0.01, 50000)
  camera.up.set(0, 0, 1)
  camera.position.set(-5900, -10000, 5000)
  camera.lookAt(0, 0, 0)
  parts.filter((p) => !p.hidden).forEach((p) => scene.add(member(p)))
  objects.filter((o) => !o.hidden).forEach((o) => scene.add(buildSceneObjectMesh(o)))
  fit(camera, scene, 0.82)
  r.render(scene, camera)
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, width, height)
  ctx.drawImage(r.domElement, 0, 0)
  release(scene)
}
