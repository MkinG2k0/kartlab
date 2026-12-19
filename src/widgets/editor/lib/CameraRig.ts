import * as T from 'three'
import { fit, iso } from '@/entities/project/geometry'
import { axes, normal, type Plane, type Projection3d } from '@/shared/lib/viewport'

const vectors = axes.map((_, i) => new T.Vector3().setComponent(i, 1))
const eyeDistance = 10000
const minPerspectiveDistance = 2
const maxPerspectiveDistance = 2e7

// No input listeners or redraws here: View decides when overlays and editor state update.
export class CameraRig {
  private readonly orthographic = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 50000)
  private readonly perspective = new T.PerspectiveCamera(42, 1, 0.1, 50000)
  private active: T.OrthographicCamera | T.PerspectiveCamera = this.orthographic
  private perspectiveDistance = eyeDistance

  get camera() { return this.active }
  private get distance() { return this.active === this.perspective ? this.perspectiveDistance : eyeDistance }
  private get halfFovTangent() { return Math.tan(T.MathUtils.degToRad(this.perspective.fov / 2)) }

  width = 0
  height = 0

  constructor() {
    this.camera.up.set(0, 0, 1)
  }

  resize(w: number, h: number) {
    this.width = w
    this.height = h
    Object.assign(this.orthographic, { left: -w / 2, right: w / 2, top: h / 2, bottom: -h / 2 })
    this.orthographic.updateProjectionMatrix()
    this.perspective.aspect = Math.max(w, 1) / Math.max(h, 1)
    this.perspective.updateProjectionMatrix()
  }

  private setPerspectiveDistance(distance: number) {
    this.perspectiveDistance = T.MathUtils.clamp(distance, minPerspectiveDistance, maxPerspectiveDistance)
    // Keep useful depth precision without clipping the area around the focal plane.
    this.perspective.near = Math.max(0.1, this.perspectiveDistance / 10000)
    this.perspective.far = Math.max(50000, this.perspectiveDistance * 64)
    this.perspective.updateProjectionMatrix()
  }

  pixelsPerUnit(point?: T.Vector3) {
    if (this.active === this.orthographic) return this.orthographic.zoom
    const depth = point
      ? point.clone().sub(this.camera.position).dot(this.camera.getWorldDirection(new T.Vector3()))
      : this.perspectiveDistance
    return Math.max(this.height, 1) / (2 * this.halfFovTangent * Math.max(depth, this.perspective.near))
  }

  setProjection(projection: Projection3d) {
    const next = projection === 'perspective' ? this.perspective : this.orthographic
    if (this.active === next) return false
    const target = this.target()
    const previous = this.active
    const scale = this.pixelsPerUnit()
    const direction = previous.getWorldDirection(new T.Vector3())
    if (next === this.perspective) {
      this.setPerspectiveDistance(Math.max(this.height, 1) / (2 * this.halfFovTangent * scale))
    } else {
      this.orthographic.zoom = scale
      this.orthographic.updateProjectionMatrix()
    }
    this.active = next
    next.quaternion.copy(previous.quaternion)
    next.up.copy(previous.up)
    next.position.copy(target).addScaledVector(direction, -this.distance)
    next.updateMatrixWorld()
    return true
  }

  target() {
    return this.camera.position.clone().addScaledVector(this.camera.getWorldDirection(new T.Vector3()), this.distance)
  }

  orient(plane: Plane | '3D') {
    const d =
      plane === '3D'
        ? iso
        : plane === 'XY'
          ? vectors[2]
          : plane === 'XZ'
            ? new T.Vector3(0, -1, 0)
            : vectors[0]
    this.camera.up.set(0, plane === 'XY' ? 1 : 0, plane === 'XY' ? 0 : 1)
    this.camera.position.copy(d).multiplyScalar(this.distance)
    this.camera.lookAt(0, 0, 0)
  }

  orientAxis(pivot: T.Vector3, axis: number, sign: 1 | -1, screenUp?: T.Vector3) {
    const currentView = this.camera.position.clone().sub(pivot).normalize()
    const targetDir = vectors[axis].clone().multiplyScalar(sign)
    if (currentView.dot(targetDir) > 0.995) sign = -sign as 1 | -1
    const dir = vectors[axis].clone().multiplyScalar(sign)
    const up = screenUp ?? (axis === 2 ? new T.Vector3(0, 1, 0) : new T.Vector3(0, 0, 1))
    this.camera.up.copy(up)
    this.camera.position.copy(pivot).addScaledVector(dir, this.distance)
    this.camera.lookAt(pivot)
    this.camera.updateMatrixWorld()
  }

  frame(objects: T.Group, margin: number) {
    if (this.active === this.orthographic) {
      if (objects.children.length) fit(this.orthographic, objects, margin)
      else {
        this.orthographic.position.copy(this.orthographic.getWorldDirection(new T.Vector3())).multiplyScalar(-eyeDistance)
        this.orthographic.zoom = Math.max(0.005, Math.min(this.width / 2100, this.height / 1300))
        this.orthographic.updateProjectionMatrix()
      }
    } else {
      // Fit every corner of the bounding box in camera space, including depth.
      const bounds = new T.Box3().setFromObject(objects)
      const center = bounds.getCenter(new T.Vector3())
      const inv = this.camera.quaternion.clone().invert()
      const v = this.halfFovTangent * margin
      const h = v * this.perspective.aspect
      let distance = 0
      if (bounds.isEmpty()) {
        const scale = Math.max(0.005, Math.min(this.width / 2100, this.height / 1300))
        distance = Math.max(this.height, 1) / (2 * this.halfFovTangent * scale)
      } else {
        for (const x of [bounds.min.x, bounds.max.x])
          for (const y of [bounds.min.y, bounds.max.y])
            for (const z of [bounds.min.z, bounds.max.z]) {
              const point = new T.Vector3(x, y, z).sub(center).applyQuaternion(inv)
              distance = Math.max(distance, point.z + Math.max(Math.abs(point.x) / h, Math.abs(point.y) / v, 2))
            }
      }
      this.setPerspectiveDistance(distance)
      this.camera.position.copy(center).addScaledVector(this.camera.getWorldDirection(new T.Vector3()), -this.distance)
    }
    this.camera.updateMatrixWorld()
  }

  orbit(pivot: T.Vector3, delta: T.Vector2) {
    const oldQuat = this.camera.quaternion.clone()
    const viewVec = new T.Vector3(0, 0, 1).applyQuaternion(oldQuat)
    const phi0 = Math.asin(T.MathUtils.clamp(viewVec.z, -1, 1))
    let theta0: number
    if (Math.abs(viewVec.z) > 0.999) {
      const right = new T.Vector3(1, 0, 0).applyQuaternion(oldQuat)
      theta0 = Math.atan2(right.y, right.x)
    } else {
      theta0 = Math.atan2(viewVec.x, -viewVec.y)
    }
    const orbitSpeed = 0.008 * Math.max(0.35, Math.min(1.25, 1 / Math.pow(Math.max(this.pixelsPerUnit(), 0.2), 0.2)))
    const theta = theta0 - delta.x * orbitSpeed
    const phi = T.MathUtils.clamp(phi0 + delta.y * orbitSpeed, -1.569, 1.569)
    const newView = new T.Vector3(
      Math.sin(theta) * Math.cos(phi),
      -Math.cos(theta) * Math.cos(phi),
      Math.sin(phi),
    )
    const m = new T.Matrix4().lookAt(newView, new T.Vector3(0, 0, 0), new T.Vector3(0, 0, 1))
    const newQuat = new T.Quaternion().setFromRotationMatrix(m)
    const deltaQ = newQuat.clone().multiply(oldQuat.clone().invert())
    const rel = this.camera.position.clone().sub(pivot).applyQuaternion(deltaQ)
    const perp = rel.clone().addScaledVector(newView, -rel.dot(newView))
    const depth = this.active === this.perspective
      ? Math.max(this.perspective.near, rel.dot(newView))
      : eyeDistance
    this.camera.position.copy(pivot).add(perp).addScaledVector(newView, depth)
    this.camera.quaternion.copy(newQuat)
    this.camera.up.set(0, 0, 1)
    this.camera.updateMatrixWorld()
  }

  pan(delta: T.Vector2) {
    this.camera.translateX(-delta.x / this.pixelsPerUnit())
    this.camera.translateY(delta.y / this.pixelsPerUnit())
  }

  zoomAt(pos: T.Vector2, factor: number) {
    const before = 1 / this.pixelsPerUnit()
    if (this.active === this.perspective) {
      const previousDistance = this.perspectiveDistance
      this.setPerspectiveDistance(previousDistance / factor)
      this.camera.position.addScaledVector(this.camera.getWorldDirection(new T.Vector3()), previousDistance - this.perspectiveDistance)
    } else {
      this.orthographic.zoom = T.MathUtils.clamp(this.orthographic.zoom * factor, 0.005, 100)
      this.orthographic.updateProjectionMatrix()
    }
    const change = before - 1 / this.pixelsPerUnit()
    this.camera.translateX((pos.x - this.width / 2) * change)
    this.camera.translateY((this.height / 2 - pos.y) * change)
    this.camera.updateMatrixWorld()
  }

  private setRay(ray: T.Raycaster, pos: T.Vector2) {
    this.camera.updateMatrixWorld()
    ray.setFromCamera(
      new T.Vector2((2 * pos.x) / this.width - 1, 1 - (2 * pos.y) / this.height),
      this.camera,
    )
  }

  screen(p: T.Vector3) {
    this.camera.updateMatrixWorld()
    return this.project(p)
  }

  project(p: T.Vector3) {
    const t = p.clone().project(this.camera)
    return new T.Vector2(((1 + t.x) * this.width) / 2, ((1 - t.y) * this.height) / 2)
  }

  planeHit(ray: T.Raycaster, pos: T.Vector2, plane: Plane, height: number, ref?: T.Vector3) {
    // Picking reuses this ray, even when it is parallel to the work plane.
    this.setRay(ray, pos)
    let axis = normal(plane)
    let h = height
    if (ref && Math.abs(ray.ray.direction.dot(vectors[axis])) < 0.22) {
      let best = -1
      let bestDot = 0
      for (let k = 0; k < 3; k++) {
        const d = Math.abs(ray.ray.direction.getComponent(k))
        if (d > bestDot) {
          bestDot = d
          best = k
        }
      }
      if (best >= 0) {
        axis = best
        h = ref.getComponent(axis)
      }
    }
    const n = vectors[axis]
    if (Math.abs(ray.ray.direction.dot(n)) < 0.001) return null
    const point = ray.ray.intersectPlane(new T.Plane(n, -h), new T.Vector3())
    return point ? { point, planeAxis: axis } : null
  }

  intersectPlane(ray: T.Raycaster, pos: T.Vector2, plane: T.Plane) {
    this.setRay(ray, pos)
    return ray.ray.intersectPlane(plane, new T.Vector3())
  }

  projectOnRay(ray: T.Raycaster, pos: T.Vector2, origin: T.Vector3, dir: T.Vector3) {
    this.setRay(ray, pos)
    const rd = ray.ray.direction
    const w0 = ray.ray.origin.clone().sub(origin)
    const b = rd.dot(dir)
    const d = rd.dot(w0)
    const e = dir.dot(w0)
    const denom = 1 - b * b
    if (denom < 1e-6) {
      const s0 = this.screen(origin)
      const s1 = this.screen(origin.clone().add(dir)).sub(s0)
      return s1.lengthSq() > 1e-6 ? pos.clone().sub(s0).dot(s1) / s1.lengthSq() : 0
    }
    return (e - b * d) / denom
  }
}
