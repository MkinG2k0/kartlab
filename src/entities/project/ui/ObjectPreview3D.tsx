import { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import { fmt, type CustomObjectDef, type Part, type RouteKind, type SceneObject, type SceneObjectType } from '../model/model'
import { buildSceneObjectMesh, getCatalogEntry, objectSize } from '../catalog/sceneObjects'
import { member } from '../geometry/mesh'
import { makeSampleRoutePart } from '../catalog/routes'
import { buildParamHoverGuide } from './paramGuide'

type Props = {
  type: SceneObjectType
  customId?: string
  customDefinition?: CustomObjectDef
  params: Record<string, number>
  color: string
  opacity: number
  invalid?: boolean
  sourcePartIds?: string[]
  existingParts?: Part[]
  hoveredParamKey?: string | null
  routePreview?: {
    kind: RouteKind
    diameter: number
    color: string
  }
}

type ViewPreset = 'iso' | 'front' | 'side' | 'top'

function disposeGroup(group: T.Group) {
  while (group.children.length) {
    const child = group.children[0]
    group.remove(child)
    child.traverse((node) => {
      const obj = node as T.Mesh & T.LineSegments
      if (obj.geometry) obj.geometry.dispose()
      const mat = obj.material
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose())
      else if (mat) mat.dispose()
    })
  }
}

function chooseGridStep(maxDim: number): number {
  if (maxDim > 700) return 100
  if (maxDim > 220) return 50
  if (maxDim > 80) return 20
  return 10
}

export function ObjectPreview3D({
  type,
  customId,
  customDefinition,
  params,
  color,
  opacity,
  invalid,
  sourcePartIds,
  existingParts,
  hoveredParamKey,
  routePreview,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null)
  const [noGL, setNoGL] = useState(false)
  const [dims, setDims] = useState<[number, number, number]>(() => {
    if (routePreview) return [340, 100, 50]
    const entry = getCatalogEntry(type, customId)
    const obj: SceneObject = {
      id: 'preview',
      name: '',
      category: entry.category,
      type,
      ...(type === 'custom' && customId ? { customId } : {}),
      pos: [0, 0, 0],
      rot: [0, 0, 0],
      params,
      color,
      ...(sourcePartIds?.length ? { sourcePartIds } : {}),
    }
    return objectSize(obj, existingParts)
  })
  const [gridStep, setGridStep] = useState(() => chooseGridStep(Math.max(...dims)))

  const sceneRef = useRef<{
    renderer: T.WebGLRenderer
    scene: T.Scene
    camera: T.PerspectiveCamera
    content: T.Group
    helpers: T.Group
    guide: T.Group
    yaw: number
    pitch: number
    dist: number
    target: T.Vector3
    radius: number
    lastKey: string | null
    render: () => void
    fitDist: (radius: number) => number
    frame: (preset?: ViewPreset) => void
  } | null>(null)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return

    let renderer: T.WebGLRenderer
    try {
      renderer = new T.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })
    } catch {
      setNoGL(true)
      return
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.outputColorSpace = T.SRGBColorSpace
    renderer.domElement.style.display = 'block'
    renderer.domElement.style.width = '100%'
    renderer.domElement.style.height = '100%'
    host.appendChild(renderer.domElement)

    const scene = new T.Scene()
    scene.background = new T.Color('#111317')

    const camera = new T.PerspectiveCamera(36, 1, 1, 25000)
    camera.up.set(0, 0, 1)

    const hemi = new T.HemisphereLight(0xf6f8ff, 0x3b4150, 1.25)
    scene.add(hemi)
    const key = new T.DirectionalLight(0xffffff, 1.35)
    key.position.set(600, 500, 900)
    scene.add(key)
    const fill = new T.DirectionalLight(0xaac4ff, 0.55)
    fill.position.set(-500, -400, 300)
    scene.add(fill)

    const content = new T.Group()
    const helpers = new T.Group()
    const guide = new T.Group()
    scene.add(helpers)
    scene.add(content)
    scene.add(guide)

    const state = {
      renderer,
      scene,
      camera,
      content,
      helpers,
      guide,
      yaw: Math.PI * 0.25,
      pitch: 0.44,
      dist: 600,
      target: new T.Vector3(0, 0, 0),
      radius: 150,
      lastKey: null as string | null,
      render() {
        const w = Math.max(1, host.clientWidth)
        const h = Math.max(1, host.clientHeight)
        camera.aspect = w / h
        camera.near = Math.max(0.5, state.dist * 0.01)
        camera.far = Math.max(5000, state.dist * 25)
        camera.updateProjectionMatrix()

        const cp = Math.cos(state.pitch)
        camera.position.set(
          state.target.x + state.dist * cp * Math.cos(state.yaw),
          state.target.y + state.dist * cp * Math.sin(state.yaw),
          state.target.z + state.dist * Math.sin(state.pitch),
        )
        camera.lookAt(state.target)
        renderer.render(scene, camera)
      },
      fitDist(radius: number) {
        const w = Math.max(1, host.clientWidth)
        const h = Math.max(1, host.clientHeight)
        const aspect = w / h
        const halfV = (camera.fov * Math.PI) / 360
        const halfH = Math.atan(Math.tan(halfV) * Math.max(0.35, aspect))
        const sinMin = Math.sin(Math.min(halfV, halfH))
        return Math.max(180, (radius * 1.55) / Math.max(0.12, sinMin))
      },
      frame(preset?: ViewPreset) {
        if (preset === 'iso') {
          state.yaw = Math.PI * 0.25
          state.pitch = 0.44
        } else if (preset === 'front') {
          state.yaw = 0
          state.pitch = 0.001
        } else if (preset === 'side') {
          state.yaw = -Math.PI / 2
          state.pitch = 0.001
        } else if (preset === 'top') {
          state.yaw = 0
          state.pitch = 1.56
        }
        state.dist = state.fitDist(state.radius)
        state.render()
      },
    }
    sceneRef.current = state

    const resize = () => {
      const w = Math.max(1, host.clientWidth)
      const h = Math.max(1, host.clientHeight)
      renderer.setSize(w, h, false)
      state.render()
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(host)

    let dragging = false
    let lastX = 0
    let lastY = 0

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.button !== 1) return
      dragging = true
      lastX = e.clientX
      lastY = e.clientY
      host.setPointerCapture(e.pointerId)
    }
    const onMove = (e: PointerEvent) => {
      if (!dragging) return
      const dx = e.clientX - lastX
      const dy = e.clientY - lastY
      lastX = e.clientX
      lastY = e.clientY
      state.yaw -= dx * 0.01
      state.pitch = Math.max(-1.54, Math.min(1.56, state.pitch + dy * 0.01))
      state.render()
    }
    const onUp = (e: PointerEvent) => {
      if (!dragging) return
      dragging = false
      if (host.hasPointerCapture(e.pointerId)) host.releasePointerCapture(e.pointerId)
    }
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const factor = e.deltaY > 0 ? 1.12 : 0.89
      state.dist = Math.max(Math.max(40, state.radius * 0.8), Math.min(15000, state.dist * factor))
      state.render()
    }

    host.addEventListener('pointerdown', onDown)
    host.addEventListener('pointermove', onMove)
    host.addEventListener('pointerup', onUp)
    host.addEventListener('pointercancel', onUp)
    host.addEventListener('wheel', onWheel, { passive: false })

    return () => {
      ro.disconnect()
      host.removeEventListener('pointerdown', onDown)
      host.removeEventListener('pointermove', onMove)
      host.removeEventListener('pointerup', onUp)
      host.removeEventListener('pointercancel', onUp)
      host.removeEventListener('wheel', onWheel)
      disposeGroup(content)
      disposeGroup(helpers)
      disposeGroup(guide)
      renderer.dispose()
      if (renderer.domElement.parentNode === host) host.removeChild(renderer.domElement)
      sceneRef.current = null
    }
  }, [])

  const routeKind = routePreview?.kind
  const routeDiameter = routePreview?.diameter
  const routeColor = routePreview?.color

  useEffect(() => {
    const hasRoute = routeKind !== undefined && routeDiameter !== undefined && routeColor !== undefined
    const entry = getCatalogEntry(type, customId)
    const previewObj: SceneObject = {
      id: 'preview',
      name: '',
      category: entry.category,
      type,
      ...(type === 'custom' && customId ? { customId } : {}),
      pos: [0, 0, 0],
      rot: [0, 0, 0],
      params,
      color,
      ...(opacity < 0.999 ? { opacity } : {}),
      ...(sourcePartIds?.length ? { sourcePartIds } : {}),
    }

    if (invalid && !hasRoute) {
      const est = objectSize(previewObj, existingParts)
      setDims(est)
      return
    }

    const st = sceneRef.current
    if (!st) {
      setDims(hasRoute ? [340, 100, 50] : objectSize(previewObj, existingParts))
      return
    }

    disposeGroup(st.content)
    disposeGroup(st.helpers)

    const mesh = hasRoute
      ? member(makeSampleRoutePart(routeKind, routeDiameter, routeColor))
      : buildSceneObjectMesh(previewObj, false, { fine: false, customDefinition }, existingParts)
    st.content.add(mesh)

    const box = new T.Box3().setFromObject(mesh)
    if (box.isEmpty()) box.setFromCenterAndSize(new T.Vector3(), new T.Vector3(1, 1, 1))
    const center = new T.Vector3()
    const size = new T.Vector3()
    const sphere = new T.Sphere()
    box.getCenter(center)
    box.getSize(size)
    box.getBoundingSphere(sphere)

    const nextDims: [number, number, number] = [
      Math.max(0.1, size.x),
      Math.max(0.1, size.y),
      Math.max(0.1, size.z),
    ]
    setDims(nextDims)

    const maxDim = Math.max(nextDims[0], nextDims[1], nextDims[2], 40)
    const step = chooseGridStep(maxDim)
    setGridStep(step)

    const gridSpan = Math.max(step * 12, Math.ceil(maxDim / step) * step + step * 4)
    const divisions = Math.max(8, Math.round(gridSpan / step))
    const grid = new T.GridHelper(gridSpan, divisions, 0x3b4252, 0x232732)
    grid.rotation.x = Math.PI / 2
    grid.position.set(center.x, center.y, box.min.z - 0.3)
    st.helpers.add(grid)

    const bboxGeo = new T.EdgesGeometry(new T.BoxGeometry(nextDims[0], nextDims[1], nextDims[2]))
    const bboxLines = new T.LineSegments(
      bboxGeo,
      new T.LineBasicMaterial({ color: 0x6f7c95, transparent: true, opacity: 0.3 }),
    )
    bboxLines.position.copy(center)
    st.helpers.add(bboxLines)

    const axesHelper = new T.AxesHelper(Math.max(step * 1.4, maxDim * 0.28))
    axesHelper.position.set(box.min.x - step * 0.35, box.min.y - step * 0.35, box.min.z)
    st.helpers.add(axesHelper)

    const activeKey = hasRoute ? 'route:' + routeKind : 'obj:' + type + (customId ? ':' + customId : '')
    st.target.copy(center)
    st.radius = Math.max(20, sphere.radius)
    const idealDist = st.fitDist(st.radius)
    if (st.lastKey !== activeKey) {
      st.lastKey = activeKey
      st.dist = idealDist
    } else if (idealDist * 0.85 > st.dist) {
      st.dist = idealDist
    }
    st.render()
  }, [type, customId, customDefinition, params, color, opacity, invalid, sourcePartIds, existingParts, routeKind, routeDiameter, routeColor])

  useEffect(() => {
    const st = sceneRef.current
    if (!st) return
    disposeGroup(st.guide)
    if (hoveredParamKey && !invalid && routeKind === undefined) {
      const entry = getCatalogEntry(type, customId)
      const previewObj: SceneObject = {
        id: 'preview',
        name: '',
        category: entry.category,
        type,
        ...(type === 'custom' && customId ? { customId } : {}),
        pos: [0, 0, 0],
        rot: [0, 0, 0],
        params,
        color,
        ...(sourcePartIds?.length ? { sourcePartIds } : {}),
      }
      const res = buildParamHoverGuide(previewObj, hoveredParamKey, existingParts)
      if (res) st.guide.add(res.group)
    }
    st.render()
  }, [type, customId, params, hoveredParamKey, invalid, sourcePartIds, existingParts, routeKind, color])

  return (
    <div className="catalog-preview">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] bg-[#15171c] px-3 py-[10px]">
        <div className="preview-dims" aria-label="Габариты превью">
          <span className="axis-x">X {fmt(dims[0], 1)}</span>
          <em>×</em>
          <span className="axis-y">Y {fmt(dims[1], 1)}</span>
          <em>×</em>
          <span className="axis-z">Z {fmt(dims[2], 1)}</span>
          <small>мм</small>
        </div>
        <div className="preview-views inline-flex gap-1">
          {(
            [
              ['iso', 'Изо'],
              ['front', 'Перед'],
              ['side', 'Бок'],
              ['top', 'Верх'],
            ] as const
          ).map(([preset, title]) => (
            <button
              key={preset}
              type="button"
              onClick={() => sceneRef.current?.frame(preset)}
            >
              {title}
            </button>
          ))}
        </div>
      </div>

      <div
        ref={hostRef}
        className="preview-stage"
        onDoubleClick={() => sceneRef.current?.frame()}
        title="Перетащите для вращения · Колесо для масштаба · Двойной клик вписывает объект"
      >
        {noGL && <div className="preview-fallback">3D-превью недоступно без WebGL</div>}
        {invalid && !noGL && <div className="preview-invalid">Проверьте параметры</div>}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-[var(--line)] bg-[#15171c] px-3 py-2 text-[11px] text-[var(--muted)]">
        <span>Сетка {gridStep} мм</span>
        <span>ЛКМ — вращение · Колесо — зум</span>
      </div>
    </div>
  )
}
