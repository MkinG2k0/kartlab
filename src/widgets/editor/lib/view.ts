import * as T from 'three'
import { driveTarget, endPoints, fitEnds, twoPoint, endLabel } from '@/entities/project'
import { driveError } from '@/entities/project/catalog'
import type { CutMesh } from '@/entities/project/geometry'
import { lighting, member, projectContinuousMirrors, release } from '@/entities/project/geometry'
import { mirrored, near, reversePath, toPath } from '@/entities/project/geometry'
import { CameraRig } from './CameraRig'
import { AxesOverlay } from './AxesOverlay'
import { findGuide, findMeasurementSnap, paintGuides } from './guides'
import { planDrawingSnap } from './drawingSnap'
import { alignmentAnchorAt, chainLoopAt, meshItemAtRay, nearestHandleAt, partControlAt, sceneItemAtRay } from './scenePicking'
import { buildParamHoverGuide, buildPartParamHoverGuide, type PartHoverParam } from '@/entities/project/ui'
import {
  controls,
  partLength,
  bezier,
  segments,
  type Knot,
  type JointRule,
  type Path,
  type Symmetry,
  center,
  partCenter,
  mirrorPart,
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
  type PinRef,
  type Profile,
  type SceneObject,
  type CustomSnapPoint,
} from '@/entities/project'
import {
  buildSceneObjectMesh,

  mirrorSceneObject,
  objectBasis,
  rollSceneObjects,

  syncObjectMirrors,
  transformSceneObjects,
} from '@/entities/project/catalog'
import {
  addObjectLink,
  connectedObjectIds,
  findMagneticNodeSnap,
  findMagneticObjectSnap,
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
  type SectionConfig,
} from '@/features/inspect-project'

import { layoutPointDimension, type MeasurementBounds, type MeasurementOverlay, type MeasurementPlane } from '@/features/inspect-project'
import { nodeAlignmentAnchors } from '@/features/edit-project'

import { axes, normal, type CameraView, type Plane, type Projection3d } from '@/shared/lib/viewport'
import { ViewportGrid } from './viewportGrid'
import { ViewModelLayer, type AssemblyVisualState } from './viewModelLayer'
import { ViewSectionLayer, type SectionHandle } from './viewSectionLayer'
import { ViewSelectionLayer } from './viewSelectionLayer'
import { dot, line, ring } from './viewPrimitives'

export type { AssemblyVisualState } from './viewModelLayer'

export type Tool = 'select' | 'line' | 'curve' | 'measure' | 'pen' | 'place'
export type GizmoSpace = 'world' | 'local' | 'ref'
export type MoveTarget = 'part' | 'node'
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
const NO_SCENE_OBJECTS: SceneObject[] = []

type State = Settings & {
  projection3d?: Projection3d
  cuts: Map<string, CutMesh>
  physicalMirrors?: ReturnType<typeof projectContinuousMirrors>
  physicalCuts?: ReadonlyMap<string, CutMesh>
  mirrorRules?: JointRule[]
  parts: Part[]
  objects: SceneObject[]
  hideSceneObjects?: boolean
  selected: Set<string>
  tool: Tool
  profile: Profile
  placing?: Omit<SceneObject, 'id' | 'pos'>
  placingTwoPoint?: boolean
  symmetry: Symmetry
  pickMode: '' | 'symmetry' | 'refEdge' | 'plateLines' | 'linkObject' | 'linkObjectKeepPos' | 'alignNode'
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
  diagnosticPoints?: [Coord, Coord] | null
  onCornerEdit?: (partId: string, cornerId: string) => void
  edit: (parts: Part[], objects?: SceneObject[], newLinks?: ObjectLink[]) => void
  message: (text: string) => void
  status: (text: string) => void
  rotation: (rotation?: Rotation) => void
  coords: (v: Coord) => void
  cancel: () => void
  onCameraView: (view: CameraView) => void
  onSymmetryOrigin: (origin: Coord) => void
  onRefEdge: (name: string) => void
  onTogglePlatePart?: (partId: string) => void
  onLinkPick?: (kind: 'object' | 'part', id: string) => void
  onAlignmentPick?: (target: PinRef) => void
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
  private readonly rig = new CameraRig()
  private get camera() { return this.rig.camera }
  private objects = new T.Group()
  private modelLayer = new ViewModelLayer(this.objects)
  private selectionLayer = new ViewSelectionLayer()
  private lattice = new ViewportGrid()
  private ghost = new T.Group()
  private penHover = new T.Group()
  private rotationGuide = new T.Group()
  private drawGuide = new T.Group()
  private snapGuide = new T.Group()
  private alignmentGuide = new T.Group()
  private diagnosticGuide = new T.Group()
  private cameraView: CameraView = '3D'
  private symmetryGroup = new T.Group()
  private gizmo3d = new T.Group()
  private moveGuide = new T.Group()
  private paramGuide = new T.Group()
  private sectionLayer = new ViewSectionLayer()
  private measurementLines = new T.Group()
  private measurementLabels = document.createElement('div')
  private fixedLength = 0
  private ray = new T.Raycaster()
  private observer: ResizeObserver
  private get width() { return this.rig.width }
  private get height() { return this.rig.height }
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
  private get cached() {
    return this.modelLayer.parts
  }
  private get cachedObjects() {
    return this.modelLayer.objects
  }
  private axesOverlay: AxesOverlay
  private guides: HTMLCanvasElement
  private marker: HTMLDivElement
  private pointer?: T.Vector3
  private drawAxis = -1
  private drawInput = ''
  private drawHeightOverride?: number
  private refBasis?: { axes: [T.Vector3, T.Vector3, T.Vector3]; name: string }
  private hoveredGizmo = -1
  private pendingMagneticSnap?: MagneticSnapMatch
  private lastReportedMoveStep?: number
  private lastReportedAngleStep?: number
  private sectionHandleHit?: SectionHandle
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
    this.guides = canvas.parentElement!.querySelector('canvas.guides')!
    this.marker = canvas.parentElement!.querySelector('.snap-marker')!
    this.measurementLabels.className = 'measurement-labels'
    this.measurementLabels.setAttribute('aria-hidden', 'true')
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
    canvas.parentElement!.appendChild(this.measurementLabels)
    this.renderer.localClippingEnabled = true
    lighting(this.scene)
    this.scene.add(
      this.objects,
      this.selectionLayer.handles,
      this.lattice,
      this.symmetryGroup,
      this.ghost,
      this.penHover,
      this.drawGuide,
      this.snapGuide,
      this.alignmentGuide,
      this.diagnosticGuide,
      this.selectionLayer.constructionMarks,
      this.moveGuide,
      this.paramGuide,
      this.rotationGuide,
      this.gizmo3d,
      this.sectionLayer.sectionVisual,
      this.sectionLayer.sectionContours,
      this.measurementLines,
    )
    this.canvas.addEventListener('pointerdown', this.press)
    this.canvas.addEventListener('pointermove', this.move)
    this.canvas.addEventListener('pointerup', this.up)
    this.canvas.addEventListener('pointercancel', this.abortPointer)
    this.canvas.addEventListener('pointerleave', this.leave)
    this.canvas.addEventListener('wheel', this.wheel, { passive: false })
    window.addEventListener('keydown', this.endpointAlt)
    window.addEventListener('keyup', this.endpointAlt)
    this.axesOverlay = new AxesOverlay(
      canvas.parentElement!.querySelector<HTMLDivElement>('.axes-cube')!,
      () => this.camera.quaternion,
      () => this.cameraView,
      { orbit: (delta) => this.orbit(delta), orientAxis: (axis, sign, up) => this.orientAxis(axis, sign, up) },
    )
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
    window.removeEventListener('keydown', this.endpointAlt)
    window.removeEventListener('keyup', this.endpointAlt)
    this.axesOverlay.destroy()
    this.modelLayer.dispose()
    release(this.scene)
    this.renderer.dispose()
    this.measurementLabels.remove()
  }
  update(s: State) {
    const prev = this.state
    this.state = s
    if (this.cameraView === '3D' && prev.projection3d !== s.projection3d &&
        this.rig.setProjection(s.projection3d ?? 'orthographic')) {
      this.marker.hidden = true
      release(this.snapGuide)
      this.pendingMagneticSnap = undefined
      this.grid()
      this.notifyZoomSteps()
      this.updateGizmo3d()
      this.axesWidget()
      this.render()
    }
    if (prev.diagnosticPoints !== s.diagnosticPoints) {
      release(this.diagnosticGuide)
      s.diagnosticPoints?.forEach((point, index) => {
        const marker = new T.Points(
          new T.BufferGeometry().setFromPoints([vec(point)]),
          new T.PointsMaterial({
            color: index === 0 ? '#ffca28' : '#63ecff',
            size: index === 0 ? 13 : 7,
            sizeAttenuation: false,
            depthTest: false,
            depthWrite: false,
          }),
        )
        marker.renderOrder = 31 + index
        this.diagnosticGuide.add(marker)
      })
      this.render()
    }
    const objectVisibilityChanged = Boolean(prev.hideSceneObjects) !== Boolean(s.hideSceneObjects)
    if (objectVisibilityChanged || prev.lines !== s.lines || prev.snap !== s.snap || prev.parts !== s.parts || prev.objects !== s.objects) {
      this.marker.hidden = true
      release(this.snapGuide)
      if (objectVisibilityChanged) this.pendingMagneticSnap = undefined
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
      if (s.measureNavigate || s.pickMode === 'alignNode' || prev.pickMode === 'alignNode') {
        this.marker.hidden = true
        release(this.snapGuide)
        release(this.drawGuide)
      }
      this.updateGizmo3d()
    }
    if (
      prev.pickMode !== s.pickMode ||
      (s.pickMode === 'alignNode' && (prev.parts !== s.parts || prev.active !== s.active || prev.selected !== s.selected))
    ) {
      this.updateAlignmentGuide()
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
      objectVisibilityChanged ||
      prev.lines !== s.lines ||
      prev.cuts !== s.cuts ||
      prev.physicalMirrors !== s.physicalMirrors ||
      prev.physicalCuts !== s.physicalCuts ||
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
      objectVisibilityChanged ||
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
      (profileChanged || objectVisibilityChanged || prev.symmetry !== s.symmetry || prev.placing !== s.placing) &&
      this.pointer
    )
      this.drawPreview(this.pointer)
  }
  private resize = () => {
    this.marker.hidden = true
    const w = this.canvas.clientWidth,
      h = this.canvas.clientHeight
    if (!w || !h) return
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.setSize(w, h, false)
    this.rig.resize(w, h)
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
    return this.modelLayer.measurementBounds(id)
  }
  allMeasurementBounds(): { map: Map<string, MeasurementBounds>; boxes: MeasurementBounds[] } {
    return this.modelLayer.allMeasurementBounds()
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
  orientAxis(axis: number, sign: 1 | -1 = 1, up?: T.Vector3) {
    this.rig.setProjection('orthographic')
    this.rig.orientAxis(this.orbitPivot(), axis, sign, up)
    this.grid()
    this.notifyZoomSteps()
    this.updateGizmo3d()
    this.reportCameraView((['YZ', 'XZ', 'XY'] as const)[axis])
    this.axesWidget()
    this.render()
  }
  private axesWidget() {
    this.axesOverlay.draw()
  }
  private moveStep() {
    return adaptiveMoveStep(this.state.step, this.rig.pixelsPerUnit())
  }
  private angleStep() {
    return adaptiveAngleStep(this.rig.pixelsPerUnit())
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
    const { grid, plane, height, step } = this.state
    this.lattice.visible = grid
    if (grid) this.lattice.update(plane, height, step, this.rig.pixelsPerUnit())
    this.render()
  }
  // Mask render and snap candidates only; transformations still need the complete model.
  private get sceneObjectCandidates() {
    return this.state.hideSceneObjects ? NO_SCENE_OBJECTS : this.state.objects
  }

  private get scenePartCandidates() {
    return this.state.hideSceneObjects ? this.state.parts.filter((part) => !part.route) : this.state.parts
  }

  private orbitPivot() {
    const selectedParts = this.scenePartCandidates.filter((p) => this.state.selected.has(p.id))
    const selectedObjects = this.sceneObjectCandidates.filter((o) => this.state.selected.has(o.id))
    if (selectedParts.length || selectedObjects.length) return itemsCenter(selectedParts, selectedObjects)
    const visibleParts = this.scenePartCandidates.filter((p) => !p.hidden)
    const visibleObjects = this.sceneObjectCandidates.filter((o) => !o.hidden)
    return itemsCenter(visibleParts, visibleObjects)
  }
  private reportCameraView(view: CameraView) {
    this.cameraView = view
    this.state.onCameraView(view)
  }
  orient(view: CameraView) {
    this.rig.setProjection(view === '3D' ? (this.state.projection3d ?? 'orthographic') : 'orthographic')
    this.rig.orient(view)
    this.frame(false)
    this.reportCameraView(view)
  }
  frame(focusSelected = false) {
    this.marker.hidden = true
    release(this.snapGuide)
    release(this.rotationGuide)
    const selectedParts = this.state.parts.filter((p) => this.state.selected.has(p.id) && !p.hidden)
    const selectedObjects = this.sceneObjectCandidates.filter((o) => this.state.selected.has(o.id) && !o.hidden)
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
        this.rig.frame(box, 0.65)
        this.focusedSelected = true
      }
    } else {
      this.focusedSelected = false
      this.rig.frame(this.objects, 0.75)
    }
    this.grid()
    this.notifyZoomSteps()
    this.updateGizmo3d()
    this.axesWidget()
    this.render()
  }
  private rebuild(parts: Part[], objects: SceneObject[] = this.state.objects) {
    const state = this.state
    const renderedParts = state.hideSceneObjects ? parts.filter((part) => !part.route) : parts
    const physicalMirrors = !state.physicalMirrors || state.assembly?.active
      ? undefined
      : parts === state.parts
        ? state.physicalMirrors
        : projectContinuousMirrors({ parts, joints: state.mirrorRules, objects })
    this.modelLayer.rebuild(renderedParts, state.hideSceneObjects ? NO_SCENE_OBJECTS : objects, state, Boolean(this.motion), {
      reset: () => this.selectionLayer.reset(state.constructionPoints),
      part: (part) =>
        this.selectionLayer.showPart(part, state, (path, group, active, selectedNodes) =>
          this.penMarkers(path, group, active, selectedNodes),
        ),
      object: (object, modelParts) => this.selectionLayer.showObject(object, modelParts, state),
    }, physicalMirrors?.bySourceId, parts === state.parts ? state.physicalCuts : undefined)
    this.updateGizmo3d()
    this.applySection()
  }
  private applySection() {
    this.sectionHandleHit = undefined
    this.sectionHandleHit = this.sectionLayer.update(
      this.objects,
      this.scenePartCandidates,
      this.sceneObjectCandidates,
      this.state.section,
    )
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
    const zoom = Math.max(this.rig.pixelsPerUnit(origin), 0.005)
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
    const zoom = Math.max(this.rig.pixelsPerUnit(origin), 0.005)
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
    ring(v, group, color)
  }
  private dot(v: T.Vector3, group: T.Group, color: string, index: number) {
    dot(v, group, color, index)
  }
  private screen(p: T.Vector3) {
    return this.rig.screen(p)
  }
  private project = (p: T.Vector3) => this.rig.project(p)
  private planeHit(pos: T.Vector2, height = this.state.height, ref?: T.Vector3) {
    return this.rig.planeHit(this.ray, pos, this.state.plane, height, ref)
  }
  private planeAt(pos: T.Vector2, height = this.state.height, ref?: T.Vector3) {
    return this.planeHit(pos, height, ref)?.point ?? null
  }
  private projectOnRay(origin: T.Vector3, dir: T.Vector3) {
    return this.rig.projectOnRay(this.ray, this.pos, origin, dir)
  }
  private updateAlignmentGuide() {
    release(this.alignmentGuide)
    if (this.state.pickMode === 'alignNode') {
      const points = this.state.parts.flatMap((part) =>
        nodeAlignmentAnchors(part)
          .filter((index) => !this.state.selected.has(part.id) || index !== this.state.active)
          .map((index) => vec(part.pts[index])),
      )
      if (points.length) {
        const markers = new T.Points(
          new T.BufferGeometry().setFromPoints(points),
          new T.PointsMaterial({ size: 7, sizeAttenuation: false, depthTest: false, depthWrite: false, color: '#63ecff' }),
        )
        markers.renderOrder = 20
        this.alignmentGuide.add(markers)
      }
    }
    this.render()
  }
  private alignmentAnchor() {
    return alignmentAnchorAt(this.state.parts, this.pos, (point) => this.screen(point), (point) =>
      point.clone().project(this.camera).z,
    )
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
    const plan = planDrawingSnap({
      plane: this.state.plane,
      height: height ?? this.state.height,
      heightOverride: this.drawHeightOverride,
      draftEnd: height === undefined && this.state.tool !== 'select' ? this.draft.at(-1) : undefined,
      axis: this.drawAxis,
      enabled: this.state.snap && !free,
      step: this.moveStep(),
      cursor: this.pos,
      findTarget: () => {
        if (this.state.tool === 'measure' && this.width > 0 && this.height > 0) {
          this.ray.setFromCamera(
            new T.Vector2((2 * this.pos.x) / this.width - 1, 1 - (2 * this.pos.y) / this.height),
            this.camera,
          )
          return findMeasurementSnap(this.ray, this.objects, this.scenePartCandidates, this.project,
            this.pos, this.sceneObjectCandidates, this.state.constructionPoints)
        }
        return findGuide(this.scenePartCandidates, this.project, this.pos, ignore ?? this.state.continuing?.id,
          this.sceneObjectCandidates, this.state.constructionPoints)
      },
      screen: (point) => this.screen(point),
      cameraDirection: () => this.camera.getWorldDirection(new T.Vector3()),
      projectOnRay: (origin, dir) => this.projectOnRay(origin, dir),
      planeHit: (cursor, h, ref) => this.planeHit(cursor, h, ref),
    })
    if (plan.elevation) {
      const { from, to } = plan.elevation
      this.drawGuide.add(line([from, to], '#63ecff', true))
      this.dot(to, this.drawGuide, '#63ecff', -1)
    }
    if (plan.ring) this.ring(plan.ring.point, this.snapGuide, plan.ring.kind === 'corner' ? '#ffca28' : '#72deef')
    if (plan.axisGuide) this.drawAxisLine(plan.axisGuide.origin, plan.axisGuide.axis)
    if (plan.marker) this.showMarker(plan.marker.point, plan.marker.label)
    if (plan.highlight) this.highlightPart(plan.highlight.id, plan.highlight.label)
    return plan.point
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
            this.sceneObjectCandidates,
            this.scenePartCandidates,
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
          this.sceneObjectCandidates,
          this.scenePartCandidates,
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
            this.sceneObjectCandidates,
            this.scenePartCandidates,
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
    if (this.state.pickMode === 'alignNode') {
      this.down = {
        from: this.pos.clone(),
        last: this.pos.clone(),
        mode: e.button === 2 && e.shiftKey ? 1 : e.button,
        point: -1,
        gizmoAxis: -1,
        shift: false,
      }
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
      const wheelHit = meshItemAtRay(this.ray, this.objects)
      const hitWheel = this.state.objects.find((o) => o.id === wheelHit && o.type === 'wheel')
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
    const lineGuide = () => findGuide(this.scenePartCandidates, this.project, this.pos)
    const pickItem = (guide: boolean, priority: 'guide' | 'mesh' = 'guide') => {
      // The plane query prepares the ray even if the ray never crosses the workplane.
      this.planeAt(this.pos)
      return sceneItemAtRay(this.ray, this.objects, guide ? lineGuide : undefined, priority)
    }
    if (this.state.measureNavigate && e.button === 0) {
      this.down = { from: this.pos.clone(), last: this.pos.clone(), mode: e.shiftKey ? 1 : 2, point: -1, gizmoAxis: -1, shift: false }
      return
    }
    if (this.state.onMeasureItem && e.button === 0 && !e.altKey) {
      const id = pickItem(this.state.lines, 'mesh')
      this.down = { from: this.pos.clone(), last: this.pos.clone(), id, mode: 0, point: -1, gizmoAxis: -1, shift: false }
      return
    }
    if (this.state.pickMode === 'refEdge') {
      if (e.button === 0) {
        const id = pickItem(this.state.snap)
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
        const id = pickItem(this.state.snap)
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
        const id = pickItem(this.state.snap)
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
      const hit = partControlAt(selected, this.pos, (point) => this.screen(point))
      if (hit?.kind === 'corner') {
        cornerId = hit.id
        cornerPartId = selected.id
      } else if (hit?.kind === 'control') {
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
        const ends = endPoints(selectedObj)
        const screen = (value: T.Vector3) => this.screen(value)
        const eye = nearestHandleAt(ends, this.pos, screen)
        if (eye >= 0) {
          point = eye
          this.state.node(eye, true)
        } else if (selectedObj.type === 'chain' && this.hitGizmo(this.pos) < 0 &&
          this.screen(vec(selectedObj.pos)).distanceTo(this.pos) >= 12) {
          point = chainLoopAt(selectedObj, ends, this.pos, screen)
          if (point >= 0) this.state.node(point, true)
        } else if (this.screen(vec(selectedObj.pos)).distanceTo(this.pos) < 12) {
          this.state.node(-1, false)
        }
      } else if (selectedObj && objectHasNodeHandles(selectedObj)) {
        const handles = objectNodeHandles(selectedObj, this.state.parts)
        const index = nearestHandleAt(handles.map((handle) => handle.point), this.pos, (point) => this.screen(point))
        if (index >= 0) {
          point = index
          this.state.node(index, true)
        }
      }
    }
    const gizmoAxis = point < 0 && !cornerId && e.button === 0 ? this.hitGizmo(this.pos) : -1
    const id = pickItem(this.state.lines && this.state.tool === 'select')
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
      id,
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
    if (!delta.lengthSq()) return
    this.marker.hidden = true
    release(this.snapGuide)
    const fromPlane = this.cameraView !== '3D'
    if (fromPlane) this.rig.setProjection(this.state.projection3d ?? 'orthographic')
    this.rig.orbit(this.orbitPivot(), delta)
    if (fromPlane) {
      this.reportCameraView('3D')
      this.grid()
      this.notifyZoomSteps()
    }
    this.updateGizmo3d()
    this.render()
  }
  private pan(delta: T.Vector2) {
    this.marker.hidden = true
    release(this.snapGuide)
    this.rig.pan(delta)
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
      const units = sDir.lengthSq() > 1e-6 ? pxDelta.dot(sDir) / sDir.lengthSq() : -pxDelta.y / Math.max(this.rig.pixelsPerUnit(), 0.005)
      this.state.onSectionOffset?.(Math.round(sd.startOffset + units))
      return
    }
    if (this.wheelDrag) {
      const wd = this.wheelDrag
      const sZ = this.screen(wd.origin.clone().add(vectors[2])).sub(this.screen(wd.origin))
      const pxDelta = this.pos.clone().sub(wd.startPos)
      const deltaZ = sZ.lengthSq() > 1e-6 ? pxDelta.dot(sZ) / sZ.lengthSq() : -pxDelta.y / Math.max(this.rig.pixelsPerUnit(), 0.005)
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
      if (!this.motion && s.tool === 'select' && s.pickMode !== 'alignNode' && this.pos.distanceTo(d.from) > 4) {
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
      if (e.altKey && !this.nodeAngleAnchor(this.motion)) this.motion.split = true
      this.apply(e.shiftKey, true, e.altKey)
      return
    }
    if (s.pickMode === 'alignNode') {
      const hit = this.alignmentAnchor()
      if (hit) this.showMarker(hit.point, 'Узел ' + (hit.ref.index + 1))
      else this.marker.hidden = true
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
    if (s.pickMode === 'alignNode') {
      if (this.pos.distanceTo(d.from) <= 4) {
        const hit = this.alignmentAnchor()
        if (hit) s.onAlignmentPick?.(hit.ref)
        else s.message('Щёлкните по узлу трубы или контура')
      }
      return
    }
    if (s.measureNavigate) return
    if (s.onMeasureItem) {
      if (d.id && this.pos.distanceTo(d.from) <= 4) s.onMeasureItem(d.id)
      return
    }
    if (this.motion) {
      if (this.nodeAngleAnchor(this.motion)) this.apply(e.shiftKey, true, e.altKey)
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
              this.sceneObjectCandidates,
              this.scenePartCandidates,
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
            this.sceneObjectCandidates,
            this.scenePartCandidates,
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
    this.rig.zoomAt(this.pos, factor)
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
    if (!this.state.selected.size || this.state.pickMode === 'alignNode') return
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
    const plane = new T.Plane().setFromNormalAndCoplanarPoint(axis, pivot)
    const radial = (point: T.Vector2) => {
      if (this.camera instanceof T.PerspectiveCamera) {
        const hit = this.rig.intersectPlane(this.ray, point, plane)
        if (hit && hit.distanceToSquared(pivot) > 1e-10) return hit.sub(pivot).normalize()
      }
      const d = new T.Vector3(point.x - mid.x, mid.y - point.y, 0).applyQuaternion(this.camera.quaternion)
      return d.addScaledVector(normal, -d.dot(axis) / dot)
    }
    const a = radial(m.start),
      b = radial(this.pos)
    return (Math.atan2(a.clone().cross(b).dot(axis), a.dot(b)) * 180) / Math.PI
  }
  private drawRotationGuide(m: Motion) {
    const { pivot, axis, reference } = this.rotationFrame(m)
    const radius = 78 / this.rig.pixelsPerUnit(pivot)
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
  private nodeAngleAnchor(m: Motion) {
    const s = this.state
    if (!m.drag || m.rotate || m.axis >= 0 || m.customAxis || m.value || m.points?.size ||
        s.moveTarget !== 'node' || s.selected.size !== 1 || m.point < 0) return

    const part = s.parts.find((p) => s.selected.has(p.id))
    if (!part || part.pts.length < 2 || m.point >= part.pts.length) return

    // The incoming span is the reference at interior nodes. At the start of
    // an open contour only the outgoing span exists; closed contours wrap.
    const neighbor = m.point > 0 ? m.point - 1 : part.closed ? part.pts.length - 1 : 1
    const n = normal(s.plane)
    // Snap the projected chord without pushing a non-planar node out of its depth.
    return vec(part.pts[neighbor]).setComponent(n, part.pts[m.point][n])
  }
  private endpointAlt = (e: KeyboardEvent) => {
    if (e.key !== 'Alt' || !this.down || !this.motion || !this.nodeAngleAnchor(this.motion)) return
    e.preventDefault()
    if (!e.repeat) this.apply(e.shiftKey, true, e.altKey)
  }
  private apply(free = false, pointer = false, alt = false) {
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
    const angleAnchor = alt ? this.nodeAngleAnchor(m) : undefined
    const snap = s.snap && !free && !angleAnchor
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
        const units = dir.lengthSq() > 1e-8 ? diff.dot(dir) / dir.lengthSq() : -diff.y / Math.max(this.rig.pixelsPerUnit(pivot), 0.005)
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
        let projected = false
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
          if (a && b) {
            m.delta.copy(b).sub(a)
            projected = true
          } else if (angleAnchor) m.delta.set(0, 0, 0)
          if (snap) for (let i = 0; i < 3; i++) m.delta.setComponent(i, round(m.delta.getComponent(i), step))
          if (paramHandle) m.delta.copy(projectDeltaOntoHandle(paramHandle, m.delta))
        }
        if (angleAnchor && nodesOrigin && projected) {
          const u = (n + 1) % 3
          const v = (n + 2) % 3
          const target = nodesOrigin.clone().add(m.delta)
          const du = target.getComponent(u) - angleAnchor.getComponent(u)
          const dv = target.getComponent(v) - angleAnchor.getComponent(v)
          const length = Math.hypot(du, dv)
          const angle = round(Math.atan2(dv, du), Math.PI / 4)
          target.setComponent(u, angleAnchor.getComponent(u) + length * Math.cos(angle))
          target.setComponent(v, angleAnchor.getComponent(v) + length * Math.sin(angle))
          target.setComponent(n, nodesOrigin.getComponent(n))
          m.delta.copy(target).sub(nodesOrigin)
          s.coords(xyz(target))
          if (length > 1e-6) this.moveGuide.add(line([angleAnchor, target], '#65ffba', true))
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
            this.sceneObjectCandidates,
            this.scenePartCandidates,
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
          this.sceneObjectCandidates,
          this.scenePartCandidates,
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
    if (!m.rotate) s.status(text + (angleAnchor ? '   ·   Alt: 45°' : '') + '   ·   X Y Z E   ·   Enter / Esc')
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
      else if (!(e.ctrlKey || e.metaKey) || !['KeyC', 'KeyX', 'KeyV'].includes(e.code)) {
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
