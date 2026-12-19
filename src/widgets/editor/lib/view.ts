import * as T from 'three'
import { chainCircle, driveTarget, endPoints, fitEnds, twoPoint, endLabel } from '@/entities/project'
import { driveError } from '@/entities/project/catalog'
import type { CutMesh } from '@/entities/project/geometry'
import { fit, iso, lighting, member, release } from '@/entities/project/geometry'
import { mirrored, near, reversePath, toPath } from '@/entities/project/geometry'
import { findGuide, findMeasurementSnap, paintGuides } from './guides'
import { buildParamHoverGuide, buildPartParamHoverGuide, type PartHoverParam } from '@/entities/project/ui'
import {
  controls,
  partLength,
  bezier,
  segments,
  type Knot,
  type Path,
  type Symmetry,
  center,
  partCenter,
  mirrorPart,
  pinAt,
  syncAll,
  fmt,
  lengthOf,
  rolledUp,
  profileAngle,
  startTangent,
  sideAxes,
  transform,
  validPart,
  validSceneObject,
  vec,
  xyz,
  type Coord,
  type ObjectLink,
  type ObjectLinkNode,
  type Part,
  type PinGroup,
  type Profile,
  type SceneObject,
  type CustomObjectDef,
  type CustomSnapPoint,
} from '@/entities/project'
import { getCustomObjectDef } from '@/entities/project/catalog'
import {
  buildSceneObjectMesh,

  mirrorSceneObject,
  objectBasis,
  objectSnapPoints,
  rollSceneObjects,

  syncObjectMirrors,
  transformSceneObjects,
} from '@/entities/project/catalog'
import {
  addObjectLink,
  connectedObjectIds,
  findMagneticNodeSnap,
  findMagneticObjectSnap,
  linkedObjectNodes,
  removeObjectNodeLinks,
  syncObjectLinks,
  syncLinkedEndpoints,
  type MagneticSnapMatch,
} from '@/entities/project'
import {
  applyObjectNodeDrag,
  objectHasNodeHandles,
  objectNodeHandles,
  projectDeltaOntoHandle,
  type ObjectNodeHandle,
} from '@/entities/project/geometry'
import {
  buildSectionContours,
  computeModelBounds,
  computeSectionPlane,
  type SectionConfig,
} from '@/features/inspect-project'

import { layoutPointDimension, type MeasurementBounds, type MeasurementOverlay, type MeasurementPlane } from '@/features/inspect-project'

import { axes, normal, type Plane } from '@/shared/lib/viewport'

export type Tool = 'select' | 'line' | 'curve' | 'measure' | 'pen' | 'place'
export type GizmoSpace = 'world' | 'local' | 'ref'
export type MoveTarget = 'part' | 'node'
export type AssemblyVisualState = {
  active: boolean
  currentId?: string
  doneIds: Set<string>
  ghostFuture: boolean
}
export const profileAxis = 3
export type Rotation = { axis: number; value: string; dragOnly: boolean; roll?: number }
const vectors = axes.map((_, i) => new T.Vector3().setComponent(i, 1))
export type Settings = {
  plane: Plane
  height: number
  step: number
  snap: boolean
  grid: boolean
  lines: boolean
}
type State = Settings & {
  cuts: Map<string, CutMesh>
  parts: Part[]
  objects: SceneObject[]
  selected: Set<string>
  tool: Tool
  profile: Profile
  placing?: Omit<SceneObject, 'id' | 'pos'>
  placingTwoPoint?: boolean
  symmetry: Symmetry
  pickMode: '' | 'symmetry' | 'refEdge' | 'plateLines' | 'linkObject' | 'linkObjectKeepPos'
  gizmoSpace: GizmoSpace
  moveTarget: MoveTarget
  pins: PinGroup[]
  links: ObjectLink[]
  constructionPoints?: CustomSnapPoint[]
  section?: SectionConfig
  assembly?: AssemblyVisualState
  measurementOverlays?: MeasurementOverlay[]
  measurePlane?: MeasurementPlane
  measureNavigate?: boolean
  selectedMeasurementId?: string
  onMeasureItem?: (id: string) => void
  onMeasurePoints?: (points?: [Coord, Coord]) => void
  onSectionOffset?: (offset: number) => void
  inspectKinematics?: boolean
  onWheelBump?: (wheelId: string, deltaZ: number, phase: 'start' | 'move' | 'end') => void
  select: (sel: Set<string>) => void
  add: (points: Coord[], knots?: Knot[], closed?: boolean) => void
  addObject: (
    pos: Coord,
    snapLink?: { fromNode: string; fromSnapId?: string; to: ObjectLinkNode; toLabel: string; toName: string },
  ) => void
  addByEndpoints?: (
    bot: Coord,
    top: Coord,
    botLink?: { fromNode: string; fromSnapId?: string; to: ObjectLinkNode; toLabel: string; toName: string },
    topLink?: { fromNode: string; fromSnapId?: string; to: ObjectLinkNode; toLabel: string; toName: string },
  ) => void
  continuing?: Part
  continueFromStart?: boolean
  count: (n: number) => void
  node: (i: number, focus?: boolean, mode?: boolean | 'toggle') => void
  active: number
  selectedNodes?: Set<number>
  activeCornerId?: string
  onCornerEdit?: (partId: string, cornerId: string) => void
  edit: (parts: Part[], objects?: SceneObject[], newLinks?: ObjectLink[]) => void
  message: (text: string) => void
  status: (text: string) => void
  rotation: (rotation?: Rotation) => void
  coords: (v: Coord) => void
  cancel: () => void
  onPlane: (plane: Plane) => void
  onSymmetryOrigin: (origin: Coord) => void
  onRefEdge: (name: string) => void
  onTogglePlatePart?: (partId: string) => void
  onLinkPick?: (kind: 'object' | 'part', id: string) => void
  onPickCancel: () => void
  onZoomSteps?: (moveStep: number, angleStep: number) => void
  hoveredParam?: { objectId: string; key: string } | null
  hoveredPartParam?: PartHoverParam | null
}
type Motion = {
  rotate: boolean
  start: T.Vector2
  axis: number
  customAxis?: T.Vector3
  axisLabel?: string
  value: string
  point: number
  points?: Set<number>
  drag: boolean
  split?: boolean
  delta: T.Vector3
  angle: number
  dragOnly: boolean
  baseAngle: number
  editing?: boolean
}
function line(points: T.Vector3[], color: string, always = false) {
  const l = new T.Line(
    new T.BufferGeometry().setFromPoints(points),
    new T.LineBasicMaterial({ color, depthTest: !always, transparent: always }),
  )
  if (always) l.renderOrder = 10
  return l
}
const round = (a: number, s: number) => Math.round(a / s) * s
const clean = (n: number) => Math.round(n * 1e8) / 1e8

export function adaptiveMoveStep(baseStep: number, zoom: number): number {
  const base = Number.isFinite(baseStep) && baseStep > 0 ? baseStep : 10
  const z = Math.max(zoom || 1, 0.005)
  let step = base
  const downFactors = [0.5, 0.4, 0.5]
  const upFactors = [2, 2.5, 2]
  const minStep = Math.max(0.001, base / 1000)
  const maxStep = Math.min(10000, base * 100)
  let i = 0
  while (step * z > 28 && step > minStep && i < 16) {
    step *= downFactors[i % 3]
    i++
  }
  i = 0
  while (step * z < 2.5 && step < maxStep && i < 16) {
    step *= upFactors[i % 3]
    i++
  }
  return Math.max(minStep, Math.min(maxStep, Number(step.toPrecision(6))))
}

export function adaptiveAngleStep(zoom: number): number {
  const z = Math.max(zoom || 1, 0.005)
  if (z >= 24) return 0.1
  if (z >= 12) return 0.2
  if (z >= 6) return 0.5
  if (z >= 3) return 1
  if (z >= 1.5) return 2
  if (z >= 0.3) return 5
  if (z >= 0.12) return 10
  return 15
}
function sameProfile(a: Profile, b: Profile) {
  return (
    a === b ||
    (a.round === b.round && a.w === b.w && a.h === b.h && a.t === b.t && a.color === b.color)
  )
}

function itemsCenter(parts: Part[], objects: SceneObject[]): T.Vector3 {
  if (!objects.length) return partCenter(parts)
  if (!parts.length && objects.length === 1) return vec(objects[0].pos)
  const box = new T.Box3()
  if (parts.length) box.expandByPoint(partCenter(parts))
  for (const p of parts) {
    for (const span of segments(p)) {
      if (span.length === 2) {
        box.expandByPoint(vec(span[0]))
        box.expandByPoint(vec(span[1]))
      } else {
        for (const pt of bezier(span).getPoints(16)) box.expandByPoint(pt)
      }
    }
  }
  for (const o of objects) box.expandByPoint(vec(o.pos))
  return box.isEmpty() ? new T.Vector3(0, 0, 0) : box.getCenter(new T.Vector3())
}

export class View {
  private renderer: T.WebGLRenderer
  private scene = new T.Scene()
  private camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 50000)
  private objects = new T.Group()
  private handles = new T.Group()
  private lattice = new T.Group()
  private ghost = new T.Group()
  private penHover = new T.Group()
  private rotationGuide = new T.Group()
  private drawGuide = new T.Group()
  private snapGuide = new T.Group()
  private constructionMarks = new T.Group()
  private symmetryGroup = new T.Group()
  private gizmo3d = new T.Group()
  private moveGuide = new T.Group()
  private paramGuide = new T.Group()
  private sectionVisual = new T.Group()
  private sectionContours = new T.Group()
  private measurementLines = new T.Group()
  private measurementLabels = document.createElement('div')
  private fixedLength = 0
  private ray = new T.Raycaster()
  private observer: ResizeObserver
  private width = 0
  private height = 0
  private pos = new T.Vector2()
  private down?: {
    from: T.Vector2
    last: T.Vector2
    id?: string
    point: number
    gizmoAxis: number
    mode: number
    shift: boolean
    pen?: Coord
    separate?: boolean
    cornerId?: string
    cornerPartId?: string
    toggleNodeOnClick?: number
    collapseNodeOnClick?: number
  }
  private draft: Coord[] = []
  private knots: Knot[] = []
  private penRedo: { pt: Coord; k: Knot }[] = []
  private motion?: Motion
  private measure?: Coord[]
  private cached = new Map<string, { part: Part; sel: boolean; mesh: T.Mesh; cut?: CutMesh }>()
  private cachedObjects = new Map<
    string,
    { obj: SceneObject; sel: boolean; group: T.Group; refParts?: (Part | undefined)[]; customDef?: CustomObjectDef }
  >()
  private gizmo: HTMLCanvasElement
  private guides: HTMLCanvasElement
  private marker: HTMLDivElement
  private pointer?: T.Vector3
  private drawAxis = -1
  private drawInput = ''
  private drawHeightOverride?: number
  private refBasis?: { axes: [T.Vector3, T.Vector3, T.Vector3]; name: string }
  private hoveredGizmo = -1
  private hoveredAxis?: { axis: number; sign: 1 | -1 }
  private gizmoHits: { axis: number; sign: 1 | -1; x: number; y: number; z: number }[] = []
  private gizmoDown?: { from: T.Vector2; last: T.Vector2; moved: boolean }
  private pendingMagneticSnap?: MagneticSnapMatch
  private lastReportedMoveStep?: number
  private lastReportedAngleStep?: number
  private sectionHandleHit?: { origin: T.Vector3; tip: T.Vector3; normal: T.Vector3 }
  private sectionDrag?: { startPos: T.Vector2; startOffset: number; origin: T.Vector3; normal: T.Vector3 }
  private wheelDrag?: { wheelId: string; startPos: T.Vector2; origin: T.Vector3 }
  private twoPointDraft?: {
    start: Coord
    snapLink?: { fromNode: string; fromSnapId?: string; to: ObjectLinkNode; toLabel: string; toName: string }
  }
  private lastShift = false
  private focusedSelected = false
  private raf = 0
  private touches = new Map<number, T.Vector2>()
  private state: State
  constructor(
    private canvas: HTMLCanvasElement,
    s: State,
  ) {
    this.state = s
    this.gizmo = canvas.parentElement!.querySelector('canvas.axes')!
    this.guides = canvas.parentElement!.querySelector('canvas.guides')!
    this.marker = canvas.parentElement!.querySelector('.snap-marker')!
    this.measurementLabels.className = 'measurement-labels'
    this.measurementLabels.setAttribute('aria-hidden', 'true')
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
    canvas.parentElement!.appendChild(this.measurementLabels)
    this.renderer.localClippingEnabled = true
    lighting(this.scene)
    this.lattice.renderOrder = -2
    this.scene.add(
      this.objects,
      this.handles,
      this.lattice,
      this.symmetryGroup,
      this.ghost,
      this.penHover,
      this.drawGuide,
      this.snapGuide,
      this.constructionMarks,
      this.moveGuide,
      this.paramGuide,
      this.rotationGuide,
      this.gizmo3d,
      this.sectionVisual,
      this.sectionContours,
      this.measurementLines,
    )
    this.camera.up.set(0, 0, 1)
    this.canvas.addEventListener('pointerdown', this.press)
    this.canvas.addEventListener('pointermove', this.move)
    this.canvas.addEventListener('pointerup', this.up)
    this.canvas.addEventListener('pointercancel', this.abortPointer)
    this.canvas.addEventListener('pointerleave', this.leave)
    this.canvas.addEventListener('wheel', this.wheel, { passive: false })
    this.gizmo.addEventListener('pointerdown', this.gizmoPress)
    this.gizmo.addEventListener('pointermove', this.gizmoMove)
    this.gizmo.addEventListener('pointerup', this.gizmoUp)
    this.gizmo.addEventListener('pointerleave', this.gizmoLeave)
    this.observer = new ResizeObserver(this.resize)
    this.observer.observe(canvas)
    this.resize()
    this.pos.set(this.width / 2, this.height / 2)
    this.rebuild(s.parts, s.objects)
    this.updateMeasurements()
    this.orient(s.parts.length || s.objects.length ? '3D' : s.plane)
  }
  destroy() {
    this.observer.disconnect()
    cancelAnimationFrame(this.raf)
    this.canvas.removeEventListener('pointerdown', this.press)
    this.canvas.removeEventListener('pointermove', this.move)
    this.canvas.removeEventListener('pointerup', this.up)
    this.canvas.removeEventListener('pointercancel', this.abortPointer)
    this.canvas.removeEventListener('pointerleave', this.leave)
    this.canvas.removeEventListener('wheel', this.wheel)
    this.gizmo.removeEventListener('pointerdown', this.gizmoPress)
    this.gizmo.removeEventListener('pointermove', this.gizmoMove)
    this.gizmo.removeEventListener('pointerup', this.gizmoUp)
    this.gizmo.removeEventListener('pointerleave', this.gizmoLeave)
    release(this.scene)
    this.renderer.dispose()
    this.measurementLabels.remove()
  }
  update(s: State) {
    const prev = this.state
    this.state = s
    if (prev.lines !== s.lines || prev.snap !== s.snap || prev.parts !== s.parts || prev.objects !== s.objects) {
      this.marker.hidden = true
      release(this.snapGuide)
    }
    if (prev.height !== s.height && this.draft.length > 0) this.drawHeightOverride = s.height
    if (prev.plane !== s.plane && this.draft.length > 0) this.drawHeightOverride = undefined
    if (prev.tool !== s.tool) {
      this.clear()
      if (s.tool === 'pen' && s.continuing) {
        const raw = toPath(s.continuing)
        const path = s.continueFromStart ? reversePath(raw) : raw
        this.draft = [...path.pts]
        this.knots = [...path.knots]
        s.count(this.draft.length)
        this.drawPen()
      }
    }
    if (prev.tool !== s.tool || prev.pickMode !== s.pickMode || Boolean(prev.onMeasureItem) !== Boolean(s.onMeasureItem) || Boolean(prev.measureNavigate) !== Boolean(s.measureNavigate)) {
      this.canvas.style.cursor = s.measureNavigate ? 'grab' : s.pickMode || s.onMeasureItem || s.tool !== 'select' ? 'crosshair' : 'default'
      if (s.measureNavigate) {
        this.marker.hidden = true
        release(this.snapGuide)
        release(this.drawGuide)
      }
      this.updateGizmo3d()
    }
    if (
      prev.measurementOverlays !== s.measurementOverlays ||
      prev.selectedMeasurementId !== s.selectedMeasurementId
    ) {
      this.updateMeasurements()
    }
    if (
      prev.parts !== s.parts ||
      prev.objects !== s.objects ||
      prev.constructionPoints !== s.constructionPoints ||
      prev.selected !== s.selected ||
      prev.active !== s.active ||
      prev.moveTarget !== s.moveTarget ||
      prev.continuing !== s.continuing
    ) {
      this.focusedSelected = false
      if (this.motion) this.clear()
      this.rebuild(s.parts, s.objects)
    } else if (
      prev.lines !== s.lines ||
      prev.cuts !== s.cuts ||
      prev.pins !== s.pins ||
      prev.links !== s.links ||
      prev.assembly !== s.assembly ||
      prev.activeCornerId !== s.activeCornerId
    ) {
      const t = this.motion ? this.transformed() : { parts: s.parts, objects: s.objects }
      this.rebuild(t.parts, t.objects)
    } else if (prev.gizmoSpace !== s.gizmoSpace || prev.inspectKinematics !== s.inspectKinematics) {
      this.updateGizmo3d()
    }
    if (prev.section !== s.section) {
      this.applySection()
    }
    if (prev.plane !== s.plane || prev.height !== s.height || prev.step !== s.step || prev.grid !== s.grid) {
      this.grid()
      this.notifyZoomSteps()
    }
    if (
      prev.hoveredParam !== s.hoveredParam ||
      prev.hoveredPartParam !== s.hoveredPartParam ||
      (s.hoveredParam && (prev.objects !== s.objects || prev.parts !== s.parts || prev.inspectKinematics !== s.inspectKinematics)) ||
      (s.hoveredPartParam && (prev.parts !== s.parts || prev.selected !== s.selected))
    ) {
      this.updateParamGuide()
    }
    if (prev.symmetry !== s.symmetry || prev.parts !== s.parts || prev.objects !== s.objects)
      this.updateSymmetryVisual()
    if (this.motion?.rotate && prev.plane !== s.plane && this.motion.axis !== profileAxis)
      this.chooseAxis(normal(s.plane))
    const profileChanged = !sameProfile(prev.profile, s.profile)
    if ((profileChanged || prev.symmetry !== s.symmetry) && s.tool === 'pen') this.drawPen()
    else if (
      (profileChanged || prev.symmetry !== s.symmetry || prev.placing !== s.placing) &&
      this.pointer
    )
      this.drawPreview(this.pointer)
  }
  private resize = () => {
    this.marker.hidden = true
    const w = this.canvas.clientWidth,
      h = this.canvas.clientHeight
    if (!w || !h) return
    this.width = w
    this.height = h
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.setSize(w, h, false)
    Object.assign(this.camera, { left: -w / 2, right: w / 2, top: h / 2, bottom: -h / 2 })
    this.camera.updateProjectionMatrix()
    this.grid()
    this.notifyZoomSteps()
    this.render()
  }
  screenshot(): string {
    this.renderer.render(this.scene, this.camera)
    return this.renderer.domElement.toDataURL('image/png')
  }
  private render() {
    if (!this.raf)
      this.raf = requestAnimationFrame(() => {
        this.raf = 0
        if (this.motion?.rotate) this.drawRotationGuide(this.motion)
        this.renderer.render(this.scene, this.camera)
        this.state.measurementOverlays?.forEach(({ anchor }, i) => {
          const label = this.measurementLabels.children[i] as HTMLElement | undefined
          if (!label) return
          const { x, y } = this.project(vec(anchor))
          label.hidden = x < 0 || y < 0 || x > this.width || y > this.height
          label.style.left = `${x}px`
          label.style.top = `${y}px`
        })
        if (this.state.lines)
          paintGuides(
            this.guides,
            Array.from(this.cached.values(), (e) => e.part),
            this.state.selected,
            this.project,
          )
        this.axesWidget()
      })
  }
  measurementBounds(id: string): MeasurementBounds | undefined {
    const item = this.cached.get(id)?.mesh ?? this.cachedObjects.get(id)?.group
    if (!item) return
    item.updateWorldMatrix(true, true)
    const box = new T.Box3().setFromObject(item, true)
    if (!box.isEmpty()) return { min: xyz(box.min), max: xyz(box.max) }
  }
  allMeasurementBounds(): { map: Map<string, MeasurementBounds>; boxes: MeasurementBounds[] } {
    const map = new Map<string, MeasurementBounds>()
    const boxes: MeasurementBounds[] = []
    for (const [id, entry] of this.cached) {
      if (entry.part.hidden) continue
      entry.mesh.updateWorldMatrix(true, true)
      const box = new T.Box3().setFromObject(entry.mesh, true)
      if (!box.isEmpty()) {
        const b = { min: xyz(box.min), max: xyz(box.max) }
        map.set(id, b)
        boxes.push(b)
      }
    }
    for (const [id, entry] of this.cachedObjects) {
      if (entry.obj.hidden) continue
      entry.group.updateWorldMatrix(true, true)
      const box = new T.Box3().setFromObject(entry.group, true)
      if (!box.isEmpty()) {
        const b = { min: xyz(box.min), max: xyz(box.max) }
        map.set(id, b)
        boxes.push(b)
      }
    }
    return { map, boxes }
  }
  viewDirection(): Coord {
    return xyz(this.camera.getWorldDirection(new T.Vector3()))
  }
  private drawDimensionAnnotation(
    group: T.Group,
    p1: T.Vector3,
    p2: T.Vector3,
    q1: T.Vector3,
    q2: T.Vector3,
    color: string,
    highlight = false,
  ) {
    this.dot(p1, group, color, -1)
    this.dot(p2, group, color, -1)

    const dimVec = q2.clone().sub(q1)
    const dimLen = dimVec.length()

    for (const [p, q] of [
      [p1, q1],
      [p2, q2],
    ] as const) {
      const ext = q.clone().sub(p)
      const extLen = ext.length()
      if (extLen > 0.5) {
        const over = q.clone().addScaledVector(ext.normalize(), Math.min(8, Math.max(4, extLen * 0.12)))
        const witness = new T.Line(
          new T.BufferGeometry().setFromPoints([p, over]),
          new T.LineBasicMaterial({ color, transparent: true, opacity: highlight ? 0.88 : 0.62, depthTest: true }),
        )
        witness.renderOrder = 14
        group.add(witness)
      }
    }

    if (dimLen > 0.5) {
      const dimLine = line([q1, q2], color, false)
      dimLine.renderOrder = 15
      group.add(dimLine)

      const dir = dimVec.clone().divideScalar(dimLen)
      const ext1 = q1.clone().sub(p1)
      const ext2 = q2.clone().sub(p2)
      let tickNormal =
        ext1.lengthSq() > 0.25 ? ext1.normalize() : ext2.lengthSq() > 0.25 ? ext2.normalize() : new T.Vector3(0, 0, 1)
      if (Math.abs(tickNormal.dot(dir)) > 0.95) {
        tickNormal = new T.Vector3(0, 0, 1).cross(dir)
        if (tickNormal.lengthSq() < 1e-4) tickNormal = new T.Vector3(1, 0, 0)
        else tickNormal.normalize()
      }
      const arrowLen = Math.min(14, Math.max(5, dimLen * 0.09))
      const arrowHalfW = arrowLen * 0.35
      for (const [tip, inward] of [
        [q1, dir],
        [q2, dir.clone().negate()],
      ] as const) {
        const base = tip.clone().addScaledVector(inward, arrowLen)
        const arrow = line(
          [
            base.clone().addScaledVector(tickNormal, arrowHalfW),
            tip,
            base.clone().addScaledVector(tickNormal, -arrowHalfW),
          ],
          color,
          false,
        )
        arrow.renderOrder = 15
        group.add(arrow)
      }
    }
  }
  private updateMeasurements() {
    release(this.measurementLines)
    this.measurementLabels.replaceChildren()
    for (const { id, bounds, points, qPoints, label } of this.state.measurementOverlays ?? []) {
      const selected = id === this.state.selectedMeasurementId
      const color = selected ? '#ffca28' : '#72deef'
      if (bounds) {
        const outline = new T.Box3Helper(new T.Box3(vec(bounds.min), vec(bounds.max)), color)
        if (!Array.isArray(outline.material)) outline.material.depthTest = true
        outline.renderOrder = 16
        this.measurementLines.add(outline)
      } else if (points) {
        const [p1, p2] = points.map(vec)
        const [q1, q2] = (qPoints ?? points).map(vec)
        this.drawDimensionAnnotation(this.measurementLines, p1, p2, q1, q2, color, selected)
      }
      const element = document.createElement('span')
      if (selected) element.className = 'is-selected'
      element.textContent = label
      this.measurementLabels.appendChild(element)
    }
    this.render()
  }
  private gizmoCoords(e: PointerEvent) {
    const r = this.gizmo.getBoundingClientRect()
    return new T.Vector2(((e.clientX - r.left) / r.width) * 180, ((e.clientY - r.top) / r.height) * 180)
  }
  private hitAxisBubble(p: T.Vector2) {
    for (let i = this.gizmoHits.length - 1; i >= 0; i--) {
      const h = this.gizmoHits[i]
      if (Math.hypot(p.x - h.x, p.y - h.y) <= 18) return { axis: h.axis, sign: h.sign }
    }
    return undefined
  }
  private gizmoPress = (e: PointerEvent) => {
    if (e.button !== 0) return
    e.stopPropagation()
    this.gizmo.setPointerCapture(e.pointerId)
    const p = this.gizmoCoords(e)
    this.gizmoDown = { from: p.clone(), last: p.clone(), moved: false }
  }
  private gizmoMove = (e: PointerEvent) => {
    const p = this.gizmoCoords(e)
    if (this.gizmoDown) {
      const delta = p.clone().sub(this.gizmoDown.last)
      this.gizmoDown.last.copy(p)
      if (p.distanceTo(this.gizmoDown.from) > 4) this.gizmoDown.moved = true
      if (this.gizmoDown.moved) {
        this.orbit(delta.multiplyScalar(1.2))
        this.hoveredAxis = undefined
        this.axesWidget()
      }
      return
    }
    const hit = this.hitAxisBubble(p)
    const changed = hit?.axis !== this.hoveredAxis?.axis || hit?.sign !== this.hoveredAxis?.sign
    this.hoveredAxis = hit
    const labels = [
      ['Слева (-X)', 'Справа (+X)'],
      ['Спереди (-Y)', 'Сзади (+Y)'],
      ['Снизу (-Z)', 'Сверху (+Z)'],
    ]
    this.gizmo.title = hit ? labels[hit.axis][hit.sign > 0 ? 1 : 0] : 'Повернуть вид · Оси'
    this.gizmo.style.cursor = hit ? 'pointer' : 'grab'
    if (changed) this.axesWidget()
  }
  private gizmoUp = (e: PointerEvent) => {
    if (!this.gizmoDown) return
    const { moved } = this.gizmoDown
    this.gizmoDown = undefined
    if (!moved) {
      const hit = this.hitAxisBubble(this.gizmoCoords(e))
      if (hit) this.orientAxis(hit.axis, hit.sign)
    }
  }
  private gizmoLeave = () => {
    this.gizmoDown = undefined
    if (this.hoveredAxis) {
      this.hoveredAxis = undefined
      this.axesWidget()
    }
  }
  orientAxis(axis: number, sign: 1 | -1 = 1) {
    const pivot = this.orbitPivot()
    const currentView = this.camera.position.clone().sub(pivot).normalize()
    const targetDir = vectors[axis].clone().multiplyScalar(sign)
    if (currentView.dot(targetDir) > 0.995) sign = -sign as 1 | -1
    const dir = vectors[axis].clone().multiplyScalar(sign)
    const up = axis === 2 ? new T.Vector3(0, 1, 0) : new T.Vector3(0, 0, 1)
    this.camera.up.copy(up)
    this.camera.position.copy(pivot).addScaledVector(dir, 10000)
    this.camera.lookAt(pivot)
    this.camera.updateMatrixWorld()
    this.grid()
    this.notifyZoomSteps()
    this.updateGizmo3d()
    this.axesWidget()
    this.render()
    this.state.onPlane((['YZ', 'XZ', 'XY'] as const)[axis])
  }
  private axesWidget() {
    const c = this.gizmo.getContext('2d')!
    c.clearRect(0, 0, 180, 180)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    if (this.hoveredAxis || this.gizmoDown) {
      c.beginPath()
      c.arc(90, 90, 84, 0, Math.PI * 2)
      c.fillStyle = '#ffffff10'
      c.fill()
    }
    const inv = this.camera.quaternion.clone().invert()
    const items: { axis: number; sign: 1 | -1; x: number; y: number; z: number }[] = []
    for (let axis = 0; axis < 3; axis++) {
      for (const sign of [1, -1] as const) {
        const dir = vectors[axis].clone().multiplyScalar(sign).applyQuaternion(inv)
        items.push({ axis, sign, x: 90 + dir.x * 62, y: 90 - dir.y * 62, z: dir.z })
      }
    }
    items.sort((a, b) => a.z - b.z)
    this.gizmoHits = items
    const colors = ['#ef7372', '#61cf94', '#73aaff']
    for (const { axis, sign, x, y } of items) {
      const hovered = this.hoveredAxis?.axis === axis && this.hoveredAxis?.sign === sign
      const col = colors[axis]
      c.strokeStyle = col
      c.globalAlpha = sign > 0 ? 1 : hovered ? 0.9 : 0.45
      c.lineWidth = sign > 0 ? 4 : 2
      c.beginPath()
      c.moveTo(90, 90)
      c.lineTo(x, y)
      c.stroke()
      c.globalAlpha = 1
      if (sign > 0) {
        c.beginPath()
        c.arc(x, y, hovered ? 17 : 15, 0, Math.PI * 2)
        c.fillStyle = col
        c.fill()
        if (hovered) {
          c.strokeStyle = '#ffffff'
          c.lineWidth = 2.5
          c.stroke()
        }
        c.font = 'bold 22px Arial'
        c.fillStyle = '#101114'
        c.fillText(axes[axis], x, y + 1)
      } else {
        c.beginPath()
        c.arc(x, y, hovered ? 14 : 10, 0, Math.PI * 2)
        c.fillStyle = '#181a20'
        c.fill()
        c.strokeStyle = hovered ? '#ffffff' : col
        c.lineWidth = hovered ? 2.5 : 2.2
        c.stroke()
        if (hovered) {
          c.font = 'bold 14px Arial'
          c.fillStyle = col
          c.fillText('-' + axes[axis], x, y + 1)
        }
      }
    }
  }
  private moveStep() {
    return adaptiveMoveStep(this.state.step, this.camera?.zoom ?? 1)
  }
  private angleStep() {
    return adaptiveAngleStep(this.camera?.zoom ?? 1)
  }
  private notifyZoomSteps() {
    if (!this.state.onZoomSteps) return
    const ms = this.moveStep()
    const as = this.angleStep()
    if (ms !== this.lastReportedMoveStep || as !== this.lastReportedAngleStep) {
      this.lastReportedMoveStep = ms
      this.lastReportedAngleStep = as
      this.state.onZoomSteps(ms, as)
    }
  }
  private updateParamGuide() {
    release(this.paramGuide)
    const s = this.state
    if (this.motion) return
    if (s.hoveredParam) {
      const obj = s.objects.find((o) => o.id === s.hoveredParam!.objectId && !o.hidden)
      if (obj) {
        const res = buildParamHoverGuide(obj, s.hoveredParam.key, s.parts)
        if (res) {
          this.paramGuide.add(res.group)
          this.showMarker(res.worldFocus, res.label)
          this.render()
          return
        }
      }
    } else if (s.hoveredPartParam) {
      const selParts = s.parts.filter((pt) => s.selected.has(pt.id) && !pt.hidden)
      if (selParts.length) {
        const res = buildPartParamHoverGuide(selParts, s.hoveredPartParam)
        if (res) {
          this.paramGuide.add(res.group)
          this.showMarker(res.worldFocus, res.label)
          this.render()
          return
        }
      }
    }
    this.marker.hidden = true
    this.render()
  }
  private grid() {
    release(this.lattice)
    if (!this.state.grid) {
      this.render()
      return
    }
    const { step, plane, height } = this.state
    let size = step
    const downFactors = [0.5, 0.4, 0.5]
    let d = 0
    while (size * this.camera.zoom > 72 && size > 0.01 && d < 12) {
      size *= downFactors[d % 3]
      d++
    }
    while (size * this.camera.zoom < 13) size *= 2
    const indices = [0, 1, 2].filter((i) => i !== normal(plane))
    const target = this.target()
    for (let i = 0; i < 2; i++) {
      const a = indices[i],
        b = indices[1 - i]
      const mid = Math.round(target.getComponent(a) / size)
      const colors = ['#943d45', '#367552', '#365c97']
      const points: T.Vector3[][] = [[], [], []]
      const range = Math.max(80, Math.ceil(Math.max(this.width, this.height) / (this.camera.zoom * size)))
      for (let j = mid - range; j <= mid + range; j++) {
        const start = vectors[normal(plane)]
          .clone()
          .multiplyScalar(height)
          .setComponent(a, j * size)
        const offset = target.getComponent(b)
        points[j === 0 ? 2 : j % 5 === 0 ? 1 : 0].push(
          start.clone().setComponent(b, offset - range * size),
          start.setComponent(b, offset + range * size),
        )
      }
      points.forEach((pts, k) => {
        if (!pts.length) return
        this.lattice.add(
          new T.LineSegments(
            new T.BufferGeometry().setFromPoints(pts),
            new T.LineBasicMaterial({ color: [0x282b32, 0x353942, colors[b]][k], depthWrite: false }),
          ),
        )
      })
    }
    this.render()
  }
  private target() {
    return this.camera.position.clone().addScaledVector(this.camera.getWorldDirection(new T.Vector3()), 10000)
  }
  private orbitPivot() {
    const selectedParts = this.state.parts.filter((p) => this.state.selected.has(p.id))
    const selectedObjects = this.state.objects.filter((o) => this.state.selected.has(o.id))
    if (selectedParts.length || selectedObjects.length) return itemsCenter(selectedParts, selectedObjects)
    const visibleParts = this.state.parts.filter((p) => !p.hidden)
    const visibleObjects = this.state.objects.filter((o) => !o.hidden)
    return itemsCenter(visibleParts, visibleObjects)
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
    this.camera.position.copy(d).multiplyScalar(10000)
    this.camera.lookAt(0, 0, 0)
    this.frame(false)
  }
  frame(focusSelected = false) {
    this.marker.hidden = true
    release(this.snapGuide)
    release(this.rotationGuide)
    const selectedParts = this.state.parts.filter((p) => this.state.selected.has(p.id) && !p.hidden)
    const selectedObjects = this.state.objects.filter((o) => this.state.selected.has(o.id) && !o.hidden)
    if (focusSelected && (selectedParts.length || selectedObjects.length) && !this.focusedSelected) {
      const box = new T.Group()
      for (const p of selectedParts) {
        const entry = this.cached.get(p.id)
        if (entry) box.add(entry.mesh.clone())
      }
      for (const o of selectedObjects) {
        const entry = this.cachedObjects.get(o.id)
        if (entry) box.add(entry.group.clone())
      }
      if (box.children.length) {
        fit(this.camera, box, 0.65)
        this.focusedSelected = true
      }
    } else {
      this.focusedSelected = false
      if (this.objects.children.length) fit(this.camera, this.objects, 0.75)
      else {
        this.camera.position.copy(this.camera.getWorldDirection(new T.Vector3())).multiplyScalar(-10000)
        this.camera.zoom = Math.min(this.width / 2100, this.height / 1300)
        this.camera.updateProjectionMatrix()
      }
    }
    this.grid()
    this.notifyZoomSteps()
    this.updateGizmo3d()
    this.axesWidget()
    this.render()
  }
  private rebuild(parts: Part[], objects: SceneObject[] = this.state.objects) {
    this.objects.clear()
    release(this.handles)
    release(this.constructionMarks)
    for (const point of this.state.constructionPoints ?? []) {
      this.dot(vec(point.pos), this.constructionMarks, '#63ecbf', -1)
    }
    const { selected } = this.state
    const movingPeers = new Set<string>()
    if (this.motion) {
      for (const p of parts) {
        if (selected.has(p.id) && p.mirror) movingPeers.add(p.mirror.peer)
      }
      for (const o of objects) {
        if (selected.has(o.id) && o.mirror) movingPeers.add(o.mirror.peer)
      }
      for (const g of this.state.pins) {
        if (g.nodes.some((n) => selected.has(n.part) || movingPeers.has(n.part))) {
          for (const n of g.nodes) movingPeers.add(n.part)
        }
      }
      for (const p of parts) {
        if (movingPeers.has(p.id) && p.mirror) movingPeers.add(p.mirror.peer)
      }
    }
    const asm = this.state.assembly
    const assemblyRole = (id: string): 'done' | 'current' | 'future' | null => {
      if (!asm?.active) return null
      if (asm.currentId === id) return 'current'
      if (asm.doneIds.has(id)) return 'done'
      return 'future'
    }
    const next: typeof this.cached = new Map()
    for (const p of parts) {
      if (
        p.hidden ||
        this.state.continuing?.id === p.id ||
        this.state.continuing?.mirror?.peer === p.id
      )
        continue
      const cached = this.cached.get(p.id),
        sel = selected.has(p.id)
      const cut = this.motion && (sel || movingPeers.has(p.id)) ? undefined : this.state.cuts.get(p.id)
      const entry =
        cached && cached.part === p && cached.sel === sel && cached.cut === cut
          ? cached
          : { part: p, sel, cut, mesh: member(p, sel, cut) }
      if (entry === cached) this.cached.delete(p.id)
      next.set(p.id, entry)
      const role = assemblyRole(p.id)
      if (role === 'future' && !asm!.ghostFuture) continue
      const material = entry.mesh.material
      if (material instanceof T.MeshPhongMaterial)
        material.color.set(p.color).multiplyScalar(this.state.lines && !sel ? 0.24 : 1)
      this.applyAssemblyAppearance(entry.mesh, role)
      this.objects.add(entry.mesh)
      if (!asm && selected.has(p.id) && selected.size === 1) {
        p.pts.forEach((pt, i) => {
          if (pinAt(this.state.pins, p.id, i)) this.ring(vec(pt), this.handles, '#59efb4')
        })
        if (p.knots) {
          this.penMarkers(
            { ...p, knots: p.knots },
            this.handles,
            this.state.active,
            this.state.moveTarget === 'node' ? this.state.selectedNodes : undefined,
          )
          for (const c of p.corners ?? []) {
            if (c.start < 0 || c.start + c.count > p.pts.length) continue
            const isEditing = this.state.activeCornerId === c.id
            if (c.mode === 'cut') {
              this.ring(vec(c.origin), this.handles, isEditing ? '#63ecff' : '#ff9f43')
            } else {
              const origV = vec(c.origin)
              const t1 = vec(p.pts[c.start])
              const t2 = vec(p.pts[c.start + c.count - 1])
              this.handles.add(line([t1, origV], '#ff9f43', true), line([origV, t2], '#ff9f43', true))
              this.dot(origV, this.handles, isEditing ? '#63ecff' : '#ff9f43', -1)
            }
          }
          continue
        }
        const pts = p.pts.map(vec)
        if (pts.length === 4) {
          this.handles.add(line(pts.slice(0, 2), '#fff4bf', true), line(pts.slice(2), '#fff4bf', true))
        }
        pts.forEach((v, i) =>
          this.dot(
            v,
            this.handles,
            this.state.moveTarget === 'node' && (i === this.state.active || this.state.selectedNodes?.has(i))
              ? '#63ecff'
              : i === 0 || i === pts.length - 1
                ? '#ffffff'
                : '#ffca28',
            i,
          ),
        )
      }
    }
    for (const { mesh } of this.cached.values()) release(mesh)
    this.cached = next

    const partById = new Map(parts.map((pt) => [pt.id, pt]))
    const nextObjects: typeof this.cachedObjects = new Map()
    for (const o of objects) {
      if (o.hidden) continue
      const cached = this.cachedObjects.get(o.id),
        sel = selected.has(o.id)
      const refParts = o.sourcePartIds?.length ? o.sourcePartIds.map((id) => partById.get(id)) : undefined
      const sameRefs =
        (!refParts && !cached?.refParts) ||
        (refParts !== undefined &&
          cached?.refParts !== undefined &&
          refParts.length === cached.refParts.length &&
          refParts.every((rp, idx) => rp === cached.refParts![idx]))
      const customDef = o.type === 'custom' ? getCustomObjectDef(o.customId) : undefined
      const entry =
        cached && cached.obj === o && cached.sel === sel && sameRefs && cached.customDef === customDef
          ? cached
          : { obj: o, sel, refParts, customDef, group: buildSceneObjectMesh(o, sel, {}, parts) }
      if (entry === cached) this.cachedObjects.delete(o.id)
      nextObjects.set(o.id, entry)
      const role = assemblyRole(o.id)
      if (role === 'future' && !asm!.ghostFuture) continue
      entry.group.traverse((child) => {
        if (child instanceof T.Mesh && child.material instanceof T.MeshPhongMaterial) {
          const baseCol = (child.userData.baseColor as string | undefined) ?? o.color
          child.material.color.set(baseCol).multiplyScalar(this.state.lines && !sel ? 0.24 : 1)
        }
      })
      this.applyAssemblyAppearance(entry.group, role)
      this.objects.add(entry.group)
      if (!asm && sel && selected.size === 1) {
        const linkedNodes = linkedObjectNodes(this.state.links, o)
        if (twoPoint(o)) {
          this.dot(
            vec(o.pos),
            this.handles,
            this.state.moveTarget !== 'node' ? '#ffffff' : '#63ecff',
            -1,
          )
          const [bot, top] = endPoints(o)
          const eyeEntries: [T.Vector3, number, string][] = [
            [bot, 0, endLabel(o,0)],
            [top, 1, endLabel(o,1)],
          ]
          for (const [pt, idx, lbl] of eyeEntries) {
            this.dot(
              pt,
              this.handles,
              this.state.moveTarget === 'node' && this.state.active === idx ? '#ffffff' : '#ffca28',
              idx,
            )
            if (o.type === 'chain') {
              const circle = chainCircle(o,pt,idx)
              this.handles.add(line(circle, linkedNodes.has(lbl) ? '#59efb4' : '#ffca28',true))
            }
            if (linkedNodes.has(lbl)) this.ring(pt, this.handles, '#59efb4')
          }
        } else if (objectHasNodeHandles(o)) {
          const editable = objectNodeHandles(o, parts)
          const editableLabels = new Set(editable.map((h) => h.label))
          editable.forEach((h, idx) => {
            const lit = this.state.moveTarget === 'node' && this.state.active === idx
            this.dot(h.point, this.handles, lit ? '#63ecff' : '#ffca28', idx)
            if (linkedNodes.has(h.label)) this.ring(h.point, this.handles, '#59efb4')
          })
          for (const sp of objectSnapPoints(o, parts)) {
            if (editableLabels.has(sp.label) || sp.label === 'Центр') continue
            this.dot(sp.point, this.handles, '#ffca28', -1)
            if (linkedNodes.has(sp.snapId ?? sp.label)) this.ring(sp.point, this.handles, '#59efb4')
          }
        } else {
          for (const sp of objectSnapPoints(o, parts)) {
            this.dot(sp.point, this.handles, sp.label === 'Центр' ? '#63ecff' : '#ffca28', -1)
            if (linkedNodes.has(sp.snapId ?? sp.label)) this.ring(sp.point, this.handles, '#59efb4')
          }
        }
      }
    }
    for (const { group } of this.cachedObjects.values()) release(group)
    this.cachedObjects = nextObjects

    this.updateGizmo3d()
    this.applySection()
  }
  private applyAssemblyAppearance(root: T.Object3D, role: 'done' | 'current' | 'future' | null) {
    root.traverse((child) => {
      if (child instanceof T.Mesh) {
        const mats = Array.isArray(child.material) ? child.material : [child.material]
        for (const mat of mats) {
          if (!mat) continue
          if (mat.userData.origAssembly === undefined) {
            mat.userData.origAssembly = {
              transparent: mat.transparent,
              opacity: mat.opacity,
              depthWrite: mat.depthWrite,
              emissive:
                'emissive' in mat && (mat as T.MeshPhongMaterial).emissive instanceof T.Color
                  ? (mat as T.MeshPhongMaterial).emissive.getHex()
                  : undefined,
            }
          }
          const orig = mat.userData.origAssembly as {
            transparent: boolean
            opacity: number
            depthWrite: boolean
            emissive?: number
          }
          if (role === 'future') {
            if (!mat.transparent || mat.opacity !== 0.12 || mat.depthWrite) {
              mat.transparent = true
              mat.opacity = 0.12
              mat.depthWrite = false
              mat.needsUpdate = true
            }
            if (orig.emissive !== undefined && 'emissive' in mat) {
              ;(mat as T.MeshPhongMaterial).emissive.setHex(0x000000)
            }
          } else {
            const needUpdate =
              mat.transparent !== orig.transparent ||
              mat.opacity !== orig.opacity ||
              mat.depthWrite !== orig.depthWrite
            mat.transparent = orig.transparent
            mat.opacity = orig.opacity
            mat.depthWrite = orig.depthWrite
            if (needUpdate) mat.needsUpdate = true
            if (orig.emissive !== undefined && 'emissive' in mat) {
              ;(mat as T.MeshPhongMaterial).emissive.setHex(
                role === 'current' ? 0x1b3344 : orig.emissive,
              )
            }
          }
        }
      } else if (child instanceof T.LineSegments || child instanceof T.Line) {
        const mat = child.material
        if (mat instanceof T.LineBasicMaterial) {
          if (mat.userData.origOpacity === undefined) mat.userData.origOpacity = mat.opacity
          const origOp = mat.userData.origOpacity as number
          mat.opacity = role === 'future' ? Math.min(origOp, 0.06) : origOp
        }
      }
    })
  }
  private applySection() {
    release(this.sectionVisual)
    release(this.sectionContours)
    this.sectionHandleHit = undefined
    const sec = this.state.section
    const active = Boolean(sec?.enabled)
    const sp = sec && active ? computeSectionPlane(sec) : null
    const clipPlanes = sp ? [sp.plane] : null

    const setMatClip = (mat: T.Material) => {
      if (active) {
        if (mat.userData.origSide === undefined) mat.userData.origSide = mat.side
        mat.clippingPlanes = clipPlanes
        mat.clipShadows = true
        mat.side = T.DoubleSide
      } else {
        mat.clippingPlanes = null
        if (mat.userData.origSide !== undefined) mat.side = mat.userData.origSide
      }
      mat.needsUpdate = true
    }

    this.objects.traverse((child) => {
      if (child instanceof T.Mesh) {
        if (Array.isArray(child.material)) child.material.forEach(setMatClip)
        else if (child.material) setMatClip(child.material)
      }
    })

    if (active && sec && sp) {
      if (sec.showPlane) {
        const bounds = computeModelBounds(this.state.parts, this.state.objects)
        const cVec = vec(bounds.center)
        const planeCenter = cVec.clone().addScaledVector(sp.normal, -sp.normal.dot(cVec) + sec.offset)
        const halfSpan = Math.max(bounds.size[0], bounds.size[1], bounds.size[2]) * 0.62
        const c0 = planeCenter.clone().addScaledVector(sp.u, -halfSpan).addScaledVector(sp.v, -halfSpan)
        const c1 = planeCenter.clone().addScaledVector(sp.u, halfSpan).addScaledVector(sp.v, -halfSpan)
        const c2 = planeCenter.clone().addScaledVector(sp.u, halfSpan).addScaledVector(sp.v, halfSpan)
        const c3 = planeCenter.clone().addScaledVector(sp.u, -halfSpan).addScaledVector(sp.v, halfSpan)
        const quadGeo = new T.BufferGeometry().setFromPoints([c0, c1, c2, c0, c2, c3])
        const quadMat = new T.MeshBasicMaterial({
          color: '#9fb4c7',
          transparent: true,
          opacity: 0.11,
          side: T.DoubleSide,
          depthWrite: false,
        })
        const quad = new T.Mesh(quadGeo, quadMat)
        quad.renderOrder = 12
        const border = new T.LineLoop(
          new T.BufferGeometry().setFromPoints([c0, c1, c2, c3]),
          new T.LineBasicMaterial({ color: '#c8d6e5', transparent: true, opacity: 0.55 }),
        )
        border.renderOrder = 13
        const arrowLen = Math.max(130, halfSpan * 0.22)
        const tip = planeCenter.clone().addScaledVector(sp.normal, arrowLen)
        const arrowLine = line([planeCenter, tip], '#59efb4', true)
        arrowLine.renderOrder = 16
        this.sectionVisual.add(quad, border, arrowLine)
        this.dot(planeCenter, this.sectionVisual, '#ffffff', -1)
        this.dot(tip, this.sectionVisual, '#59efb4', -1)
        this.sectionHandleHit = { origin: planeCenter, tip, normal: sp.normal }
      }
      if (sec.showContours) {
        const contours = buildSectionContours(this.objects, sp.plane, sp.clipNormal)
        if (contours) this.sectionContours.add(contours)
      }
    }

    this.render()
  }
  private partBasis(p: Part, nodeIndex?: number): [T.Vector3, T.Vector3, T.Vector3] {
    const spans = segments(p)
    let t: T.Vector3
    if (nodeIndex !== undefined && p.knots && spans.length) {
      const idx = p.closed ? nodeIndex % spans.length : Math.min(nodeIndex, spans.length - 1)
      const span = spans[idx]
      t = vec(span[1]).sub(vec(span[0])).normalize()
    } else {
      t = startTangent(p)
    }
    const { u, v } = sideAxes(p, t)
    return [t.clone().normalize(), u.clone().normalize(), v.clone().normalize()]
  }
  private activeObjectHandle(
    s = this.state,
  ): { obj: SceneObject; handle: ObjectNodeHandle; index: number } | null {
    if (s.assembly || s.moveTarget !== 'node' || s.selected.size !== 1) return null
    if (s.parts.some((p) => s.selected.has(p.id))) return null
    const obj = s.objects.find((o) => s.selected.has(o.id))
    if (!obj || !objectHasNodeHandles(obj)) return null
    const handles = objectNodeHandles(obj, s.parts)
    if (!handles.length) return null
    const index = Math.max(0, Math.min(s.active, handles.length - 1))
    return { obj, handle: handles[index], index }
  }
  private moveAxes(): { axes: T.Vector3[]; labels: string[]; colors: string[] } {
    const paramNode = this.activeObjectHandle()
    if (paramNode) {
      return {
        axes: paramNode.handle.axes.map((a) => a.clone()),
        labels: [...paramNode.handle.axisLabels],
        colors: [...paramNode.handle.axisColors],
      }
    }
    const selectedParts = this.state.parts.filter((p) => this.state.selected.has(p.id))
    const selectedObjects = this.state.objects.filter((o) => this.state.selected.has(o.id))
    if (this.state.gizmoSpace === 'local' && selectedParts.length) {
      const nodeIdx = selectedParts.length === 1 && this.state.moveTarget === 'node' ? this.state.active : undefined
      return {
        axes: this.partBasis(selectedParts[0], nodeIdx),
        labels: ['Вдоль', 'Грань 1', 'Грань 2'],
        colors: ['#ffca28', '#ef7372', '#61cf94'],
      }
    }
    if (this.state.gizmoSpace === 'local' && selectedObjects.length) {
      return {
        axes: objectBasis(selectedObjects[0]),
        labels: ['Лок. X', 'Лок. Y', 'Лок. Z'],
        colors: ['#ef7372', '#61cf94', '#73aaff'],
      }
    }
    if (this.state.gizmoSpace === 'ref' && this.refBasis) {
      return {
        axes: this.refBasis.axes,
        labels: ['Вдоль грани', 'Грань 1', 'Грань 2'],
        colors: ['#ffca28', '#ef7372', '#61cf94'],
      }
    }
    return {
      axes: [vectors[0].clone(), vectors[1].clone(), vectors[2].clone()],
      labels: ['X', 'Y', 'Z'],
      colors: ['#ef7372', '#61cf94', '#73aaff'],
    }
  }
  private selectedNodeIndices(p: Part, override?: Set<number>): number[] {
    const src = override ?? this.state.selectedNodes
    if (src?.size) {
      const valid = [...src].filter((i) => i >= 0 && i < p.pts.length)
      if (valid.length) return valid
    }
    return [Math.min(this.state.active, p.pts.length - 1)]
  }
  private selectedNodesCenter(p: Part, override?: Set<number>): T.Vector3 {
    const indices = this.selectedNodeIndices(p, override)
    const sum = new T.Vector3()
    for (const i of indices) sum.add(vec(p.pts[i]))
    return sum.divideScalar(indices.length || 1)
  }
  private gizmoOrigin() {
    if (this.state.assembly) return null
    const selectedParts = this.state.parts.filter((p) => this.state.selected.has(p.id))
    const selectedObjects = this.state.objects.filter((o) => this.state.selected.has(o.id))
    if (!selectedParts.length && !selectedObjects.length) return null
    if (!selectedParts.length && selectedObjects.every((o) => Boolean(o.sourcePartIds?.length))) return null
    let origin: T.Vector3
    const paramNode = this.activeObjectHandle()
    if (paramNode) {
      origin = paramNode.handle.point.clone()
      if (this.motion && !this.motion.rotate) {
        origin.add(projectDeltaOntoHandle(paramNode.handle, this.motion.delta))
      }
      return origin
    }
    if (this.state.moveTarget === 'node' && selectedParts.length === 1 && !selectedObjects.length) {
      origin = this.selectedNodesCenter(selectedParts[0])
    } else if (
      this.state.moveTarget === 'node' &&
      !selectedParts.length &&
      selectedObjects.length === 1 &&
      twoPoint(selectedObjects[0])
    ) {
      const [bot, top] = endPoints(selectedObjects[0])
      origin = this.state.active === 1 ? top.clone() : bot.clone()
    } else {
      origin = itemsCenter(selectedParts, selectedObjects)
    }
    if (this.motion && !this.motion.rotate) origin.add(this.motion.delta)
    return origin
  }
  private updateGizmo3d() {
    release(this.gizmo3d)
    if (
      this.state.tool !== 'select' ||
      !this.state.selected.size ||
      this.motion?.rotate ||
      this.state.pickMode ||
      this.state.inspectKinematics
    )
      return
    const origin = this.gizmoOrigin()
    if (!origin) return
    const { axes: dirs, colors } = this.moveAxes()
    const zoom = Math.max(this.camera.zoom, 0.005)
    const shaftStart = 14 / zoom
    const shaftEnd = 72 / zoom
    const headLen = 16 / zoom
    const headRad = 5.5 / zoom
    const upY = new T.Vector3(0, 1, 0)
    dirs.forEach((dir, i) => {
      const hovered = this.hoveredGizmo === i
      const activeMove =
        this.motion &&
        !this.motion.rotate &&
        ((this.motion.customAxis && this.motion.customAxis.dot(dir) > 0.999) || this.motion.axis === i)
      const col = hovered ? '#ffffff' : colors[i]
      const opacity = this.motion && !activeMove ? 0.35 : 1
      const p0 = origin.clone().addScaledVector(dir, shaftStart)
      const p1 = origin.clone().addScaledVector(dir, shaftEnd)
      const shaft = new T.Line(
        new T.BufferGeometry().setFromPoints([p0, p1]),
        new T.LineBasicMaterial({ color: col, depthTest: false, transparent: true, opacity }),
      )
      shaft.renderOrder = 25
      const coneGeo = new T.ConeGeometry(headRad * (hovered ? 1.2 : 1), headLen, 12)
      const coneMat = new T.MeshBasicMaterial({ color: col, depthTest: false, transparent: true, opacity })
      const cone = new T.Mesh(coneGeo, coneMat)
      cone.position.copy(origin).addScaledVector(dir, shaftEnd + headLen * 0.5)
      cone.quaternion.setFromUnitVectors(upY, dir)
      cone.renderOrder = 26
      this.gizmo3d.add(shaft, cone)
    })
  }
  private hitGizmo(pos: T.Vector2) {
    if (
      this.state.tool !== 'select' ||
      !this.state.selected.size ||
      this.motion?.rotate ||
      this.state.pickMode ||
      this.state.inspectKinematics
    )
      return -1
    const origin = this.gizmoOrigin()
    if (!origin) return -1
    const { axes: dirs } = this.moveAxes()
    const zoom = Math.max(this.camera.zoom, 0.005)
    let best = -1
    let minD = 10
    dirs.forEach((dir, i) => {
      const a = this.screen(origin.clone().addScaledVector(dir, 14 / zoom))
      const b = this.screen(origin.clone().addScaledVector(dir, 88 / zoom))
      const ab = b.clone().sub(a)
      if (ab.lengthSq() < 36) return
      const f = Math.max(0, Math.min(1, pos.clone().sub(a).dot(ab) / ab.lengthSq()))
      const d = a.addScaledVector(ab, f).distanceTo(pos)
      if (d < minD) {
        minD = d
        best = i
      }
    })
    return best
  }
  private updateSymmetryVisual() {
    release(this.symmetryGroup)
    const sym = this.state.symmetry
    if (!sym.enabled) {
      this.render()
      return
    }
    const origin = vec(sym.origin)
    const n = vectors[sym.axis]
    const u = vectors[(sym.axis + 1) % 3]
    const v = vectors[(sym.axis + 2) % 3]
    const span = 1200
    const corners = [
      origin.clone().addScaledVector(u, -span).addScaledVector(v, -span),
      origin.clone().addScaledVector(u, span).addScaledVector(v, -span),
      origin.clone().addScaledVector(u, span).addScaledVector(v, span),
      origin.clone().addScaledVector(u, -span).addScaledVector(v, span),
    ]
    const planeGeo = new T.BufferGeometry().setFromPoints([
      corners[0],
      corners[1],
      corners[2],
      corners[0],
      corners[2],
      corners[3],
    ])
    const planeMesh = new T.Mesh(
      planeGeo,
      new T.MeshBasicMaterial({
        color: 0x63ecff,
        transparent: true,
        opacity: 0.06,
        side: T.DoubleSide,
        depthWrite: false,
      }),
    )
    planeMesh.renderOrder = -1
    const border = new T.LineLoop(
      new T.BufferGeometry().setFromPoints(corners),
      new T.LineBasicMaterial({ color: 0x63ecff, transparent: true, opacity: 0.38, depthWrite: false }),
    )
    const crossA = line(
      [origin.clone().addScaledVector(u, -80), origin.clone().addScaledVector(u, 80)],
      '#63ecff',
      true,
    )
    const crossB = line(
      [origin.clone().addScaledVector(v, -80), origin.clone().addScaledVector(v, 80)],
      '#63ecff',
      true,
    )
    const crossN = line(
      [origin.clone().addScaledVector(n, -40), origin.clone().addScaledVector(n, 40)],
      '#63ecff',
      true,
    )
    this.symmetryGroup.add(planeMesh, border, crossA, crossB, crossN)
    this.dot(origin, this.symmetryGroup, '#63ecff', -1)
    this.render()
  }
  private ring(v: T.Vector3, group: T.Group, color: string) {
    const dot = new T.Points(
      new T.BufferGeometry().setFromPoints([v]),
      new T.PointsMaterial({
        color,
        size: 18,
        sizeAttenuation: false,
        depthTest: false,
        transparent: true,
      }),
    )
    dot.renderOrder = 17
    group.add(dot)
  }
  private dot(v: T.Vector3, group: T.Group, color: string, i: number) {
    const geometry = new T.BufferGeometry().setFromPoints([v])
    for (const [size, col] of [
      [13, '#152030'],
      [9, color],
    ] as const) {
      const dot = new T.Points(
        geometry,
        new T.PointsMaterial({
          color: col,
          size,
          sizeAttenuation: false,
          depthTest: false,
          transparent: true,
        }),
      )
      dot.userData.point = i
      dot.renderOrder = 20 - size / 10
      group.add(dot)
    }
  }
  private screen(p: T.Vector3) {
    this.camera.updateMatrixWorld()
    return this.project(p)
  }
  private project = (p: T.Vector3) => {
    const t = p.clone().project(this.camera)
    return new T.Vector2(((1 + t.x) * this.width) / 2, ((1 - t.y) * this.height) / 2)
  }
  private planeHit(pos: T.Vector2, height = this.state.height, ref?: T.Vector3) {
    this.camera.updateMatrixWorld()
    this.ray.setFromCamera(
      new T.Vector2((2 * pos.x) / this.width - 1, 1 - (2 * pos.y) / this.height),
      this.camera,
    )
    let axis = normal(this.state.plane)
    let h = height
    if (ref && Math.abs(this.ray.ray.direction.dot(vectors[axis])) < 0.22) {
      let best = -1
      let bestDot = 0
      for (let k = 0; k < 3; k++) {
        const d = Math.abs(this.ray.ray.direction.getComponent(k))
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
    if (Math.abs(this.ray.ray.direction.dot(n)) < 0.001) return null
    const point = this.ray.ray.intersectPlane(new T.Plane(n, -h), new T.Vector3())
    return point ? { point, planeAxis: axis } : null
  }
  private planeAt(pos: T.Vector2, height = this.state.height, ref?: T.Vector3) {
    return this.planeHit(pos, height, ref)?.point ?? null
  }
  private projectOnRay(origin: T.Vector3, dir: T.Vector3) {
    this.camera.updateMatrixWorld()
    this.ray.setFromCamera(
      new T.Vector2((2 * this.pos.x) / this.width - 1, 1 - (2 * this.pos.y) / this.height),
      this.camera,
    )
    const rd = this.ray.ray.direction
    const w0 = this.ray.ray.origin.clone().sub(origin)
    const b = rd.dot(dir)
    const d = rd.dot(w0)
    const e = dir.dot(w0)
    const denom = 1 - b * b
    if (denom < 1e-6) {
      const s0 = this.screen(origin)
      const s1 = this.screen(origin.clone().add(dir)).sub(s0)
      return s1.lengthSq() > 1e-6 ? this.pos.clone().sub(s0).dot(s1) / s1.lengthSq() : 0
    }
    return (e - b * d) / denom
  }
  private showMarker(point: T.Vector3, label: string) {
    const pos = this.project(point)
    this.marker.style.left = pos.x + 'px'
    this.marker.style.top = pos.y + 'px'
    this.marker.classList.toggle('flip-x', pos.x > this.width - 100)
    this.marker.classList.toggle('flip-y', pos.y < 48)
    this.marker.dataset.label = label
    this.marker.hidden = false
  }
  private highlightPart(id: string, label: string) {
    if (this.state.lines || (label !== 'На линии' && label !== 'Середина')) return
    const p = this.state.parts.find((x) => x.id === id)
    if (!p) return
    for (const span of segments(p)) {
      const pts = span.length === 2 ? span.map(vec) : bezier(span).getPoints(48)
      this.snapGuide.add(line(pts, '#65ffba', true))
    }
  }
  private drawAxisLine(ref: T.Vector3, axis: number) {
    const dir = vectors[axis]
    const col = ['#ef7372', '#61cf94', '#73aaff'][axis]
    this.drawGuide.add(
      line([ref.clone().addScaledVector(dir, -4000), ref.clone().addScaledVector(dir, 4000)], col, true),
    )
  }
  private snapped(free: boolean, height?: number, ignore?: string) {
    this.marker.hidden = true
    release(this.snapGuide)
    release(this.drawGuide)
    const hasDraft = this.draft.length > 0 && height === undefined && this.state.tool !== 'select'
    const ref = hasDraft ? vec(this.draft.at(-1)!) : undefined
    const n = normal(this.state.plane)
    const effHeight = height ?? (ref ? (this.drawHeightOverride ?? ref.getComponent(n)) : this.state.height)
    if (ref && Math.abs(ref.getComponent(n) - this.state.height) > 0.5) {
      const basePt = ref.clone().setComponent(n, this.state.height)
      this.drawGuide.add(line([ref, basePt], '#63ecff', true))
      this.dot(basePt, this.drawGuide, '#63ecff', -1)
    }
    const snap = this.state.snap && !free
    const step = this.moveStep()
    let hit: { point: T.Vector3; id: string; label: string } | undefined
    if (snap && this.state.tool === 'measure' && this.width > 0 && this.height > 0) {
      this.ray.setFromCamera(
        new T.Vector2((2 * this.pos.x) / this.width - 1, 1 - (2 * this.pos.y) / this.height),
        this.camera,
      )
      const mHit = findMeasurementSnap(
        this.ray,
        this.objects,
        this.state.parts,
        this.project,
        this.pos,
        this.state.objects,
        this.state.constructionPoints,
      )
      if (mHit) {
        hit = mHit
        if (mHit.kind === 'corner' || mHit.kind === 'edge') {
          this.ring(mHit.point, this.snapGuide, mHit.kind === 'corner' ? '#ffca28' : '#72deef')
        }
      }
    } else if (snap) {
      hit = findGuide(this.state.parts, this.project, this.pos, ignore ?? this.state.continuing?.id,
        this.state.objects, this.state.constructionPoints)
    }
    if (ref && this.drawAxis >= 0) {
      const axisDir = vectors[this.drawAxis]
      let t = hit ? hit.point.clone().sub(ref).dot(axisDir) : this.projectOnRay(ref, axisDir)
      if (!hit && snap) t = clean(round(t, step))
      const pt = ref.clone().addScaledVector(axisDir, t)
      this.drawAxisLine(ref, this.drawAxis)
      if (hit) {
        this.showMarker(pt, hit.label + ' · ' + axes[this.drawAxis])
        this.highlightPart(hit.id, hit.label)
      } else {
        this.showMarker(pt, 'Ось ' + axes[this.drawAxis])
      }
      return pt
    }
    if (hit) {
      this.showMarker(hit.point, hit.label)
      this.highlightPart(hit.id, hit.label)
      return hit.point.clone()
    }
    if (ref && snap) {
      const camDir = this.camera.getWorldDirection(new T.Vector3())
      const scrRef = this.screen(ref)
      let bestAxis = -1
      let bestPerp = 8
      let bestT = 0
      for (let i = 0; i < 3; i++) {
        if (Math.abs(vectors[i].dot(camDir)) > 0.96) continue
        const scrEnd = this.screen(ref.clone().add(vectors[i])).sub(scrRef)
        if (scrEnd.lengthSq() < 1e-6) continue
        const dir2 = scrEnd.normalize()
        const rel = this.pos.clone().sub(scrRef)
        const perp = Math.abs(rel.x * dir2.y - rel.y * dir2.x)
        if (perp < bestPerp) {
          const t = clean(round(this.projectOnRay(ref, vectors[i]), step))
          if (Math.abs(t) > step * 0.4) {
            bestAxis = i
            bestPerp = perp
            bestT = t
          }
        }
      }
      if (bestAxis >= 0) {
        const pt = ref.clone().addScaledVector(vectors[bestAxis], bestT)
        this.drawAxisLine(ref, bestAxis)
        this.showMarker(pt, 'Ось ' + axes[bestAxis])
        return pt
      }
    }
    const vHit = this.planeHit(this.pos, effHeight, ref)
    if (!vHit) return null
    const v = vHit.point
    if (snap) {
      for (let i = 0; i < 3; i++)
        if (i !== vHit.planeAxis) v.setComponent(i, clean(round(v.getComponent(i), step)))
    }
    return v
  }
  private addGhostTwin(part: Part) {
    const link = this.state.continuing?.mirror
    if (!link && (!this.state.symmetry.enabled || this.state.continuing)) return
    const twin = mirrorPart(
      part,
      link ? link.axis : this.state.symmetry.axis,
      link ? link.origin : this.state.symmetry.origin,
    )
    if (!twin || !validPart(twin)) return
    const m = member(twin)
    if (m.material instanceof T.MeshPhongMaterial) {
      m.material.transparent = true
      m.material.opacity = 0.42
    }
    this.ghost.add(m)
  }
  private penMarkers(path: Path, group: T.Group, active: number, selectedNodes?: Set<number>) {
    for (const { point, index, anchor } of controls(path)) {
      const handle = index >= path.pts.length
      if (handle) group.add(line([vec(path.pts[anchor]), point], '#e9b847', true))
      const lit = active === anchor || Boolean(selectedNodes?.has(anchor))
      this.dot(point, group, handle ? '#ffca28' : lit ? '#63ecff' : '#fff', index)
    }
    const out = path.knots.at(-1)?.out
    if (group === this.ghost && out && !path.closed) {
      const a = vec(path.pts.at(-1)!),
        b = a.clone().add(vec(out))
      group.add(line([a, b], '#e9b847', true))
      this.dot(b, group, '#ffca28', -1)
    }
  }
  private closing(pt: Coord) {
    return this.draft.length >= 3 && this.screen(vec(this.draft[0])).distanceTo(this.screen(vec(pt))) < 10
  }
  private penHandle(a: Coord, e: PointerEvent, from: T.Vector2): Knot {
    if (this.pos.distanceTo(from) < 4) return {}
    const n = normal(this.state.plane)
    const target = this.planeAt(this.pos, a[n], vec(a))
    if (!target) return {}
    const d = target.sub(vec(a))
    if (this.state.snap && !e.shiftKey) {
      const step = this.moveStep()
      for (let i = 0; i < 3; i++) d.setComponent(i, clean(round(d.getComponent(i), step)))
    }
    if (d.length() < 1e-6) return {}
    return e.altKey ? { out: xyz(d), split: true } : mirrored(xyz(d))
  }
  private leave = () => {
    this.marker.hidden = true
    release(this.snapGuide)
    if (this.state.tool === 'pen' && !this.down) this.drawPen()
  }
  private drawStatusSuffix() {
    let suffix = ''
    if (this.drawAxis >= 0) suffix += ' · Ось ' + axes[this.drawAxis]
    if (this.drawInput) suffix += ' · ' + this.drawInput + ' мм'
    return suffix
  }
  private drawPen(pt?: Coord, k: Knot = {}) {
    release(this.penHover)
    const s = this.state,
      closed = !!pt && this.closing(pt)
    const append = pt && !closed && (!this.draft.length || !near(pt, this.draft.at(-1)!))
    // Once many spans are fixed, keep their GPU buffers while tracking the pointer.
    if (pt && this.draft.length >= 8) {
      const b = closed ? this.draft[0] : pt
      const path = { pts: [this.draft.at(-1)!, b], knots: [this.knots.at(-1)!, closed ? this.knots[0] : k] }
      const span = segments(path)[0]
      if (append || closed) {
        const pts = span.length === 2 ? span.map(vec) : bezier(span).getPoints(48)
        this.penHover.add(line(pts, '#ffca28', true))
        this.penMarkers(path, this.penHover, 1)
        const link = s.continuing?.mirror
        if (link || (s.symmetry.enabled && !s.continuing)) {
          const twin = mirrorPart(
            { ...s.profile, id: 'sym', name: '', ...path },
            link ? link.axis : s.symmetry.axis,
            link ? link.origin : s.symmetry.origin,
          )
          if (twin) {
            const tSpan = segments(twin)[0]
            const tPts = tSpan.length === 2 ? tSpan.map(vec) : bezier(tSpan).getPoints(48)
            this.penHover.add(line(tPts, '#63ecff', true))
          }
        }
        if (k.out && !closed) {
          const end = vec(b).add(vec(k.out))
          this.penHover.add(line([vec(b), end], '#ffca28', true))
          this.dot(end, this.penHover, '#ffca28', -1)
        }
      }
      s.status(
        (closed ? 'Замкнуть контур' : 'Узлов: ' + this.draft.length) +
          ' · ' +
          fmt(this.fixedLength + (append || closed ? lengthOf(span) : 0)) +
          ' мм' +
          this.drawStatusSuffix(),
      )
      this.render()
      return
    }
    release(this.ghost)
    const path: Path = {
      pts: append ? [...this.draft, pt!] : this.draft,
      knots: append ? [...this.knots, k] : this.knots,
      closed,
    }
    const part: Part = { ...s.continuing, ...s.profile, id: 'preview', name: '', ...path }
    let info = ''
    if (validPart(part)) {
      this.ghost.add(member(part, true))
      this.addGhostTwin(part)
      info = ' · ' + fmt(partLength(part)) + ' мм'
      if (!pt) this.fixedLength = partLength(part)
    }
    this.penMarkers(path, this.ghost, closed ? 0 : path.pts.length - 1)
    s.status(
      (closed
        ? 'Замкнуть контур' + info
        : this.draft.length
          ? 'Узлов: ' + this.draft.length + info
          : 'Щелчок — угол · Потяните для изгиба') + this.drawStatusSuffix(),
    )
    this.render()
  }
  private pushPen(pt: Coord, k: Knot) {
    if (this.draft.length >= 3 && near(this.draft[0], pt)) {
      this.finishPen(true)
      return
    }
    if (this.draft.length && near(pt, this.draft.at(-1)!)) {
      this.state.message('Укажите новую точку')
      return
    }
    this.draft.push(pt)
    this.knots.push(k)
    this.penRedo = []
    this.drawAxis = -1
    this.drawInput = ''
    this.drawHeightOverride = undefined
    release(this.drawGuide)
    this.state.count(this.draft.length)
    this.drawPen()
  }
  undoPen() {
    if (!this.draft.length) return
    this.penRedo.push({ pt: this.draft.pop()!, k: this.knots.pop()! })
    this.state.count(this.draft.length)
    this.drawPen()
  }
  canRedoPen() {
    return this.penRedo.length > 0
  }
  redoPen() {
    const last = this.penRedo.pop()
    if (last) {
      this.draft.push(last.pt)
      this.knots.push(last.k)
      this.state.count(this.draft.length)
      this.drawPen()
    }
  }
  finishPen(closed = false) {
    const pts = this.draft,
      knots = this.knots
    if (pts.length < (closed ? 3 : 2)) {
      this.state.message(closed ? 'Нужно минимум три узла' : 'Поставьте хотя бы два узла')
      return
    }
    const part = { ...this.state.profile, id: '', name: '', pts, knots, closed }
    if (!validPart(part)) {
      this.state.message('Проверьте узлы линии')
      return
    }
    this.clear()
    this.state.add(pts, knots, closed)
  }
  private points(pts: Coord[]) {
    if (pts.length <= 2) return pts
    return [pts[0], pts[2], pts[3] ?? xyz(vec(pts[1]).lerp(vec(pts[2]), 0.4)), pts[1]]
  }
  private drawPreview(v: T.Vector3) {
    const s = this.state
    if (s.tool === 'select' || this.measure) return
    if (s.tool === 'place') {
      release(this.ghost)
      release(this.snapGuide)
      this.marker.hidden = true
      this.pendingMagneticSnap = undefined
      if (!s.placing) return
      if (twoPoint(s.placing) && s.placingTwoPoint) {
        const eyeLabel = endLabel(this.state.placing!, this.twoPointDraft ? 1 : 0)
        const previewBase: SceneObject = { ...s.placing, id: 'preview', pos: xyz(v) }
        const pt = v.clone()
        if (s.snap && !this.lastShift) {
          const match = findMagneticNodeSnap(
            previewBase,
            eyeLabel,
            v,
            new Set(['preview']),
            s.objects,
            s.parts,
            this.project,
            undefined,
            28,
            220,
          )
          if (match) {
            pt.add(match.delta)
            this.pendingMagneticSnap = match
            this.ring(match.worldPoint, this.snapGuide, '#59efb4')
            this.showMarker(match.worldPoint, `Магнит: ${eyeLabel} ↔ ${match.toLabel}`)
          }
        }
        if (!this.twoPointDraft) {
          this.dot(pt, this.ghost, '#ffca28', -1)
          s.status(
            this.pendingMagneticSnap
              ? `Магнит: ${eyeLabel} ↔ ${this.pendingMagneticSnap.toName} (${this.pendingMagneticSnap.toLabel}) · Щёлкните (1/2)`
              : s.placing.type === 'chain' ? 'Укажите центр первой звезды (1/2) · Esc — отмена' : 'Укажите нижнее ухо амортизатора (1/2) · Esc — отмена',
          )
        } else {
          const a = vec(this.twoPointDraft.start)
          const dist = a.distanceTo(pt)
          if (dist >= 20) {
            const fitted = fitEnds(previewBase, a, pt, 0)
            this.ghost.add(buildSceneObjectMesh(fitted, false, { ghost: true }))
            if (s.symmetry.enabled) {
              const twin = mirrorSceneObject(fitted, s.symmetry.axis, s.symmetry.origin)
              if (twin) this.ghost.add(buildSceneObjectMesh(twin, false, { ghost: true }))
            }
          }
          this.ghost.add(line([a, pt], '#ffca28', true))
          this.dot(a, this.ghost, this.twoPointDraft.snapLink ? '#59efb4' : '#63ecff', -1)
          this.dot(pt, this.ghost, '#ffca28', -1)
          s.status(
            (this.pendingMagneticSnap
              ? `Магнит: ${eyeLabel} ↔ ${this.pendingMagneticSnap.toName} · `
              : '') + (s.placing.type === 'chain' ? 'Укажите центр второй звезды' : 'Укажите верхнее ухо') + ` (2/2) · Длина ${fmt(dist, 1)} мм · Esc — отмена`,
          )
        }
        this.render()
        return
      }
      const previewObj: SceneObject = { ...s.placing, id: 'preview', pos: xyz(v) }
      if (s.snap && !this.lastShift && s.placing.type !== 'skid_plate') {
        const match = findMagneticObjectSnap(
          [previewObj],
          new Set(['preview']),
          s.objects,
          s.parts,
          this.project,
        )
        if (match) {
          previewObj.pos = [
            previewObj.pos[0] + match.delta.x,
            previewObj.pos[1] + match.delta.y,
            previewObj.pos[2] + match.delta.z,
          ]
          this.pendingMagneticSnap = match
          this.ring(match.worldPoint, this.snapGuide, '#59efb4')
          this.showMarker(match.worldPoint, `Магнит: ${match.fromLabel} ↔ ${match.toLabel}`)
        }
      }
      this.ghost.add(buildSceneObjectMesh(previewObj, false, { ghost: true }))
      if (s.symmetry.enabled) {
        const twin = mirrorSceneObject(previewObj, s.symmetry.axis, s.symmetry.origin)
        if (twin) this.ghost.add(buildSceneObjectMesh(twin, false, { ghost: true }))
      }
      this.dot(vec(previewObj.pos), this.ghost, '#ffca28', -1)
      s.status(
        this.pendingMagneticSnap
          ? `Магнит: ${this.pendingMagneticSnap.fromLabel} ↔ ${this.pendingMagneticSnap.toName} (${this.pendingMagneticSnap.toLabel}) · Щёлкните`
          : 'Поставить «' + s.placing.name + '» · Щёлкните в сцене · Esc — отмена',
      )
      this.render()
      return
    }
    if (s.tool === 'pen') {
      this.drawPen(xyz(v))
      return
    }
    release(this.ghost)
    const pts = this.points([...this.draft, xyz(v)])
    let label = ''
    if (this.draft.length) {
      const p = { ...s.profile, id: 'preview', name: '', pts }
      if (s.tool === 'measure') {
        const { boxes } = this.allMeasurementBounds()
        const layout = layoutPointDimension(
          this.draft[0],
          xyz(v),
          s.measurePlane ?? 'auto',
          undefined,
          boxes,
          this.viewDirection(),
        )
        this.drawDimensionAnnotation(this.ghost, vec(layout.p1), vec(layout.p2), vec(layout.q1), vec(layout.q2), '#ffca28', true)
        const dVal = (s.measurePlane ?? 'auto') === 'auto' ? layout.distance3D : layout.planeDistance
        label = ' · ' + fmt(dVal) + ' мм'
      } else if (validPart(p)) {
        this.ghost.add(member(p))
        this.addGhostTwin(p)
        label = ' · ' + fmt(lengthOf(pts)) + ' мм'
      }
      if (pts.length === 4)
        this.ghost.add(
          line(pts.slice(0, 2).map(vec), '#f8cb54', true),
          line(pts.slice(2).map(vec), '#f8cb54', true),
        )
    }
    this.draft.forEach((a) => this.dot(vec(a), this.ghost, '#fff', -1))
    this.dot(v, this.ghost, '#ffca28', -1)
    s.status(
      ['Укажите начало', 'Укажите конец', 'Первая точка изгиба', 'Вторая точка изгиба'][this.draft.length] +
        label +
        this.drawStatusSuffix(),
    )
    this.render()
  }
  private commitPlacementPoint(
    pt: Coord,
    snapLink?: { fromNode: string; fromSnapId?: string; to: ObjectLinkNode; toLabel: string; toName: string },
  ) {
    if (!this.twoPointDraft) {
      this.twoPointDraft = { start: pt, snapLink }
      this.drawPreview(vec(pt))
      return
    }
    const start = this.twoPointDraft.start
    if (vec(start).distanceTo(vec(pt)) < 20) {
      this.state.message('Разнесите точки минимум на 20 мм')
      return
    }
    const startLink = this.twoPointDraft.snapLink
    this.clear()
    this.state.addByEndpoints?.(start, pt, startLink, snapLink)
  }
  place(a: Coord) {
    if (this.state.tool === 'place') {
      if (this.state.placing && twoPoint(this.state.placing) && this.state.placingTwoPoint) {
        let finalPt: Coord = a
        let snapLink: { fromNode: string; fromSnapId?: string; to: ObjectLinkNode; toLabel: string; toName: string } | undefined
        if (this.state.snap && !this.lastShift) {
          const eyeLabel = endLabel(this.state.placing!, this.twoPointDraft ? 1 : 0)
          const previewBase: SceneObject = { ...this.state.placing, id: 'preview', pos: a }
          const match = findMagneticNodeSnap(
            previewBase,
            eyeLabel,
            vec(a),
            new Set(['preview']),
            this.state.objects,
            this.state.parts,
            this.project,
            undefined,
            28,
            220,
          )
          if (match) {
            finalPt = [a[0] + match.delta.x, a[1] + match.delta.y, a[2] + match.delta.z]
            snapLink = {
              fromNode: eyeLabel,
              to: match.to,
              toLabel: match.toLabel,
              toName: match.toName,
            }
          }
        }
        this.commitPlacementPoint(finalPt, snapLink)
        return
      }
      this.clear()
      this.state.addObject(a)
      return
    }
    if (this.state.tool === 'pen') {
      this.pushPen(a, {})
      return
    }
    if (this.measure) this.clear()
    const clicks = [...this.draft, a]
    if (
      clicks.length > 1 &&
      !validPart({ ...this.state.profile, id: '', name: '', pts: this.points(clicks) })
    ) {
      this.state.message('Разнесите концы линии и управляющие точки')
      return
    }
    if (this.state.tool === 'measure' && clicks.length === 2) {
      this.drawPreview(vec(a))
      this.measure = clicks
      this.state.onMeasurePoints?.([clicks[0], a])
      const delta = vec(a).sub(vec(clicks[0]))
      this.state.status(
        fmt(delta.length()) +
          ' мм · ' +
          xyz(delta)
            .map((n, i) => 'Δ' + axes[i] + ' ' + fmt(n))
            .join('  ·  '),
      )
    } else if (clicks.length === (this.state.tool === 'curve' ? 4 : 2)) {
      this.clear()
      this.state.add(this.points(clicks))
    } else {
      this.draft = clicks
      this.drawAxis = -1
      this.drawInput = ''
      this.drawHeightOverride = undefined
      release(this.drawGuide)
      this.pointer = vec(a)
      this.drawPreview(this.pointer)
    }
  }
  private locate(e: PointerEvent) {
    const r = this.canvas.getBoundingClientRect()
    this.pos.set(e.clientX - r.left, e.clientY - r.top)
  }
  private press = (e: PointerEvent) => {
    this.locate(e)
    this.canvas.setPointerCapture(e.pointerId)
    this.touches.set(e.pointerId, this.pos.clone())
    if (this.touches.size > 1) {
      this.down = undefined
      return
    }
    if (this.motion) {
      if (e.button === 2) this.clear()
      else if (this.motion.rotate && this.motion.dragOnly) {
        const m = this.motion
        m.drag = true
        m.start.copy(this.pos)
        m.baseAngle = m.angle
        m.value = ''
        m.editing = false
      } else this.finish()
      return
    }
    if (e.button === 0 && this.sectionHandleHit) {
      const sa = this.screen(this.sectionHandleHit.origin)
      const sb = this.screen(this.sectionHandleHit.tip)
      const sab = sb.clone().sub(sa)
      const lenSq = sab.lengthSq()
      const f = lenSq > 1e-6 ? Math.max(0, Math.min(1, this.pos.clone().sub(sa).dot(sab) / lenSq)) : 0
      if (sa.clone().addScaledVector(sab, f).distanceTo(this.pos) < 16) {
        this.sectionDrag = {
          startPos: this.pos.clone(),
          startOffset: this.state.section?.offset ?? 0,
          origin: this.sectionHandleHit.origin.clone(),
          normal: this.sectionHandleHit.normal.clone(),
        }
        return
      }
    }
    if (e.button === 0 && this.state.inspectKinematics) {
      this.planeAt(this.pos)
      const hitWheelObj = this.ray
        .intersectObjects(this.objects.children, true)
        .find((h) => h.object instanceof T.Mesh && typeof h.object.userData.id === 'string')
      const hitWheel = hitWheelObj
        ? this.state.objects.find((o) => o.id === hitWheelObj.object.userData.id && o.type === 'wheel')
        : undefined
      if (hitWheel) {
        this.wheelDrag = {
          wheelId: hitWheel.id,
          startPos: this.pos.clone(),
          origin: vec(hitWheel.pos),
        }
        this.state.onWheelBump?.(hitWheel.id, 0, 'start')
        return
      }
    }
    if (this.state.pickMode === 'symmetry') {
      if (e.button === 0) {
        const v = this.snapped(e.shiftKey)
        if (v) this.state.onSymmetryOrigin(xyz(v))
      } else if (e.button === 2) {
        this.state.onPickCancel()
      }
      return
    }
    const hitItem = () =>
      this.ray
        .intersectObjects(this.objects.children, true)
        .find((h) => h.object instanceof T.Mesh && typeof h.object.userData.id === 'string')
    if (this.state.measureNavigate && e.button === 0) {
      this.down = { from: this.pos.clone(), last: this.pos.clone(), mode: e.shiftKey ? 1 : 2, point: -1, gizmoAxis: -1, shift: false }
      return
    }
    if (this.state.onMeasureItem && e.button === 0 && !e.altKey) {
      this.planeAt(this.pos)
      const hit = hitItem()
      const guide = !hit && this.state.lines ? findGuide(this.state.parts, this.project, this.pos) : undefined
      this.down = { from: this.pos.clone(), last: this.pos.clone(), id: hit?.object.userData.id ?? guide?.id, mode: 0, point: -1, gizmoAxis: -1, shift: false }
      return
    }
    if (this.state.pickMode === 'refEdge') {
      if (e.button === 0) {
        this.planeAt(this.pos)
        const hit = hitItem()
        const guide = this.state.snap ? findGuide(this.state.parts, this.project, this.pos) : undefined
        const id = guide?.id ?? hit?.object.userData.id
        const picked = this.state.parts.find((p) => p.id === id)
        if (picked) {
          this.refBasis = { axes: this.partBasis(picked), name: picked.name }
          this.state.onRefEdge(picked.name)
        } else {
          const pickedObj = this.state.objects.find((o) => o.id === id)
          if (pickedObj) {
            this.refBasis = { axes: objectBasis(pickedObj), name: pickedObj.name }
            this.state.onRefEdge(pickedObj.name)
          }
        }
      } else if (e.button === 2) {
        this.state.onPickCancel()
      }
      return
    }
    if (this.state.pickMode === 'plateLines') {
      if (e.button === 0) {
        this.planeAt(this.pos)
        const hit = hitItem()
        const guide = this.state.snap ? findGuide(this.state.parts, this.project, this.pos) : undefined
        const id = guide?.id ?? hit?.object.userData.id
        const picked = this.state.parts.find((p) => p.id === id && !p.route)
        if (picked) {
          this.state.onTogglePlatePart?.(picked.id)
        } else {
          this.state.message('Нажмите на линию или контур рамы')
        }
      } else if (e.button === 2) {
        this.state.onPickCancel()
      }
      return
    }
    if (this.state.pickMode === 'linkObject' || this.state.pickMode === 'linkObjectKeepPos') {
      if (e.button === 0) {
        this.planeAt(this.pos)
        const hit = hitItem()
        const guide = this.state.snap ? findGuide(this.state.parts, this.project, this.pos) : undefined
        const id = guide?.id ?? hit?.object.userData.id
        const pickedObj = this.state.objects.find(
          (o) => o.id === id && !this.state.selected.has(o.id) && o.type !== 'skid_plate',
        )
        if (pickedObj) {
          this.state.onLinkPick?.('object', pickedObj.id)
        } else {
          const pickedPart = this.state.parts.find((p) => p.id === id && !p.route)
          if (pickedPart) {
            this.state.onLinkPick?.('part', pickedPart.id)
          } else {
            this.state.message('Выберите другой объект или линию рамы для привязки')
          }
        }
      } else if (e.button === 2) {
        this.state.onPickCancel()
      }
      return
    }
    let point = -1
    let cornerId: string | undefined
    let cornerPartId: string | undefined
    let toggleNodeOnClick: number | undefined
    let collapseNodeOnClick: number | undefined
    const selected = this.state.assembly
      ? undefined
      : this.state.parts.find((p) => this.state.selected.has(p.id))
    if (selected && this.state.selected.size === 1) {
      const virtualHit = (selected.corners ?? [])
        .filter((c) => c.mode !== 'cut' && c.start >= 0 && c.start + c.count <= selected.pts.length)
        .map((c) => ({ c, d: this.screen(vec(c.origin)).distanceTo(this.pos) }))
        .sort((a, b) => a.d - b.d)[0]
      const hit = controls(selected)
        .map((c) => ({ ...c, d: this.screen(c.point).distanceTo(this.pos) }))
        .sort((a, b) => a.d - b.d)[0]
      if (virtualHit && virtualHit.d < 12 && (!hit || virtualHit.d <= hit.d)) {
        cornerId = virtualHit.c.id
        cornerPartId = selected.id
      } else if (hit?.d < 12) {
        point = hit.index
        if (hit.index < selected.pts.length) {
          const isAdditive = e.button === 0 && (e.shiftKey || e.ctrlKey)
          if (isAdditive) {
            if (this.state.moveTarget === 'node' && this.state.selectedNodes?.has(hit.anchor)) {
              toggleNodeOnClick = hit.anchor
            } else {
              this.state.node(hit.anchor, true, true)
            }
          } else if (
            e.button === 0 &&
            this.state.moveTarget === 'node' &&
            (this.state.selectedNodes?.size ?? 0) > 1 &&
            this.state.selectedNodes?.has(hit.anchor)
          ) {
            collapseNodeOnClick = hit.anchor
          } else {
            this.state.node(hit.anchor, true, false)
          }
          const cutCorner = (selected.corners ?? []).find(
            (c) => c.mode === 'cut' && c.start === hit.anchor,
          )
          if (cutCorner) {
            cornerId = cutCorner.id
            cornerPartId = selected.id
          }
        } else {
          this.state.node(hit.anchor, false)
        }
      }
    } else if (!this.state.assembly && !selected && this.state.selected.size === 1) {
      const selectedObj = this.state.objects.find((o) => this.state.selected.has(o.id))
      if (selectedObj && twoPoint(selectedObj)) {
        const [bot, top] = endPoints(selectedObj)
        const dBot = this.screen(bot).distanceTo(this.pos)
        const dTop = this.screen(top).distanceTo(this.pos)
        const bestDist = Math.min(dBot, dTop)
        if (bestDist < 14) {
          const eyeIdx = dTop < dBot ? 1 : 0
          point = eyeIdx
          this.state.node(eyeIdx, true)
        } else if (selectedObj.type === 'chain' && this.hitGizmo(this.pos) < 0 &&
          this.screen(vec(selectedObj.pos)).distanceTo(this.pos) >= 12) {
          let nearest = 8
          for (const [idx, pt] of [bot, top].entries()) {
            const ring = chainCircle(selectedObj, pt, idx).map(p => this.screen(p))
            for (let j = 1; j < ring.length; j++) {
              const start = ring[j - 1]
              const v = ring[j].clone().sub(start)
              const t = T.MathUtils.clamp(this.pos.clone().sub(start).dot(v) / (v.lengthSq() || 1), 0, 1)
              const distance = start.clone().addScaledVector(v, t).distanceTo(this.pos)
              if (distance < nearest) {
                nearest = distance
                point = idx
              }
            }
          }
          if (point >= 0) this.state.node(point, true)
        } else if (this.screen(vec(selectedObj.pos)).distanceTo(this.pos) < 12) {
          this.state.node(-1, false)
        }
      } else if (selectedObj && objectHasNodeHandles(selectedObj)) {
        const handles = objectNodeHandles(selectedObj, this.state.parts)
        let bestIdx = -1
        let bestDist = 14
        handles.forEach((h, idx) => {
          const dist = this.screen(h.point).distanceTo(this.pos)
          if (dist < bestDist) {
            bestDist = dist
            bestIdx = idx
          }
        })
        if (bestIdx >= 0) {
          point = bestIdx
          this.state.node(bestIdx, true)
        }
      }
    }
    const gizmoAxis = point < 0 && !cornerId && e.button === 0 ? this.hitGizmo(this.pos) : -1
    this.planeAt(this.pos)
    const hit = hitItem()
    const guide =
      this.state.lines && this.state.tool === 'select'
        ? findGuide(this.state.parts, this.project, this.pos)
        : undefined
    const mode =
      e.altKey && this.state.tool !== 'pen' && point < 0 && !cornerId && gizmoAxis < 0
        ? 2
        : e.button === 2 && e.shiftKey
          ? 1
          : e.button
    const start = this.state.tool === 'pen' && mode === 0 ? this.snapped(e.shiftKey) : null
    this.down = {
      pen: start ? xyz(start) : undefined,
      separate: e.altKey,
      from: this.pos.clone(),
      last: this.pos.clone(),
      id: guide?.id ?? hit?.object.userData.id,
      point,
      gizmoAxis,
      mode,
      shift: e.shiftKey || e.ctrlKey,
      cornerId,
      cornerPartId,
      toggleNodeOnClick,
      collapseNodeOnClick,
    }
  }
  private orbit(delta: T.Vector2) {
    this.marker.hidden = true
    release(this.snapGuide)
    const pivot = this.orbitPivot()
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
    const orbitSpeed = 0.008 * Math.max(0.35, Math.min(1.25, 1 / Math.pow(Math.max(this.camera.zoom, 0.2), 0.2)))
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
    this.camera.position.copy(pivot).add(perp).addScaledVector(newView, 10000)
    this.camera.quaternion.copy(newQuat)
    this.camera.up.set(0, 0, 1)
    this.camera.updateMatrixWorld()
    this.updateGizmo3d()
    this.render()
  }
  private pan(delta: T.Vector2) {
    this.marker.hidden = true
    release(this.snapGuide)
    this.camera.translateX(-delta.x / this.camera.zoom)
    this.camera.translateY(delta.y / this.camera.zoom)
    this.grid()
  }
  private move = (e: PointerEvent) => {
    this.lastShift = e.shiftKey
    this.locate(e)
    if (this.touches.size === 2 && this.touches.has(e.pointerId)) {
      const last = this.touches.get(e.pointerId)!,
        other = [...this.touches.values()].find((x) => x !== last)!
      this.zoom(this.pos.distanceTo(other) / Math.max(1, last.distanceTo(other)))
      this.pan(this.pos.clone().sub(last).multiplyScalar(0.5))
      last.copy(this.pos)
      return
    }
    if (this.touches.has(e.pointerId)) this.touches.set(e.pointerId, this.pos.clone())
    if (this.sectionDrag) {
      const sd = this.sectionDrag
      const sDir = this.screen(sd.origin.clone().add(sd.normal)).sub(this.screen(sd.origin))
      const pxDelta = this.pos.clone().sub(sd.startPos)
      const units = sDir.lengthSq() > 1e-6 ? pxDelta.dot(sDir) / sDir.lengthSq() : -pxDelta.y / Math.max(this.camera.zoom, 0.005)
      this.state.onSectionOffset?.(Math.round(sd.startOffset + units))
      return
    }
    if (this.wheelDrag) {
      const wd = this.wheelDrag
      const sZ = this.screen(wd.origin.clone().add(vectors[2])).sub(this.screen(wd.origin))
      const pxDelta = this.pos.clone().sub(wd.startPos)
      const deltaZ = sZ.lengthSq() > 1e-6 ? pxDelta.dot(sZ) / sZ.lengthSq() : -pxDelta.y / Math.max(this.camera.zoom, 0.005)
      this.state.onWheelBump?.(wd.wheelId, deltaZ, 'move')
      return
    }
    const d = this.down,
      s = this.state
    if (d) {
      const delta = this.pos.clone().sub(d.last)
      d.last.copy(this.pos)
      if (d.mode === 2) {
        this.orbit(delta)
        return
      }
      if (d.mode === 1) {
        this.pan(delta)
        return
      }
      if (d.pen && s.tool === 'pen') {
        const k = this.penHandle(d.pen, e, d.from)
        this.drawPen(d.pen, k)
        s.coords(d.pen)
        return
      }
      if (!this.motion && s.tool === 'select' && this.pos.distanceTo(d.from) > 4) {
        if (s.onMeasureItem) {
          d.mode = 2
          this.orbit(delta)
          return
        } else if (d.gizmoAxis >= 0) {
          const { axes: dirs, labels } = this.moveAxes()
          const selected = s.parts.find((p) => s.selected.has(p.id))
          let nodePt =
            s.moveTarget === 'node' && s.selected.size === 1 && selected
              ? Math.min(s.active, selected.pts.length - 1)
              : -1
          if (nodePt < 0 && s.moveTarget === 'node' && s.selected.size === 1 && !selected) {
            const shockObj = s.objects.find((o) => s.selected.has(o.id) && twoPoint(o))
            if (shockObj) nodePt = s.active === 1 ? 1 : 0
            else {
              const pNode = this.activeObjectHandle(s)
              if (pNode) nodePt = pNode.index
            }
          }
          this.begin(false, nodePt, d.from, false, dirs[d.gizmoAxis], labels[d.gizmoAxis])
        } else if (!s.assembly && (d.point >= 0 || (!d.cornerId && d.id && s.selected.has(d.id)))) {
          this.begin(false, d.point, d.from)
        } else if (s.assembly || (!d.id && !d.cornerId)) {
          d.mode = 2
          this.orbit(delta)
          return
        }
      }
    }
    if (this.motion) {
      if (this.motion.dragOnly && !this.motion.drag) return
      if (e.altKey) this.motion.split = true
      this.apply(e.shiftKey, true)
      return
    }
    if (!d && s.tool === 'select' && !s.pickMode && !s.onMeasureItem && !s.measureNavigate) {
      const hg = this.hitGizmo(this.pos)
      if (hg !== this.hoveredGizmo) {
        this.hoveredGizmo = hg
        this.canvas.style.cursor = hg >= 0 ? 'grab' : 'default'
        this.updateGizmo3d()
        this.render()
      }
    }
    if (s.measureNavigate) return
    const v = this.snapped(e.shiftKey)
    if (v) {
      this.pointer = v
      s.coords(xyz(v))
      if (s.tool !== 'select') this.drawPreview(v)
    }
  }
  private abortPointer = () => {
    this.sectionDrag = undefined
    if (this.wheelDrag) {
      this.state.onWheelBump?.(this.wheelDrag.wheelId, 0, 'end')
      this.wheelDrag = undefined
    }
    this.down = undefined
    this.touches.clear()
    this.clear()
  }
  private up = (e: PointerEvent) => {
    this.touches.delete(e.pointerId)
    if (this.sectionDrag) {
      this.sectionDrag = undefined
      return
    }
    if (this.wheelDrag) {
      this.state.onWheelBump?.(this.wheelDrag.wheelId, 0, 'end')
      this.wheelDrag = undefined
      return
    }
    if (this.motion?.rotate && this.motion.dragOnly && this.motion.drag) {
      this.motion.drag = false
      return
    }
    const d = this.down,
      s = this.state
    this.down = undefined
    if (!d || d.mode !== 0) return
    this.locate(e)
    if (s.measureNavigate) return
    if (s.onMeasureItem) {
      if (d.id && this.pos.distanceTo(d.from) <= 4) s.onMeasureItem(d.id)
      return
    }
    if (this.motion) {
      this.finish()
      return
    }
    if (s.tool === 'pen') {
      if (!d.pen) {
        s.message('Разверните вид к рабочей плоскости')
        return
      }
      const last = this.draft.at(-1)
      if (last && this.draft.length >= 2 && this.screen(vec(last)).distanceTo(d.from) < 7) {
        this.finishPen()
        return
      }
      if (this.closing(d.pen)) {
        this.finishPen(true)
        return
      }
      const knot = this.penHandle(d.pen, e, d.from)
      this.pushPen(d.pen, knot)
    } else if (s.tool !== 'select') {
      const v = this.snapped(e.shiftKey)
      if (v) {
        if (s.tool === 'place' && s.placing && twoPoint(s.placing) && s.placingTwoPoint) {
          const eyeLabel = endLabel(this.state.placing!, this.twoPointDraft ? 1 : 0)
          const pt = v.clone()
          let snapLink: { fromNode: string; fromSnapId?: string; to: ObjectLinkNode; toLabel: string; toName: string } | undefined
          if (s.snap && !e.shiftKey) {
            const previewBase: SceneObject = { ...s.placing, id: 'preview', pos: xyz(v) }
            const match = findMagneticNodeSnap(
              previewBase,
              eyeLabel,
              v,
              new Set(['preview']),
              s.objects,
              s.parts,
              this.project,
              undefined,
              28,
              220,
            )
            if (match) {
              pt.add(match.delta)
              snapLink = {
                fromNode: eyeLabel,
                to: match.to,
                toLabel: match.toLabel,
                toName: match.toName,
              }
            }
          }
          this.commitPlacementPoint(xyz(pt), snapLink)
          return
        }
        if (s.tool === 'place' && s.snap && !e.shiftKey && s.placing && s.placing.type !== 'skid_plate') {
          const previewObj: SceneObject = { ...s.placing, id: 'preview', pos: xyz(v) }
          const match = findMagneticObjectSnap(
            [previewObj],
            new Set(['preview']),
            s.objects,
            s.parts,
            this.project,
          )
          if (match) {
            const snappedPos: Coord = [
              v.x + match.delta.x,
              v.y + match.delta.y,
              v.z + match.delta.z,
            ]
            this.clear()
            s.addObject(snappedPos, {
              fromNode: match.fromLabel,
              fromSnapId: match.fromSnapId,
              to: match.to,
              toLabel: match.toLabel,
              toName: match.toName,
            })
            return
          }
        }
        this.place(xyz(v))
      } else s.message('Разверните вид к рабочей плоскости')
    } else if (d.cornerId && d.cornerPartId && this.pos.distanceTo(d.from) <= 4) {
      s.onCornerEdit?.(d.cornerPartId, d.cornerId)
    } else if (d.toggleNodeOnClick !== undefined) {
      s.node(d.toggleNodeOnClick, true, 'toggle')
    } else if (d.collapseNodeOnClick !== undefined) {
      s.node(d.collapseNodeOnClick, true, false)
    } else if (d.point < 0 && !d.cornerId && d.gizmoAxis < 0) {
      const sel = d.shift ? new Set(s.selected) : new Set<string>()
      if (d.id) {
        if (sel.has(d.id)) sel.delete(d.id)
        else sel.add(d.id)
      }
      s.select(sel)
    }
  }
  zoom(factor: number) {
    this.marker.hidden = true
    release(this.snapGuide)
    const before = 1 / this.camera.zoom
    this.camera.zoom = T.MathUtils.clamp(this.camera.zoom * factor, 0.005, 100)
    this.camera.updateProjectionMatrix()
    const change = before - 1 / this.camera.zoom
    this.camera.translateX((this.pos.x - this.width / 2) * change)
    this.camera.translateY((this.height / 2 - this.pos.y) * change)
    this.updateGizmo3d()
    this.grid()
    this.notifyZoomSteps()
  }
  private wheel = (e: WheelEvent) => {
    e.preventDefault()
    this.zoom(Math.exp(-e.deltaY * 0.0012))
  }
  begin(
    rotate: boolean,
    point = -1,
    from?: T.Vector2,
    dragOnly = false,
    customAxis?: T.Vector3,
    axisLabel?: string,
  ) {
    if (!this.state.selected.size) return
    if (this.motion) this.clear()
    let points: Set<number> | undefined
    if (this.state.selected.size === 1) {
      const one = this.state.parts.find((p) => this.state.selected.has(p.id))
      if (one && this.state.moveTarget === 'node') {
        const selSet = new Set(this.selectedNodeIndices(one))
        if (point < 0) {
          if (!rotate) {
            point = Math.min(this.state.active, one.pts.length - 1)
            if (selSet.size > 1) points = selSet
          } else if (selSet.size >= 2) {
            points = selSet
          }
        } else if (point >= 0 && point < one.pts.length && selSet.size > 1 && selSet.has(point)) {
          points = selSet
        }
      } else if (!rotate && point < 0 && this.state.moveTarget === 'node' && !one) {
        const shock = this.state.objects.find((o) => this.state.selected.has(o.id) && twoPoint(o))
        if (shock) point = this.state.active === 1 ? 1 : 0
        else {
          const pNode = this.activeObjectHandle()
          if (pNode) point = pNode.index
        }
      }
    }
    this.motion = {
      rotate,
      start: from ?? this.pos.clone(),
      axis: rotate ? normal(this.state.plane) : -1,
      customAxis: customAxis?.clone().normalize(),
      axisLabel,
      value: '',
      point,
      points,
      drag: !!from,
      split: this.down?.separate,
      delta: new T.Vector3(),
      angle: 0,
      baseAngle: 0,
      dragOnly,
    }
    this.apply()
  }
  chooseAxis(axis: number, fromPanel = true) {
    const m = this.motion
    if (!m?.rotate) return
    m.axis = axis
    if (!m.dragOnly && !m.value) m.angle = 0
    if (fromPanel) m.dragOnly = true
    this.apply()
  }
  rotationInput(value: string) {
    const m = this.motion
    if (!m?.rotate) return
    const raw = value.replace(',', '.')
    if (!/^-?\d{0,7}(\.\d{0,8})?$/.test(raw)) return
    m.dragOnly = true
    m.editing = true
    m.value = raw
    m.angle = Number(raw) || 0
    this.apply()
  }
  private rotationFrame(m: Motion) {
    const selectedParts = this.state.parts.filter((p) => this.state.selected.has(p.id))
    const selectedObjects = this.state.objects.filter((o) => this.state.selected.has(o.id))
    if (m.axis === profileAxis && !m.points?.size) {
      if (selectedParts.length) {
        const p = selectedParts[0]
        const axis = startTangent(p)
        const pivot = p.pts.length === 2 && !p.knots ? center([p]) : vec(p.pts[0])
        return { axis, pivot, reference: sideAxes(p, axis).v }
      }
      if (selectedObjects.length) {
        const o = selectedObjects[0]
        const [rx, , rz] = objectBasis(o)
        return { axis: rz, pivot: vec(o.pos), reference: rx }
      }
    }
    return {
      axis: vectors[m.axis],
      pivot:
        m.points?.size && selectedParts.length === 1
          ? this.selectedNodesCenter(selectedParts[0], m.points)
          : itemsCenter(selectedParts, selectedObjects),
      reference: vectors[(m.axis + 1) % 3],
    }
  }
  private rotationDelta(m: Motion) {
    const { pivot, axis } = this.rotationFrame(m)
    const mid = this.screen(pivot)
    const normal = this.camera.getWorldDirection(new T.Vector3())
    const dot = normal.dot(axis)
    // Near edge-on views have no reliable ray/plane intersection.
    if (Math.abs(dot) < 0.12) {
      const delta = this.pos.clone().sub(m.start)
      const tangent = normal.cross(axis).normalize()
      return new T.Vector3(delta.x, -delta.y, 0).applyQuaternion(this.camera.quaternion).dot(tangent) * 0.5
    }
    if (m.start.distanceTo(mid) < 18) return (this.pos.x - m.start.x) * 0.5
    const radial = (point: T.Vector2) => {
      const d = new T.Vector3(point.x - mid.x, mid.y - point.y, 0).applyQuaternion(this.camera.quaternion)
      return d.addScaledVector(normal, -d.dot(axis) / dot)
    }
    const a = radial(m.start),
      b = radial(this.pos)
    return (Math.atan2(a.clone().cross(b).dot(axis), a.dot(b)) * 180) / Math.PI
  }
  private drawRotationGuide(m: Motion) {
    const { pivot, axis, reference } = this.rotationFrame(m)
    const radius = 78 / this.camera.zoom
    const at = (angle: number) =>
      reference.clone().applyAxisAngle(axis, angle).multiplyScalar(radius).add(pivot)
    const color = ['#ef7372', '#61cf94', '#73aaff', '#ffca28'][m.axis]
    const g = this.rotationGuide
    release(g)
    g.add(
      line(
        [
          pivot.clone().addScaledVector(axis, -radius * 1.6),
          pivot.clone().addScaledVector(axis, radius * 1.6),
        ],
        color,
        true,
      ),
    )
    g.add(
      line(
        Array.from({ length: 97 }, (_, i) => at((i * Math.PI) / 48)),
        color,
        true,
      ),
    )
    g.add(line([at(0), pivot, at((m.angle * Math.PI) / 180)], '#f1f3fa', true))
    this.dot(pivot, g, color, -1)
    this.dot(at((m.angle * Math.PI) / 180), g, '#ffffff', -1)
  }
  private apply(free = false, pointer = false) {
    this.marker.hidden = true
    release(this.snapGuide)
    release(this.moveGuide)
    this.pendingMagneticSnap = undefined
    const m = this.motion!,
      s = this.state
    const selectedParts = s.parts.filter((p) => s.selected.has(p.id))
    const selectedObjects = s.objects.filter((o) => s.selected.has(o.id))
    const pivot = itemsCenter(selectedParts, selectedObjects)
    const n = normal(s.plane)
    const snap = s.snap && !free
    const step = this.moveStep()
    const degStep = this.angleStep()
    let axis = m.axis
    if (axis < 0 && !m.customAxis && m.value) axis = n === 0 ? 1 : 0
    const diff = this.pos.clone().sub(m.start)
    const numeric = Number(m.value) || 0
    let text = ''
    if (m.rotate) {
      if (m.value) m.angle = numeric
      else if (pointer) {
        const deg = this.rotationDelta(m)
        m.angle = m.baseAngle + (snap ? round(deg, degStep) : deg)
      }
    } else {
      const shockEyeObj =
        !m.rotate && m.point >= 0 && !selectedParts.length && selectedObjects.length === 1 && twoPoint(selectedObjects[0])
          ? selectedObjects[0]
          : undefined
      const paramNodeObj =
        !m.rotate &&
        m.point >= 0 &&
        !selectedParts.length &&
        selectedObjects.length === 1 &&
        !shockEyeObj &&
        objectHasNodeHandles(selectedObjects[0])
          ? selectedObjects[0]
          : undefined
      const paramHandles = paramNodeObj ? objectNodeHandles(paramNodeObj, s.parts) : undefined
      const paramHandle = paramHandles ? paramHandles[Math.max(0, Math.min(m.point, paramHandles.length - 1))] : undefined
      const paramNodeOrigin = paramHandle ? paramHandle.point : undefined
      const shockEyeIdx = m.point === 1 ? 1 : 0
      const shockEyes = shockEyeObj ? endPoints(shockEyeObj) : undefined
      const shockBaseEye = shockEyes ? shockEyes[shockEyeIdx] : undefined
      const shockOtherEye = shockEyes ? shockEyes[1 - shockEyeIdx] : undefined
      const dirVec = m.customAxis ?? (axis >= 0 ? vectors[axis] : undefined)
      const nodesOrigin =
        selectedParts.length === 1 && !selectedObjects.length && (m.points?.size || m.point >= 0)
          ? m.points?.size
            ? this.selectedNodesCenter(selectedParts[0], m.points)
            : vec(selectedParts[0].pts[Math.min(m.point, selectedParts[0].pts.length - 1)])
          : undefined
      if (dirVec) {
        const originForAxis = shockBaseEye ?? paramNodeOrigin ?? nodesOrigin ?? pivot
        const dir = this.screen(originForAxis.clone().add(dirVec)).sub(this.screen(originForAxis))
        const units = dir.lengthSq() > 1e-8 ? diff.dot(dir) / dir.lengthSq() : -diff.y / this.camera.zoom
        m.delta.copy(dirVec).multiplyScalar(m.value ? numeric : snap ? round(units, step) : units)
        if (paramHandle) m.delta.copy(projectDeltaOntoHandle(paramHandle, m.delta))
        const baseOrigin = shockBaseEye ?? paramNodeOrigin ?? nodesOrigin ?? itemsCenter(selectedParts, selectedObjects)
        const col = paramHandle
          ? (paramHandle.axisColors[paramHandle.axes.findIndex((a) => Math.abs(a.dot(dirVec)) > 0.99)] ?? '#ffca28')
          : m.customAxis
            ? '#ffca28'
            : ['#ef7372', '#61cf94', '#73aaff'][axis]
        this.moveGuide.add(
          line(
            [baseOrigin.clone().addScaledVector(dirVec, -4000), baseOrigin.clone().addScaledVector(dirVec, 4000)],
            col,
            true,
          ),
        )
        const label = m.axisLabel ?? axes[axis]
        text = 'Сдвиг ' + label + '   ' + fmt(m.delta.dot(dirVec)) + ' мм'
      } else {
        const chainAxis = shockEyeObj?.type === 'chain' ? objectBasis(shockEyeObj)[1] : undefined
        const paramPlaneNormal =
          paramHandle && paramHandle.axes.length === 2
            ? paramHandle.axes[0].clone().cross(paramHandle.axes[1]).normalize()
            : undefined
        if (
          paramPlaneNormal &&
          paramNodeOrigin &&
          Math.abs(paramPlaneNormal.dot(this.camera.getWorldDirection(new T.Vector3()))) > 0.2
        ) {
          const plane = new T.Plane().setFromNormalAndCoplanarPoint(paramPlaneNormal, paramNodeOrigin)
          const projectDrag = (pos: T.Vector2) => {
            this.ray.setFromCamera(
              new T.Vector2((2 * pos.x) / this.width - 1, 1 - (2 * pos.y) / this.height),
              this.camera,
            )
            return this.ray.ray.intersectPlane(plane, new T.Vector3())
          }
          const a = projectDrag(m.start),
            b = projectDrag(this.pos)
          if (a && b) m.delta.copy(b).sub(a)
          if (snap) {
            const [ax0, ax1] = paramHandle!.axes
            const d0 = round(m.delta.dot(ax0), step)
            const d1 = round(m.delta.dot(ax1), step)
            m.delta.copy(ax0).multiplyScalar(d0).addScaledVector(ax1, d1)
          }
        } else if (chainAxis && shockBaseEye && Math.abs(chainAxis.dot(this.camera.getWorldDirection(new T.Vector3()))) > 0.2) {
          // Drag in the sprocket plane, including when the active grid is on another face.
          const plane = new T.Plane().setFromNormalAndCoplanarPoint(chainAxis, shockBaseEye)
          const projectDrag = (pos: T.Vector2) => {
            this.ray.setFromCamera(new T.Vector2(2 * pos.x / this.width - 1, 1 - 2 * pos.y / this.height), this.camera)
            return this.ray.ray.intersectPlane(plane, new T.Vector3())
          }
          const a = projectDrag(m.start), b = projectDrag(this.pos)
          if (a && b) m.delta.copy(b).sub(a)
          if (snap) {
            for (let i = 0; i < 3; i++) m.delta.setComponent(i, round(m.delta.getComponent(i), step))
            m.delta.projectOnPlane(chainAxis)
          }
        } else {
          const z = (shockBaseEye ?? paramNodeOrigin ?? nodesOrigin ?? pivot).getComponent(n),
            a = this.planeAt(m.start, z),
            b = this.planeAt(this.pos, z)
          if (a && b) m.delta.copy(b).sub(a)
          if (snap) for (let i = 0; i < 3; i++) m.delta.setComponent(i, round(m.delta.getComponent(i), step))
          if (paramHandle) m.delta.copy(projectDeltaOntoHandle(paramHandle, m.delta))
        }
        if (m.point >= 0 && snap && selectedParts.length) {
          const current = s.parts.find((p) => s.selected.has(p.id))!
          const handle = controls(current).find((c) => c.index === m.point)?.point
          if (handle) {
            const hit = this.snapped(false, handle.getComponent(n), current.id)
            if (hit) {
              m.delta.copy(hit).sub(handle)
              s.coords(xyz(hit))
            }
          }
        }
        text =
          'Сдвиг ' +
          xyz(m.delta)
            .map((x) => fmt(x))
            .join(' / ') +
          ' мм'
      }
      if (paramNodeObj && paramHandle) {
        const applied = applyObjectNodeDrag(paramNodeObj, paramHandle.label, m.delta)
        text = applied ? `${paramHandle.label} · ${applied.summary}` : paramHandle.label
      } else if (shockEyeObj && shockBaseEye && shockOtherEye) {
        const eyeLabel = endLabel(shockEyeObj, shockEyeIdx)
        if (snap && !free && !m.value) {
          const match = findMagneticNodeSnap(
            shockEyeObj,
            eyeLabel,
            shockBaseEye.clone().add(m.delta),
            new Set([shockEyeObj.id, shockEyeObj.mirror?.peer ?? '']),
            s.objects,
            s.parts,
            this.project,
            dirVec,
            28,
            220,
          )
          if (match) {
            m.delta.add(match.delta)
            this.pendingMagneticSnap = match
            this.ring(match.worldPoint, this.snapGuide, '#59efb4')
            this.showMarker(match.worldPoint, 'Магнит: ' + eyeLabel + ' ↔ ' + match.toLabel)
            text = `${eyeLabel} · Длина ${fmt(shockOtherEye.distanceTo(shockBaseEye.clone().add(m.delta)), 1)} мм · Магнит: ${match.toName}`
          } else {
            text = `${eyeLabel} · Длина ${fmt(shockOtherEye.distanceTo(shockBaseEye.clone().add(m.delta)), 1)} мм`
          }
        } else {
          text = `${eyeLabel} · Длина ${fmt(shockOtherEye.distanceTo(shockBaseEye.clone().add(m.delta)), 1)} мм`
        }
      } else if (snap && !free && !m.value && selectedObjects.length > 0 && !selectedParts.length) {
        const movingSet = connectedObjectIds(s.links, s.selected, s.objects, s.parts)
        const tentativeMoving = transformSceneObjects(selectedObjects, s.selected, m.delta, pivot)
        const match = findMagneticObjectSnap(
          tentativeMoving,
          movingSet,
          s.objects,
          s.parts,
          this.project,
          dirVec,
        )
        if (match) {
          m.delta.add(match.delta)
          this.pendingMagneticSnap = match
          this.ring(match.worldPoint, this.snapGuide, '#59efb4')
          this.showMarker(match.worldPoint, 'Магнит: ' + match.fromLabel + ' ↔ ' + match.toLabel)
          text += ' · Магнит: ' + match.fromLabel + ' ↔ ' + match.toName
        }
      }
    }
    if (!m.rotate) s.status(text + '   ·   X Y Z E   ·   Enter / Esc')
    const { parts, objects } = this.transformed()
    if (m.rotate) {
      const one = s.selected.size === 1 ? parts.find((p) => s.selected.has(p.id)) : undefined
      s.rotation({
        axis,
        value: m.editing || m.value ? m.value.replace('.', ',') : fmt(m.angle),
        dragOnly: m.dragOnly,
        roll: one ? profileAngle(one) : undefined,
      })
    }
    if (parts.every(validPart) && objects.every(validSceneObject)) {
      this.rebuild(syncLinkedEndpoints(parts, objects, s.links), objects)
    }
  }
  private transformed() {
    const m = this.motion!,
      s = this.state
    const nextParts =
      m.rotate && m.axis === profileAxis && !m.points?.size
        ? s.parts.map((p) => (s.selected.has(p.id) ? { ...p, up: rolledUp(p, m.angle) } : p))
        : transform(
            s.parts,
            s.selected,
            m.delta,
            m.rotate ? vectors[m.axis] : undefined,
            m.angle,
            m.points?.size ? m.points : m.point,
            m.split,
          )
    const selectedParts = s.parts.filter((p) => s.selected.has(p.id))
    const selectedObjects = s.objects.filter((o) => s.selected.has(o.id))
    if (!m.rotate && m.point >= 0 && !selectedParts.length && selectedObjects.length === 1 && twoPoint(selectedObjects[0])) {
      const eyeIdx = m.point === 1 ? 1 : 0
      const [bot0, top0] = endPoints(selectedObjects[0])
      const fitted = fitEnds(
        selectedObjects[0],
        eyeIdx === 0 ? bot0.clone().add(m.delta) : bot0,
        eyeIdx === 1 ? top0.clone().add(m.delta) : top0,
        (1 - eyeIdx) as 0 | 1,
      )
      const nextObjects = s.objects.map((o) => (o.id === fitted.id ? fitted : o))
      return {
        parts: s.parts,
        objects: syncObjectMirrors(nextObjects, s.selected),
      }
    }
    if (!m.rotate && m.point >= 0 && !selectedParts.length && selectedObjects.length === 1 && objectHasNodeHandles(selectedObjects[0])) {
      const target = selectedObjects[0]
      const handles = objectNodeHandles(target, s.parts)
      const handle = handles[Math.max(0, Math.min(m.point, handles.length - 1))]
      if (handle) {
        const applied = applyObjectNodeDrag(target, handle.label, m.delta)
        if (applied) {
          const nextObjects = s.objects.map((o) => (o.id === applied.obj.id ? applied.obj : o))
          const mirrored = syncObjectMirrors(nextObjects, s.selected)
          const detachedBaseLabel =
            handle.label === 'База к раме низ' || handle.label === 'Крепление низ'
              ? 'База к раме низ'
              : handle.label === 'База к раме верх' || handle.label === 'Крепление верх'
                ? 'База к раме верх'
                : ''
          const linkPool = detachedBaseLabel
            ? removeObjectNodeLinks(s.links, target.id, detachedBaseLabel)
            : s.links
          const synced = syncObjectLinks(mirrored, s.objects, s.parts, s.parts, linkPool, s.selected, new Set())
          return {
            parts: syncLinkedEndpoints(s.parts, synced, s.links),
            objects: synced,
          }
        }
      }
      return { parts: s.parts, objects: s.objects }
    }
    const pivot = itemsCenter(selectedParts, selectedObjects)
    const nextObjects =
      m.rotate && m.axis === profileAxis
        ? rollSceneObjects(s.objects, s.selected, m.angle)
        : transformSceneObjects(
            s.objects,
            s.selected,
            m.delta,
            pivot,
            m.rotate ? vectors[m.axis] : undefined,
            m.angle,
          )
    const syncedParts = syncAll(nextParts, s.parts, s.pins, s.selected)
    const mirroredObjects = syncObjectMirrors(nextObjects, s.selected)
    return {
      parts: syncedParts,
      objects: syncObjectLinks(
        mirroredObjects,
        s.objects,
        syncedParts,
        s.parts,
        s.links,
        s.selected,
        s.selected,
      ),
    }
  }
  finish() {
    if (!this.motion) return
    if (this.motion.rotate) {
      if (this.motion.value && !Number.isFinite(Number(this.motion.value))) {
        this.state.message('Введите угол в градусах')
        return
      }
      if (this.motion.angle % 360 === 0) {
        this.clear()
        return
      }
    }
    const s = this.state
    const snapMatch = !this.motion.rotate ? this.pendingMagneticSnap : undefined
    const draggedShockEye =
      !this.motion.rotate &&
      this.motion.point >= 0 &&
      !s.parts.some((pt) => s.selected.has(pt.id))
        ? s.objects.find((o) => s.selected.has(o.id) && twoPoint(o))
        : undefined
    const draggedParamNode =
      !this.motion.rotate &&
      this.motion.point >= 0 &&
      !s.parts.some((pt) => s.selected.has(pt.id)) &&
      !draggedShockEye
        ? s.objects.find((o) => s.selected.has(o.id) && objectHasNodeHandles(o))
        : undefined
    // A click on a handle must not round the shock length or detach both mirrored eyes.
    if ((draggedShockEye || draggedParamNode) && !snapMatch && this.motion.delta.lengthSq() < 1e-12) {
      this.clear()
      return
    }
    const draggedEyeLabel = draggedShockEye ? endLabel(draggedShockEye, this.motion.point === 1 ? 1 : 0) : ''
    const { parts, objects } = this.transformed()
    if (draggedShockEye?.type === 'chain' && snapMatch &&
        driveTarget(s.links, draggedShockEye.id, endLabel(draggedShockEye, 1 - this.motion.point))?.id === snapMatch.to.id) {
      this.clear()
      s.message('Выберите другую звезду для второго центра')
      return
    }
    if (draggedShockEye?.type === 'chain' && !snapMatch) {
      const error = driveError('chain', objects.find(o=>o.id===draggedShockEye.id)!.params)
      if (error) {
        this.clear()
        s.message(error)
        return
      }
    }
    let newLinks: ObjectLink[] | undefined
    if (draggedShockEye || snapMatch) {
      let baseLinks = s.links
      if (draggedShockEye) {
        baseLinks = removeObjectNodeLinks(baseLinks, draggedShockEye.id, draggedEyeLabel)
        if (draggedShockEye.mirror) {
          baseLinks = removeObjectNodeLinks(baseLinks, draggedShockEye.mirror.peer, draggedEyeLabel)
        }
        newLinks = baseLinks
      }
      if (snapMatch) {
        newLinks = addObjectLink(
          baseLinks,
          { kind: 'object', id: snapMatch.fromObjId, node: snapMatch.fromLabel, snapId: snapMatch.fromSnapId },
          snapMatch.to,
        )
        const fromObj = objects.find((o) => o.id === snapMatch.fromObjId)
        if (fromObj?.mirror) {
          if (snapMatch.to.kind === 'object') {
            const toObj = objects.find((o) => o.id === snapMatch.to.id)
            if (toObj?.type === 'rear_swingarm' && /^Ухо аморта (лев|прав)\.$/.test(String(snapMatch.to.node))) {
              newLinks = addObjectLink(
                newLinks,
                { kind: 'object', id: fromObj.mirror.peer, node: snapMatch.fromLabel, snapId: snapMatch.fromSnapId },
                { ...snapMatch.to, node: snapMatch.to.node === 'Ухо аморта лев.' ? 'Ухо аморта прав.' : 'Ухо аморта лев.' },
              )
            } else if (toObj?.mirror) {
              newLinks = addObjectLink(
                newLinks,
                { kind: 'object', id: fromObj.mirror.peer, node: snapMatch.fromLabel, snapId: snapMatch.fromSnapId },
                { ...snapMatch.to, id: toObj.mirror.peer },
              )
            }
          } else {
            const toPart = parts.find((pt) => pt.id === snapMatch.to.id)
            if (toPart?.mirror) {
              newLinks = addObjectLink(
                newLinks,
                { kind: 'object', id: fromObj.mirror.peer, node: snapMatch.fromLabel, snapId: snapMatch.fromSnapId },
                { kind: 'part', id: toPart.mirror.peer, node: snapMatch.to.node },
              )
            }
          }
        }
      }
    }
    this.clear()
    if (parts.every(validPart) && objects.every(validSceneObject)) {
      this.state.edit(parts, objects, newLinks)
      if (snapMatch) {
        const fromObj = objects.find((o) => o.id === snapMatch.fromObjId)
        this.state.message(
          `Привязано: ${fromObj?.name ?? ''} (${snapMatch.fromLabel}) ↔ ${snapMatch.toName} (${snapMatch.toLabel})`,
        )
      }
    } else {
      this.state.message('Проверьте координаты и длину')
    }
  }
  clear() {
    this.marker.hidden = true
    this.pendingMagneticSnap = undefined
    this.twoPointDraft = undefined
    release(this.penHover)
    release(this.ghost)
    release(this.drawGuide)
    release(this.snapGuide)
    release(this.moveGuide)
    release(this.paramGuide)
    this.draft = []
    this.knots = []
    this.penRedo = []
    this.drawAxis = -1
    this.drawInput = ''
    this.drawHeightOverride = undefined
    this.state.count(0)
    if (this.measure) this.state.onMeasurePoints?.()
    this.measure = undefined
    this.state.status('')
    if (this.motion) {
      if (this.motion.rotate) {
        this.state.rotation()
        release(this.rotationGuide)
      }
      this.motion = undefined
      this.rebuild(this.state.parts, this.state.objects)
    }
    this.updateGizmo3d()
    this.render()
  }
  key(e: KeyboardEvent) {
    if (this.motion) {
      const m = this.motion
      if (e.key === 'Escape') this.clear()
      else if (e.key === 'Enter' || e.code === 'NumpadEnter') this.finish()
      else {
        const axis = axes.findIndex((x) => e.code === 'Key' + x)
        if (m.rotate && (axis >= 0 || e.code === 'KeyR')) {
          if (!e.repeat) this.chooseAxis(axis >= 0 ? axis : profileAxis, false)
          return true
        }
        if (!m.rotate && e.code === 'KeyE') {
          const pNode = this.activeObjectHandle()
          if (pNode) {
            m.customAxis = pNode.handle.axes[0].clone()
            m.axisLabel = pNode.handle.axisLabels[0]
            m.axis = -1
          } else {
            const selectedParts = this.state.parts.filter((p) => this.state.selected.has(p.id))
            const selectedObjects = this.state.objects.filter((o) => this.state.selected.has(o.id))
            if (selectedParts.length || selectedObjects.length) {
              const { axes: dirs } = this.moveAxes()
              m.customAxis =
                this.state.gizmoSpace === 'world'
                  ? selectedParts.length
                    ? this.partBasis(selectedParts[0])[0]
                    : objectBasis(selectedObjects[0])[0]
                  : dirs[0].clone()
              m.axisLabel = 'Вдоль грани'
              m.axis = -1
            }
          }
        } else if (axis >= 0) {
          const pNode = this.activeObjectHandle()
          if (pNode) {
            const dir = vectors[axis]
            const matchIdx = pNode.handle.axes.findIndex((a) => Math.abs(a.dot(dir)) > 0.7)
            if (matchIdx >= 0) {
              m.customAxis = pNode.handle.axes[matchIdx].clone()
              m.axisLabel = pNode.handle.axisLabels[matchIdx]
              m.axis = -1
            } else {
              this.state.message(pNode.handle.hint ?? 'Ось недоступна для этого узла')
              return true
            }
          } else {
            m.customAxis = undefined
            m.axisLabel = undefined
            m.axis = axis
          }
        } else if (e.key === 'Backspace') {
          m.value = m.value.slice(0, -1)
          if (!m.value) m.angle = 0
        } else if (/^[0-9.,-]$/.test(e.key)) {
          const str = m.value + e.key.replace(',', '.')
          if (/^-?\d{0,7}(\.\d{0,8})?$/.test(str)) m.value = str
        }
        this.apply()
      }
      return true
    }
    if (this.state.tool !== 'select' && this.draft.length > 0 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const axis = axes.findIndex((x) => e.code === 'Key' + x)
      if (axis >= 0) {
        this.drawAxis = this.drawAxis === axis ? -1 : axis
        const v = this.snapped(e.shiftKey)
        if (v) {
          this.pointer = v
          this.state.coords(xyz(v))
          this.drawPreview(v)
        }
        return true
      }
      if (this.drawInput && (e.key === 'Enter' || e.code === 'NumpadEnter')) {
        const d = Number(this.drawInput)
        const ref = vec(this.draft.at(-1)!)
        const dir =
          this.drawAxis >= 0
            ? vectors[this.drawAxis]
            : this.pointer && this.pointer.distanceTo(ref) > 1e-6
              ? this.pointer.clone().sub(ref).normalize()
              : vectors[normal(this.state.plane) === 0 ? 1 : 0]
        this.drawInput = ''
        if (Number.isFinite(d) && Math.abs(d) > 1e-6) {
          this.place(xyz(ref.clone().addScaledVector(dir, d)))
        } else if (this.pointer) {
          this.drawPreview(this.pointer)
        }
        return true
      }
      if (this.drawInput && e.key === 'Backspace') {
        this.drawInput = this.drawInput.slice(0, -1)
        if (this.pointer) this.drawPreview(this.pointer)
        return true
      }
      if (/^[0-9.,-]$/.test(e.key)) {
        const str = this.drawInput + e.key.replace(',', '.')
        if (/^-?\d{0,7}(\.\d{0,8})?$/.test(str)) {
          this.drawInput = str
          if (this.pointer) this.drawPreview(this.pointer)
        }
        return true
      }
    }
    if (this.state.tool === 'pen') {
      const cmd = e.ctrlKey || e.metaKey
      if (e.key === 'Enter') {
        this.finishPen()
        return true
      }
      if (cmd && (e.code === 'KeyY' || (e.code === 'KeyZ' && e.shiftKey))) {
        this.redoPen()
        return true
      }
      if (e.key === 'Backspace' || e.key === 'Delete' || (cmd && e.code === 'KeyZ')) {
        this.undoPen()
        return true
      }
    }
    if (e.key === 'Backspace' && this.state.tool !== 'select') {
      if (this.measure) {
        this.clear()
        return true
      }
      this.draft.pop()
      this.drawAxis = -1
      this.drawInput = ''
      if (this.pointer) this.drawPreview(this.pointer)
      return true
    }
    if (e.key === 'Escape') {
      this.clear()
      this.state.cancel()
      return true
    }
    return false
  }
}
