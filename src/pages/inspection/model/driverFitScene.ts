import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { Project, SceneObject } from '@/entities/project'
import { buildSceneObjectMesh } from '@/entities/project/catalog'
import { cockpitBasis, type DriverPose } from '@/features/driver-fit'
import { fit, lighting, member, release } from '@/entities/project/geometry'

export function createDriverFitScene(host: HTMLDivElement, lost: () => void) {
  const renderer = new T.WebGLRenderer({ antialias: true })
  const canvas = renderer.domElement
  canvas.className = 'block size-full touch-none cursor-grab active:cursor-grabbing'
  canvas.setAttribute('aria-label', '3D-примерка водителя')
  host.appendChild(canvas)
  const scene = new T.Scene()
  scene.background = new T.Color('#20232b')
  lighting(scene)
  const vehicle = new T.Group()
  const guide = new T.Group()
  scene.add(vehicle, guide)
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 60000)
  const controls = new OrbitControls(camera, canvas)
  controls.screenSpacePanning = true
  const paint = () => renderer.render(scene, camera)
  controls.addEventListener('change', paint)
  canvas.addEventListener('webglcontextlost', lost)

  let seat: SceneObject | undefined
  let pose: DriverPose | undefined
  function frame(side: boolean) {
    const basis = seat && cockpitBasis(seat)
    const up = basis?.up ?? new T.Vector3(0, 0, 1)
    const dir = basis?.lateral.clone().negate() ?? new T.Vector3(0, -1, 0)
    if (!side) dir.addScaledVector(up, 0.45).addScaledVector(basis?.back ?? new T.Vector3(1, 0, 0), -0.55)
    camera.up.copy(up)
    camera.position.copy(dir.normalize()).multiplyScalar(10000)
    camera.lookAt(0, 0, 0)
    const focus = pose ? guide : vehicle
    if (focus.children.length) {
      fit(camera, focus, pose ? 0.71 : 0.8)
      // Keep fit's exact screen centering when the orbit uses its new target.
      controls.target.copy(camera.position).addScaledVector(camera.getWorldDirection(new T.Vector3()), 10000)
    } else controls.target.set(0, 0, 0)
    controls.update()
    paint()
  }
  function resize() {
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight)
    camera.left = -w / 2
    camera.right = w / 2
    camera.top = h / 2
    camera.bottom = -h / 2
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(w, h, false)
    camera.updateProjectionMatrix()
    paint()
  }
  resize()
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  const dot = (at: T.Vector3, radius: number, material: T.Material) => {
    const obj = new T.Mesh(new T.SphereGeometry(radius, 16, 10), material)
    obj.position.copy(at)
    guide.add(obj)
  }
  const link = (a: T.Vector3, b: T.Vector3, radius: number, material: T.Material) => {
    const delta = b.clone().sub(a)
    if (delta.lengthSq() < 1e-8) return
    const obj = new T.Mesh(new T.CylinderGeometry(radius, radius, delta.length(), 12), material)
    obj.position.copy(a).lerp(b, 0.5)
    obj.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), delta.normalize())
    guide.add(obj)
  }
  return {
    setProject(project: Project) {
      release(vehicle)
      for (const part of project.parts) if (!part.hidden) vehicle.add(member(part))
      for (const object of project.objects ?? []) if (!object.hidden) vehicle.add(buildSceneObjectMesh(object, false, {}, project.parts))
      frame(true)
    },
    setPose(next: DriverPose | undefined, nextSeat: SceneObject | undefined, kneeRadius: number) {
      const firstPose = !pose || seat?.id !== nextSeat?.id
      pose = next
      seat = nextSeat
      release(guide)
      if (next) {
        const body = new T.MeshBasicMaterial({ color: '#62e0f6', depthTest: false })
        const kneeMat = new T.MeshBasicMaterial({ color: (next.clearance ?? 1) <= 0 ? '#fb7185' : '#62e0f6', depthTest: false })
        const marker = new T.MeshBasicMaterial({ color: '#ffcc51', depthTest: false })
        dot(next.hip, 24, body)
        link(next.center, next.hip, 18, body)
        link(next.center, next.shoulder, 32, body)
        link(next.shoulder, next.head, 21, body)
        dot(next.head, 76, body)
        dot(next.contact, 12, marker)
        if (next.rim) dot(next.rim.center, 13, marker)
        if (next.knee) {
          link(next.hip, next.knee, 29, body)
          link(next.knee, next.ankle, 23, body)
          link(next.ankle, next.contact, 20, body)
          dot(next.knee, kneeRadius, kneeMat)
        } else kneeMat.dispose()
        guide.traverse(item => { item.renderOrder = 5 })
      }
      if (firstPose && next) frame(true)
      else paint()
    },
    frame,
    dispose() {
      observer.disconnect()
      canvas.removeEventListener('webglcontextlost', lost)
      controls.dispose()
      release(vehicle)
      release(guide)
      renderer.dispose()
      canvas.remove()
    },
  }
}
