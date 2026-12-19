import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { Project } from '@/entities/project'
import { buildSceneObjectMesh } from '@/entities/project/catalog'
import { iso, lighting, member, release, type CutMesh } from '@/entities/project/geometry'

export type PhotoBackground = 'dark' | 'light' | 'transparent'
export type PhotoView = 'iso' | 'front' | 'side' | 'top'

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

  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 10000)
  camera.up.set(0, 0, 1)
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
  function resize() {
    // Limit GPU memory even on high-DPI or very large displays.
    width = Math.max(1, host.clientWidth)
    height = Math.max(1, host.clientHeight)
    pixelRatio = Math.min(window.devicePixelRatio || 1, 2, 3840 / Math.max(width, height))
    const aspect = width / height
    camera.right = Math.max(1, aspect)
    camera.left = -camera.right
    camera.top = Math.max(1, 1 / aspect)
    camera.bottom = -camera.top
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(pixelRatio)
    renderer.setSize(width, height, false)
    paint()
  }
  function frame(view?: PhotoView) {
    if (box.isEmpty()) return
    const direction = view
      ? directions[view]
      : camera.position.clone().sub(controls.target).normalize()
    const center = box.getCenter(new T.Vector3())
    const radius = Math.max(1, box.getSize(new T.Vector3()).length() / 2)
    camera.position.copy(center).addScaledVector(direction, 3 * radius)
    camera.near = Math.max(radius * 0.001, 0.001)
    camera.far = Math.max(16 * radius, camera.near * 2)
    controls.target.copy(center)
    camera.lookAt(center)
    camera.updateMatrixWorld()
    const projected = new T.Box3()
    for (const x of [box.min.x, box.max.x])
      for (const y of [box.min.y, box.max.y])
        for (const z of [box.min.z, box.max.z])
          projected.expandByPoint(new T.Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse))
    const size = projected.getSize(new T.Vector3())
    camera.zoom = 0.83 * Math.min(
      (2 * camera.right) / Math.max(size.x, radius / 20),
      (2 * camera.top) / Math.max(size.y, radius / 20),
    )
    controls.minZoom = camera.zoom / 10
    controls.maxZoom = camera.zoom * 25
    camera.updateProjectionMatrix()
    controls.update()
    paint()
  }
  function setProject(project: Project, cuts: ReadonlyMap<string, CutMesh>) {
    release(root)
    try {
      for (const part of project.parts) {
        if (!part.hidden) root.add(member(part, false, cuts.get(part.id)))
      }
      for (const object of project.objects ?? []) {
        if (!object.hidden) root.add(buildSceneObjectMesh(object, false, { fine: true }, project.parts))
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
  controls.addEventListener('change', paint)
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  resize()

  return {
    frame,
    setProject,
    setBackground,
    capture,
    dispose() {
      disposed = true
      observer.disconnect()
      canvas.removeEventListener('webglcontextlost', onContextLost)
      controls.removeEventListener('change', paint)
      controls.dispose()
      release(root)
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    },
  }
}
