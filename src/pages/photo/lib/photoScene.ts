import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { Part, Project } from '@/entities/project'
import { buildSceneObjectMesh } from '@/entities/project/catalog'
import { iso, lighting, member, release, type CutMesh } from '@/entities/project/geometry'
import type { Projection3d } from '@/shared/lib/viewport'

export type PhotoBackground = 'dark' | 'light' | 'transparent'
export type PhotoView = 'iso' | 'front' | 'side' | 'top'

const baseHalfFovTangent = Math.tan(T.MathUtils.degToRad(42 / 2))
const framingMargin = 0.83
const backgrounds = { dark: 0x20232b, light: 0xe7eaf0, transparent: 0x000000 } as const
const directions: Record<PhotoView, T.Vector3> = {
  iso,
  front: new T.Vector3(0, -1, 0),
  side: new T.Vector3(1, 0, 0),
  top: new T.Vector3(0, -0.00001, 1).normalize(),
}

export function createPhotoScene(host: HTMLDivElement, contextLost: () => void) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
  const canvas = renderer.domElement
  canvas.className = 'block size-full touch-none cursor-grab active:cursor-grabbing'
  canvas.setAttribute('aria-label', 'Трёхмерная модель для снимка')
  host.appendChild(canvas)
  const scene = new T.Scene()
  lighting(scene)
  const root = new T.Group()
  scene.add(root)

  const orthographic = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 10000)
  const perspective = new T.PerspectiveCamera(42, 1, 0.1, 10000)
  let camera: T.OrthographicCamera | T.PerspectiveCamera = orthographic
  let projection3d: Projection3d = 'orthographic'
  let planarOrientation: T.Quaternion | null = null
  orthographic.up.set(0, 0, 1)
  perspective.up.copy(orthographic.up)
  camera.position.copy(iso).multiplyScalar(5)
  camera.lookAt(0, 0, 0)
  const controls = new OrbitControls(camera, canvas)
  controls.screenSpacePanning = true
  const box = new T.Box3()
  let initialized = false
  let disposed = false
  let width = 1
  let height = 1
  let pixelRatio = 1

  const paint = () => {
    if (!disposed) renderer.render(scene, camera)
  }
  const radius = () => Math.max(1, box.getSize(new T.Vector3()).length() / 2)
  const halfFovTangent = () => baseHalfFovTangent * orthographic.top

  function resize() {
    // Limit GPU memory even on high-DPI or very large displays.
    width = Math.max(1, host.clientWidth)
    height = Math.max(1, host.clientHeight)
    pixelRatio = Math.min(window.devicePixelRatio || 1, 2, 3840 / Math.max(width, height))
    const aspect = width / height
    orthographic.right = Math.max(1, aspect)
    orthographic.left = -orthographic.right
    orthographic.top = Math.max(1, 1 / aspect)
    orthographic.bottom = -orthographic.top
    perspective.aspect = aspect
    perspective.fov = T.MathUtils.radToDeg(2 * Math.atan(halfFovTangent()))
    orthographic.updateProjectionMatrix()
    perspective.updateProjectionMatrix()
    renderer.setPixelRatio(pixelRatio)
    renderer.setSize(width, height, false)
    paint()
  }
  function updateClipping(size: number) {
    camera.near = Math.max(size * 0.001, 0.0001)
    camera.far = Math.max(controls.maxDistance + size * 4, size * 16)
    camera.updateProjectionMatrix()
  }
  function activateProjection(projection: Projection3d) {
    const next = projection === 'perspective' ? perspective : orthographic
    if (camera === next) return

    const offset = camera.position.clone().sub(controls.target)
    const size = radius()
    const tangent = halfFovTangent()
    // Equate visible half-height on the plane through the orbit target.
    const distance = camera === orthographic
      ? orthographic.top / orthographic.zoom / tangent
      : offset.length()
    const matchingZoom = orthographic.top / (distance * tangent)
    controls.minZoom = Math.min(controls.minZoom, matchingZoom)
    controls.maxZoom = Math.max(controls.maxZoom, matchingZoom)
    controls.minDistance = Math.min(size / 200, distance)
    controls.maxDistance = Math.max(size * 100, distance)
    if (next === orthographic) orthographic.zoom = matchingZoom
    next.position.copy(controls.target).addScaledVector(offset.normalize(), next === perspective ? distance : 3 * size)
    next.quaternion.copy(camera.quaternion)
    camera = next
    controls.object = next
    updateClipping(size)
  }
  function setProjection(projection: Projection3d) {
    projection3d = projection
    if (planarOrientation) return
    activateProjection(projection)
    controls.update()
    paint()
  }
  function onCameraChange() {
    // Pan/zoom keep a planar view; an actual orbit returns to the chosen 3D projection.
    if (planarOrientation && Math.abs(planarOrientation.dot(camera.quaternion)) < 1 - 1e-10) {
      planarOrientation = null
      activateProjection(projection3d)
      controls.update()
    }
    paint()
  }
  function frame(view?: PhotoView) {
    if (box.isEmpty()) return
    const direction = view
      ? directions[view]
      : camera.position.clone().sub(controls.target).normalize()
    const planar = view ? view !== 'iso' : !!planarOrientation
    planarOrientation = null
    activateProjection(planar ? 'orthographic' : projection3d)
    const center = box.getCenter(new T.Vector3())
    const size = radius()
    camera.position.copy(center).addScaledVector(direction, 3 * size)
    controls.target.copy(center)
    camera.lookAt(center)
    camera.updateMatrixWorld()
    const projected = new T.Box3()
    let framedDistance = size / 10
    for (const x of [box.min.x, box.max.x])
      for (const y of [box.min.y, box.max.y])
        for (const z of [box.min.z, box.max.z]) {
          const point = new T.Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse)
          projected.expandByPoint(point)
          if (camera === perspective) {
            framedDistance = Math.max(
              framedDistance,
              point.z + 3 * size + Math.max(
                Math.abs(point.x) / perspective.aspect,
                Math.abs(point.y),
              ) / (halfFovTangent() * framingMargin),
            )
          }
        }
    if (camera === orthographic) {
      const extents = projected.getSize(new T.Vector3())
      orthographic.zoom = framingMargin * Math.min(
        (2 * orthographic.right) / Math.max(extents.x, size / 20),
        (2 * orthographic.top) / Math.max(extents.y, size / 20),
      )
    } else {
      camera.position.copy(center).addScaledVector(direction, framedDistance)
      orthographic.zoom = orthographic.top / (framedDistance * halfFovTangent())
    }
    controls.minZoom = orthographic.zoom / 10
    controls.maxZoom = orthographic.zoom * 25
    controls.minDistance = size / 200
    controls.maxDistance = Math.max(size * 100, framedDistance * 10)
    updateClipping(size)
    controls.update()
    if (planar) planarOrientation = orthographic.quaternion.clone()
    paint()
  }
  function setProject(project: Project, cuts: ReadonlyMap<string, CutMesh>, objectContext: Part[]) {
    release(root)
    try {
      for (const part of project.parts) {
        if (!part.hidden) root.add(member(part, false, cuts.get(part.id)))
      }
      for (const object of project.objects ?? []) {
        if (!object.hidden) root.add(buildSceneObjectMesh(object, false, { fine: true }, objectContext))
      }
      box.setFromObject(root)
    } catch (error) {
      release(root)
      box.makeEmpty()
      initialized = false
      paint()
      throw error
    }
    if (box.isEmpty()) initialized = false
    else if (!initialized) {
      frame('iso')
      initialized = true
    }
    paint()
  }
  function setBackground(background: PhotoBackground) {
    renderer.setClearColor(backgrounds[background], background === 'transparent' ? 0 : 1)
    paint()
  }
  async function capture(): Promise<Blob> {
    if (disposed || box.isEmpty() || renderer.getContext().isContextLost())
      throw new Error('Снимок недоступен.')
    // Copy immediately after drawing, while the WebGL framebuffer is still valid.
    const snapshot = document.createElement('canvas')
    const ratio = Math.min(
      3840 / Math.max(width, height),
      Math.max(pixelRatio, 1920 / Math.max(width, height)),
    )
    try {
      renderer.setPixelRatio(ratio)
      renderer.setSize(width, height, false)
      paint()
      snapshot.width = canvas.width
      snapshot.height = canvas.height
      const context = snapshot.getContext('2d')
      if (!context) throw new Error('Не удалось подготовить снимок.')
      context.drawImage(canvas, 0, 0)
    } finally {
      renderer.setPixelRatio(pixelRatio)
      renderer.setSize(width, height, false)
      paint()
    }
    return new Promise((resolve, reject) =>
      snapshot.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Не удалось создать PNG.')), 'image/png'),
    )
  }
  const onContextLost = () => contextLost()
  canvas.addEventListener('webglcontextlost', onContextLost)
  controls.addEventListener('change', onCameraChange)
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  resize()

  return {
    frame,
    setProject,
    setBackground,
    setProjection,
    capture,
    dispose() {
      disposed = true
      observer.disconnect()
      canvas.removeEventListener('webglcontextlost', onContextLost)
      controls.removeEventListener('change', onCameraChange)
      controls.dispose()
      release(root)
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    },
  }
}
