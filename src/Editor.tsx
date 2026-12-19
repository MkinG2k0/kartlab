import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import {
  ArrowLeft,
  Blocks,
  Box,
  Check,
  ChevronDown,
  ChevronRight,
  Circle,
  CircleHelp,
  Copy,
  Crosshair,
  Download,
  Eye,
  EyeOff,
  FileText,
  Focus,
  Folder,
  FlipHorizontal2,
  Grid2X2,
  Group,
  Keyboard,
  Layers,
  ListChecks,
  Magnet,
  Waypoints,
  MousePointer2,
  Move,
  PanelLeft,
  PanelRight,
  Pause,
  Pencil,
  Play,
  Redo2,
  Rotate3d,
  RotateCcw,
  RotateCw,
  Ruler,
  ScanEye,
  PenTool,
  Radius,
  Link2,
  ChevronLeft,
  Plus,
  Shapes,
  Slash,
  Spline,
  Scissors,
  LoaderCircle,
  TriangleAlert,
  Square,
  Trash2,
  Undo2,
  Ungroup,
  Unlink,
  X,
} from 'lucide-react'
import { Vector3 } from 'three'
import {
  anchorIndices,
  backup,
  base,
  bindNodesAt,
  coincidentNodes,
  fmt,
  partLength,
  mapKnots,
  mirrorGeometry,
  mirrorPart,
  pinAt,
  sanitizePins,
  syncAll,
  unbindPins,
  type Knot,
  type MeasurementPin,
  type MeasurementPlane,
  type ObjectLink,
  type ObjectLinkNode,
  type PinGroup,
  type RouteKind,
  type SceneObject,
  type Symmetry,
  palette,
  spec,
  profileAngle,
  rolledUp,
  transform,
  uid,
  validPart,
  validProfile,
  validSceneObject,
  vec,
  xyz,
  type Coord,
  type CustomObjectDef,
  type Part,
  type Profile,
  type Project,
} from './model'
import { createCustomObjectFromSelection } from './customObjects'
import {
  fitShockToEndpoints,
  getCatalogEntry,
  mirrorSceneObject,
  normalizeObjectParams,
  objectBasis,
  objectSize,
  shockEndpoints,
  sliderBounds,
  syncObjectMirrors,
  transformSceneObjects,
  validateObjectParams,
} from './sceneObjects'
import { centers, chainPath, outerFactor, pitchDiameter } from './drive'
import { chainEnds, driveTarget, fitChain, sprocketNode, syncDrive, twoPoint, wheelPitch } from './driveLinks'
import { resolveSkidPlateFrame, sanitizeObjectSourceParts } from './skidPlate'
import {
  addObjectLink,
  autoBindObjectLinks,
  objectLinksFor,
  removeObjectLink,
  removeObjectNodeLinks,
  sanitizeObjectLinks,
  snapAndLinkObjects,
  syncObjectLinks,
  syncLinkedEndpoints,
  unbindObjectLinks,
} from './objectLinks'
import { objectHasNodeHandles, objectNodeHandles } from './objectHandles'
import {
  analyzeSuspension,
  computeModelBounds,
  computeSectionPlane,
  defaultKinematicsConfig,
  defaultSectionConfig,
  evaluateKinematicsTrack,
  KINEMATICS_DURATION_S,
  sampleKinematicsMarkers,
  SECTION_DURATION_S,
  sectionOffsetFromT,
  sectionTFromOffset,
  solveSuspensionKinematics,
  type KinematicsConfig,
  type KinematicsTrack,
  type SectionAxis,
  type SectionConfig,
} from './inspection'
import { InspectTimeline, type TimelineSpeed } from './InspectTimeline'
import { AssemblyPanel } from './AssemblyPanel'
import { MeasurementsPanel, MeasurementValues } from './MeasurementsPanel'
import { readMeasurement, type MeasurementBounds, type MeasurementMode } from './measurements'
import {
  buildAssemblyPlan,
  findNextPendingStepId,
  loadAssemblyProgress,
  OBJECT_GROUP_KEY,
  PRIMITIVE_GROUP_KEY,
  resolveCurrentStepId,
  ROUTE_GROUP_KEY,
  saveAssemblyProgress,
  UNGROUPED_KEY,
  type AssemblyProgress,
} from './assembly'
import { buildProjectReport, type PartReport } from './report'
import { AddObjectModal, PrimitiveIcon, RouteIcon, type AddModalTab, type RouteDraft } from './AddObjectModal'
import {
  ROUTE_CATALOG,
  getRoutePreset,
  makeSampleRoutePart,
  routeBendLimit,
  routeMinBendRadius,
  routeProfile,
} from './routes'
import {
  View,
  axes,
  planes,
  normal,
  profileAxis,
  type GizmoSpace,
  type MoveTarget,
  type Plane,
  type Rotation,
  type Tool,
  type Settings,
} from './view'
import { export3d } from './export'
import {
  chamferCorner,
  closePath,
  cornerChamferInfo,
  cornerFilletInfo,
  cornerTipCutInfo,
  cutCornerTip,
  filletCorner,
  findEndpointCornerPeer,
  insertKnot,
  joinParts,
  mirrorOrSplitParts,
  near,
  openPathAt,
  prepareCornerJoin,
  restoreCornerOnPart,
  reversePath,
  shiftCornersOnInsert,
  shiftCornersOnRemove,
  simplifyCollinearPath,
  smoothKnot,
  splitPathAt,
  type CornerChamferInfo,
  type CornerFilletInfo,
  type CornerMode,
  type CornerTipCutInfo,
} from './pen'
import { Help, Modal, NameForm } from './ui'
import type { PartHoverParam } from './paramGuide'
import { JointDialog } from './JointDialog'
import type { McpEditorApi, McpStatusInfo } from './mcpBridge'
import { flushSync } from 'react-dom'
import { useJoints } from './useJoints'
import { MAX_HISTORY, loadHistory, saveHistory, type History } from './storage'
import './editor.css'

function Num({
  value,
  set,
  label,
  unit = '',
  readonly = false,
  mixed = false,
}: {
  value: number
  set: (n: number) => void
  label: string
  unit?: string
  readonly?: boolean
  mixed?: boolean
}) {
  const [raw, change] = useState<string>()
  const skip = useRef(false)
  return (
    <label className="number">
      <span>{label}</span>
      <input
        aria-label={label}
        inputMode="decimal"
        readOnly={readonly}
        placeholder={mixed ? '—' : undefined}
        value={raw ?? (mixed ? '' : fmt(value))}
        onChange={(e) => change(e.target.value)}
        onFocus={(e) => {
          skip.current = false
          e.target.select()
        }}
        onBlur={() => {
          if (!skip.current && raw !== undefined && raw.trim() && isFinite(Number(raw.replace(',', '.'))))
            set(Number(raw.replace(',', '.')))
          change(undefined)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            skip.current = true
            e.currentTarget.blur()
          } else if (e.key === 'Enter') e.currentTarget.blur()
        }}
      />
      {unit && <em>{unit}</em>}
    </label>
  )
}
function Points({ a, set }: { a: Coord; set: (v: Coord) => void }) {
  return (
    <div className="triple">
      {axes.map((name, i) => (
        <Num
          key={i}
          label={name}
          value={a[i]}
          set={(n) => {
            const b: Coord = [...a]
            b[i] = n
            set(b)
          }}
        />
      ))}
    </div>
  )
}
function MultiNodePoints({
  pts,
  indices,
  onChange,
}: {
  pts: Coord[]
  indices: number[]
  onChange: (nextPts: Coord[]) => void
}) {
  const indexSet = new Set(indices)
  return (
    <div className="triple">
      {axes.map((name, ax) => {
        const firstVal = pts[indices[0]]?.[ax] ?? 0
        const mixed = indices.some((idx) => Math.abs((pts[idx]?.[ax] ?? 0) - firstVal) > 1e-4)
        return (
          <Num
            key={ax}
            label={name}
            value={firstVal}
            mixed={mixed}
            set={(n) =>
              onChange(
                pts.map((pt, idx) =>
                  indexSet.has(idx)
                    ? ([ax === 0 ? n : pt[0], ax === 1 ? n : pt[1], ax === 2 ? n : pt[2]] as Coord)
                    : pt,
                ),
              )
            }
          />
        )
      })}
    </div>
  )
}
function Tools({ children }: { children: ReactNode }) {
  return <div className="tools flex items-center">{children}</div>
}
type Props = {
  project: Project
  save: (p: Project) => void
  failed: boolean
  back: () => void
  openReport?: () => void
  customObjects: CustomObjectDef[]
  onOpenCustomBuilder: (customId?: string, newDef?: CustomObjectDef) => void
  mcpStatus?: McpStatusInfo
  mcpLogCount?: number
  onOpenMcp?: () => void
  registerMcpEditor?: (api: McpEditorApi | null) => void
  template?: {
    points?: CustomObjectDef['snapPoints']
    leftFooter?: ReactNode
    inspector: ReactNode
    showInspector: boolean
    toggleInspector: () => void
    onSelection: (ids: Set<string>) => void
  }
}
type FilletTarget = {
  partId: string
  peerId?: string
  peerName?: string
  atPoint?: Coord
  nodeIndex: number
  info: CornerFilletInfo
  chamferInfo: CornerChamferInfo | null
  cutInfo: CornerTipCutInfo | null
}
type FilletDraft = {
  base: Project
  cleanBase: Project
  partId: string
  peerId?: string
  peerName?: string
  atPoint?: Coord
  nodeIndex: number
  cornerId: string
  isEditingExisting?: boolean
  mode: CornerMode
  radius: number
  setback: number
  cutDepth: number
  cutCap: boolean
  cornerDeg: number
  filletInfo: CornerFilletInfo
  chamferInfo: CornerChamferInfo | null
  cutInfo: CornerTipCutInfo | null
  prevSel: Set<string>
  prevNode: number
}
const toolNames = ['Выбор', 'Линия', 'Перо', 'Безье', 'Замер']
const toolKeys: Tool[] = ['select', 'line', 'pen', 'curve', 'measure']
const emptySets = () => new Set<string>()
const EMPTY_OBJECTS: SceneObject[] = []
const EMPTY_PINS: PinGroup[] = []
const EMPTY_MEASUREMENTS: MeasurementPin[] = []
const EMPTY_LINKS: ObjectLink[] = []
const LEFT_PANEL_MIN = 180
const LEFT_PANEL_MAX = 520
const LEFT_PANEL_DEFAULT = 245
const RIGHT_PANEL_MIN = 220
const RIGHT_PANEL_MAX = 560
const RIGHT_PANEL_DEFAULT = 286
const STAGE_MIN_WIDTH = 300

function loadPanelWidth(key: string, fallback: number, min: number, max: number) {
  try {
    const raw = Number(localStorage.getItem(key))
    if (Number.isFinite(raw) && raw > 0) return Math.max(min, Math.min(max, Math.round(raw)))
  } catch {
    /* Storage may be unavailable. */
  }
  return fallback
}

function defaultLeftWidth() {
  return window.innerWidth <= 1250 ? 214 : LEFT_PANEL_DEFAULT
}

function defaultRightWidth() {
  return window.innerWidth <= 1250 ? 261 : RIGHT_PANEL_DEFAULT
}

function initialSettings(): Settings {
  let lines = false
  try {
    lines = localStorage.getItem('kartlab.showLines') === '1'
  } catch {
    /* Keep the default for this session. */
  }
  return { plane: 'XY', height: 0, step: 10, grid: true, snap: true, lines }
}
export default function Editor({
  project: p,
  save,
  failed,
  back,
  openReport,
  customObjects,
  onOpenCustomBuilder,
  mcpStatus,
  mcpLogCount = 0,
  onOpenMcp,
  registerMcpEditor,
  template,
}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const viewport = useRef<View | null>(null)
  const [rotation, setRotation] = useState<Rotation>()
  const [tool, setTool] = useState<Tool>('select'),
    [sel, select] = useState(emptySets)
  const onTemplateSelection = template?.onSelection
  useEffect(() => onTemplateSelection?.(sel), [onTemplateSelection, sel])
  const [fold, collapse] = useState(emptySets)
  const [left, toggleLeft] = useState(window.innerWidth > 1000),
    [right, toggleRight] = useState(window.innerWidth > 760)
  const showTemplateInspector = template?.showInspector
  useEffect(() => {
    if (!showTemplateInspector) return
    toggleRight(true)
    if (window.innerWidth <= 760) toggleLeft(false)
  }, [showTemplateInspector])
  const [leftWidth, setLeftWidth] = useState(() =>
    loadPanelWidth('kartlab.panel.leftWidth', defaultLeftWidth(), LEFT_PANEL_MIN, LEFT_PANEL_MAX),
  )
  const [rightWidth, setRightWidth] = useState(() =>
    loadPanelWidth('kartlab.panel.rightWidth', defaultRightWidth(), RIGHT_PANEL_MIN, RIGHT_PANEL_MAX),
  )
  const [resizingPanel, setResizingPanel] = useState<'left' | 'right' | null>(null)
  const workRef = useRef<HTMLElement>(null)
  useEffect(() => {
    try {
      localStorage.setItem('kartlab.panel.leftWidth', String(leftWidth))
    } catch {
      /* Ignore storage errors. */
    }
  }, [leftWidth])
  useEffect(() => {
    try {
      localStorage.setItem('kartlab.panel.rightWidth', String(rightWidth))
    } catch {
      /* Ignore storage errors. */
    }
  }, [rightWidth])
  const clampPanelWidth = (side: 'left' | 'right', next: number) => {
    const min = side === 'left' ? LEFT_PANEL_MIN : RIGHT_PANEL_MIN
    const hardMax = side === 'left' ? LEFT_PANEL_MAX : RIGHT_PANEL_MAX
    const totalW = workRef.current?.clientWidth || window.innerWidth
    const otherW = side === 'left' ? (right ? rightWidth : 0) : left ? leftWidth : 0
    const availMax = Math.max(min, totalW - otherW - STAGE_MIN_WIDTH)
    return Math.round(Math.max(min, Math.min(hardMax, availMax, next)))
  }
  const startPanelResize = (side: 'left' | 'right', e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.preventDefault()
    const startX = e.clientX
    const startW = side === 'left' ? leftWidth : rightWidth
    setResizingPanel(side)
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX
      const raw = side === 'left' ? startW + dx : startW - dx
      const clamped = clampPanelWidth(side, raw)
      if (side === 'left') setLeftWidth(clamped)
      else setRightWidth(clamped)
    }
    const onUp = () => {
      setResizingPanel(null)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }
  const handleResizerKey = (side: 'left' | 'right', e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 40 : 16
    if (e.key === 'Home') {
      e.preventDefault()
      if (side === 'left') setLeftWidth(defaultLeftWidth())
      else setRightWidth(defaultRightWidth())
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      const dir = e.key === 'ArrowRight' ? 1 : -1
      const delta = side === 'left' ? dir * step : -dir * step
      if (side === 'left') setLeftWidth((w) => clampPanelWidth('left', w + delta))
      else setRightWidth((w) => clampPanelWidth('right', w + delta))
    }
  }
  const [settings, configure] = useState(initialSettings)
  useEffect(() => {
    try {
      localStorage.setItem('kartlab.showLines', settings.lines ? '1' : '0')
    } catch {
      /* The view works without storage. */
    }
  }, [settings.lines])
  const [profile, setProfile] = useState<Profile>(base)
  const presets = useRef([{ ...base }, { ...base, round: true }])
  const [custom, setCustom] = useState<Coord>([0, 0, 0])
  const [modal, open] = useState(''),
    [status, setStatus] = useState(''),
    [note, warn] = useState(''),
    [busy, setBusy] = useState('')
  const [coords, setCoords] = useState<Coord>([0, 0, 0])
  const timeout = useRef<number>(0)
  const sliderUndoRef = useRef<Project | null>(null)
  const [hist, setHist] = useState<History>(() => template ? { undo: [], redo: [] } : loadHistory(p.id))
  const persistHistory = (next: History) => {
    if (!template) saveHistory(p.id, next)
  }
  const loadedId = useRef(p.id)
  useEffect(() => {
    if (loadedId.current !== p.id) {
      loadedId.current = p.id
      sliderUndoRef.current = null
      setFilletDraft(null)
      setHist(template ? { undo: [], redo: [] } : loadHistory(p.id))
    }
  }, [p.id])
  const [noGL, setNoGL] = useState(false)
  const cad = useJoints(p)
  const [stepProgress, setStepProgress] = useState(0)
  const [zoomSteps, setZoomSteps] = useState<{ move: number; angle: number }>(() => ({
    move: settings.step,
    angle: 5,
  }))
  const [hoveredParam, setHoveredParam] = useState<{ objectId: string; key: string } | null>(null)
  const [hoveredPartParam, setHoveredPartParam] = useState<PartHoverParam | null>(null)
  const [penCount, count] = useState(0),
    [node, setNodeIndex] = useState(0),
    [selectedNodes, setSelectedNodes] = useState<number[]>([])
  function setNode(i: number) {
    setNodeIndex(i)
    setSelectedNodes([i])
  }
  const [continuing, extend] = useState<Part>()
  const [continueFromStart, setContinueFromStart] = useState(false)
  const [symmetry, setSymmetry] = useState<Symmetry>({ enabled: false, axis: 1, origin: [0, 0, 0] })
  const [pickMode, setPickMode] = useState<'' | 'symmetry' | 'refEdge' | 'plateLines' | 'linkObject' | 'linkObjectKeepPos'>('')
  const [gizmoSpace, setGizmoSpace] = useState<GizmoSpace>('world')
  const [moveTarget, setMoveTarget] = useState<MoveTarget>('part')
  const [refEdgeName, setRefEdgeName] = useState('')
  const [addTab, setAddTab] = useState<AddModalTab>(() => {
    try {
      const saved = localStorage.getItem('kartlab:add-tab')
      return saved === 'object' || saved === 'route' ? saved : 'primitive'
    } catch {
      return 'primitive'
    }
  })
  function changeAddTab(next: AddModalTab) {
    setAddTab(next)
    try {
      localStorage.setItem('kartlab:add-tab', next)
    } catch {
      // ignore storage errors
    }
  }
  const [placing, setPlacing] = useState<Omit<SceneObject, 'id' | 'pos'>>()
  const [placingTwoPoint, setPlacingTwoPoint] = useState(false)
  const [repositionId, setRepositionId] = useState<string | null>(null)
  const [pendingRoute, setPendingRoute] = useState<RouteDraft | null>(null)
  const [filletDraft, setFilletDraft] = useState<FilletDraft | null>(null)
  const [foldSections, setFoldSections] = useState<Set<string>>(() => new Set())
  const [assemblyOpen, setAssemblyOpen] = useState(false)
  const [leftTab, setLeftTab] = useState<'parts' | 'measurements'>('parts')
  const [measureMode, setMeasureMode] = useState<MeasurementMode | null>(null)
  const [measurePlane, setMeasurePlane] = useState<MeasurementPlane>('auto')
  const [measureOffset, setMeasureOffset] = useState<number | undefined>(undefined)
  const [measureItem, setMeasureItem] = useState<string>()
  const [measurePoints, setMeasurePoints] = useState<[Coord, Coord]>()
  const [selectedMeasurementId, setSelectedMeasurementId] = useState<string>()
  const [measurementBounds, setMeasurementBounds] = useState(new Map<string, MeasurementBounds>())
  const [sceneBoxes, setSceneBoxes] = useState<MeasurementBounds[]>([])
  const [measureViewDir, setMeasureViewDir] = useState<Coord | undefined>(undefined)
  const [assemblyProgress, setAssemblyProgress] = useState<AssemblyProgress>(() =>
    loadAssemblyProgress(p.id),
  )
  const treeListRef = useRef<HTMLDivElement>(null)
  const [inspectOpen, setInspectOpen] = useState(false)
  const [inspectTab, setInspectTab] = useState<'section' | 'kinematics'>('section')
  const [section, setSection] = useState<SectionConfig>(() => defaultSectionConfig())
  const [kinematics, setKinematics] = useState<KinematicsConfig>(() => defaultKinematicsConfig())
  const kinematicsRef = useRef(kinematics)
  kinematicsRef.current = kinematics
  const [timelinePlaying, setTimelinePlaying] = useState(false)
  const [timelineSpeed, setTimelineSpeed] = useState<TimelineSpeed>(1)
  const [kinTrack, setKinTrack] = useState<KinematicsTrack>('wave')
  const [kinT, setKinT] = useState(0)
  const kinTRef = useRef(0)
  const [secT, setSecT] = useState(0.5)
  const secTRef = useRef(0.5)
  const [kinBookmarks, setKinBookmarks] = useState<number[]>([])
  const [secBookmarks, setSecBookmarks] = useState<number[]>([])
  const wheelDragBaseRef = useRef(0)
  const objects = useMemo(() => {
    const list = p.objects ?? EMPTY_OBJECTS
    return list.some((o) => o.type === 'custom') ? [...list] : list
  }, [p.objects, customObjects])
  const modelBounds = useMemo(() => computeModelBounds(p.parts, objects), [p.parts, objects])
  const secAxIdx = section.axis === 'Y' ? 1 : section.axis === 'Z' ? 2 : 0
  const secMin = modelBounds.min[secAxIdx]
  const secMax = modelBounds.max[secAxIdx]
  const activeSecT =
    timelinePlaying && inspectTab === 'section' ? secT : sectionTFromOffset(section.offset, secMin, secMax)
  const suspSummary = useMemo(
    () => analyzeSuspension(objects, p.parts, p.links),
    [objects, p.parts, p.links],
  )
  const kinResult = useMemo(
    () => solveSuspensionKinematics(objects, p.parts, p.links, kinematics),
    [objects, p.parts, p.links, kinematics],
  )
  const kinMarkers = useMemo(
    () =>
      inspectOpen && inspectTab === 'kinematics'
        ? sampleKinematicsMarkers(
            objects,
            p.parts,
            p.links,
            kinTrack,
            { linkFront: kinematics.linkFront, linkRear: kinematics.linkRear },
            suspSummary.hasRearIndep,
          )
        : [],
    [
      inspectOpen,
      inspectTab,
      objects,
      p.parts,
      p.links,
      kinTrack,
      kinematics.linkFront,
      kinematics.linkRear,
      suspSummary.hasRearIndep,
    ],
  )
  const inspectObjects = useMemo(
    () => (kinematics.enabled ? kinResult.objects : objects),
    [kinematics.enabled, kinResult.objects, objects],
  )
  const inspectParts = useMemo(
    () => (kinematics.enabled ? kinResult.parts : p.parts),
    [kinematics.enabled, kinResult.parts, p.parts],
  )
  const applySectionT = (nextT: number, enable = true) => {
    const clamped = Math.max(0, Math.min(1, nextT))
    secTRef.current = clamped
    setSecT(clamped)
    const offset = sectionOffsetFromT(clamped, secMin, secMax)
    setSection((prev) => ({
      ...prev,
      ...(enable ? { enabled: true } : {}),
      offset,
    }))
  }
  const applyKinematicsT = (nextT: number, trackOverride?: KinematicsTrack) => {
    const clamped = ((nextT % 1) + 1) % 1
    kinTRef.current = clamped
    setKinT(clamped)
    const track = trackOverride ?? kinTrack
    setKinematics((prev) => evaluateKinematicsTrack(clamped, track, prev, suspSummary.hasRearIndep))
  }
  const toggleTimelinePlay = () => {
    if (timelinePlaying) {
      setTimelinePlaying(false)
      return
    }
    if (inspectTab === 'section') {
      secTRef.current = activeSecT
      setSecT(activeSecT)
      setSection((prev) => (prev.enabled ? prev : { ...prev, enabled: true }))
      setTimelinePlaying(true)
    } else {
      setKinematics((prev) => (prev.enabled ? prev : { ...prev, enabled: true }))
      setTimelinePlaying(true)
    }
  }
  const stepTimeline = (deltaT: number) => {
    setTimelinePlaying(false)
    if (inspectTab === 'section') {
      applySectionT(activeSecT + deltaT, true)
    } else {
      applyKinematicsT(kinTRef.current + deltaT)
    }
  }
  const scrubTimeline = (nextT: number) => {
    setTimelinePlaying(false)
    if (inspectTab === 'section') {
      applySectionT(nextT, true)
    } else {
      applyKinematicsT(Math.max(0, Math.min(1, nextT)))
    }
  }
  const resetTimelineStart = () => {
    setTimelinePlaying(false)
    if (inspectTab === 'section') {
      applySectionT(0, true)
    } else {
      applyKinematicsT(0)
    }
  }
  const toggleTimelineBookmark = () => {
    const cur = inspectTab === 'section' ? activeSecT : kinT
    const setList = inspectTab === 'section' ? setSecBookmarks : setKinBookmarks
    setList((prev) => {
      const existing = prev.find((b) => Math.abs(b - cur) <= 0.008)
      if (existing !== undefined) return prev.filter((b) => b !== existing)
      return [...prev, Number(cur.toFixed(4))].sort((a, b) => a - b)
    })
  }
  const removeTimelineBookmark = (bt: number) => {
    const setList = inspectTab === 'section' ? setSecBookmarks : setKinBookmarks
    setList((prev) => prev.filter((b) => Math.abs(b - bt) > 0.002))
  }
  useEffect(() => {
    if (!timelinePlaying || !inspectOpen) return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000))
      last = now
      if (inspectTab === 'section') {
        const next = (secTRef.current + (dt * timelineSpeed) / SECTION_DURATION_S) % 1
        secTRef.current = next
        setSecT(next)
        const offset = sectionOffsetFromT(next, secMin, secMax)
        setSection((prev) =>
          prev.offset === offset && prev.enabled ? prev : { ...prev, enabled: true, offset },
        )
      } else {
        const next = (kinTRef.current + (dt * timelineSpeed) / KINEMATICS_DURATION_S) % 1
        kinTRef.current = next
        setKinT(next)
        setKinematics((prev) => evaluateKinematicsTrack(next, kinTrack, prev, suspSummary.hasRearIndep))
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [
    timelinePlaying,
    inspectOpen,
    inspectTab,
    timelineSpeed,
    kinTrack,
    secMin,
    secMax,
    suspSummary.hasRearIndep,
  ])
  const closeInspect = () => {
    setTimelinePlaying(false)
    setInspectOpen(false)
    setSection((prev) => (prev.enabled ? { ...prev, enabled: false } : prev))
    setKinematics((prev) => (prev.enabled ? { ...prev, enabled: false } : prev))
  }
  const openInspect = () => {
    if (inspectOpen) {
      closeInspect()
      return
    }
    if (measureMode) closeMeasurements()
    setAssemblyOpen(false)
    setInspectOpen(true)
    if (inspectTab === 'section') {
      const axIdx = section.axis === 'Y' ? 1 : section.axis === 'Z' ? 2 : 0
      setSection((prev) => ({
        ...prev,
        offset: prev.offset === 0 ? Math.round(modelBounds.center[axIdx]) : prev.offset,
      }))
    } else {
      setKinematics((prev) => ({ ...prev, enabled: true }))
    }
  }
  const assemblyPlan = useMemo(
    () => buildAssemblyPlan({ ...p, objects }),
    [p.parts, objects, p.groups],
  )
  const assemblyDoneSet = useMemo(
    () => new Set(assemblyProgress.doneIds.filter((id) => assemblyPlan.byId.has(id))),
    [assemblyProgress.doneIds, assemblyPlan.byId],
  )
  const currentAssemblyId = useMemo(
    () => resolveCurrentStepId(assemblyPlan, assemblyProgress.currentId, assemblyDoneSet),
    [assemblyPlan, assemblyProgress.currentId, assemblyDoneSet],
  )
  const currentAssemblyStep = currentAssemblyId ? (assemblyPlan.byId.get(currentAssemblyId) ?? null) : null
  const assemblySummary = useMemo(
    () => ({ done: assemblyDoneSet.size, total: assemblyPlan.steps.length }),
    [assemblyDoneSet.size, assemblyPlan.steps.length],
  )
  const assemblyPct =
    assemblySummary.total > 0 ? Math.round((assemblySummary.done / assemblySummary.total) * 100) : 0
  const assemblyReportById = useMemo(() => {
    if (!assemblyOpen) return new Map<string, PartReport>()
    const rep = buildProjectReport(p, 10)
    return new Map(rep.parts.map((item) => [item.id, item]))
  }, [assemblyOpen, p])
  const assemblyVisual = useMemo(
    () =>
      assemblyOpen
        ? {
            active: true,
            currentId: currentAssemblyStep?.id,
            doneIds: assemblyDoneSet,
            ghostFuture: assemblyProgress.ghostFuture,
          }
        : undefined,
    [assemblyOpen, currentAssemblyStep?.id, assemblyDoneSet, assemblyProgress.ghostFuture],
  )
  useEffect(() => {
    saveAssemblyProgress(p.id, assemblyProgress)
  }, [p.id, assemblyProgress])
  useEffect(() => {
    if (!assemblyOpen || !currentAssemblyStep) return
    const el = treeListRef.current?.querySelector('.tree-row.asm-current')
    if (el instanceof HTMLElement) el.scrollIntoView({ block: 'nearest' })
  }, [assemblyOpen, currentAssemblyStep?.id])
  const unfoldGroupForStep = (groupKey: string) => {
    if (groupKey in p.groups) {
      if (fold.has(groupKey)) {
        const next = new Set(fold)
        next.delete(groupKey)
        collapse(next)
      }
      return
    }
    const secKey =
      groupKey === ROUTE_GROUP_KEY
        ? 'route'
        : groupKey === PRIMITIVE_GROUP_KEY
          ? 'primitive'
          : groupKey === OBJECT_GROUP_KEY
            ? 'object'
            : groupKey === UNGROUPED_KEY
              ? 'ungrouped'
              : ''
    if (secKey && foldSections.has(secKey)) {
      const next = new Set(foldSections)
      next.delete(secKey)
      setFoldSections(next)
    }
  }
  const jumpToAssemblyStep = (id: string, focusCamera = assemblyProgress.autoFocus) => {
    const step = assemblyPlan.byId.get(id)
    if (!step) return
    setAssemblyProgress((prev) => ({ ...prev, currentId: id }))
    unfoldGroupForStep(step.groupKey)
    switchTool('select')
    setMoveTarget('part')
    select(new Set([id]))
    if (focusCamera) requestAnimationFrame(() => viewport.current?.frame(true))
  }
  const closeAssembly = () => {
    setAssemblyOpen(false)
  }
  const openAssembly = () => {
    if (assemblyOpen) {
      closeAssembly()
      return
    }
    if (measureMode) closeMeasurements()
    closeInspect()
    switchTool('select')
    setPickMode('')
    setAssemblyOpen(true)
    if (!left && window.innerWidth > 1000) toggleLeft(true)
    const targetId = resolveCurrentStepId(assemblyPlan, assemblyProgress.currentId, assemblyDoneSet)
    if (targetId) {
      const step = assemblyPlan.byId.get(targetId)
      if (step) unfoldGroupForStep(step.groupKey)
      select(new Set([targetId]))
    }
  }
  const completeAndAdvanceAssembly = () => {
    if (!currentAssemblyStep) return
    const nextDone = new Set(assemblyProgress.doneIds)
    nextDone.add(currentAssemblyStep.id)
    const nextId = findNextPendingStepId(assemblyPlan, currentAssemblyStep.id, nextDone)
    setAssemblyProgress((prev) => ({ ...prev, doneIds: [...nextDone], currentId: nextId }))
    if (nextId) {
      const step = assemblyPlan.byId.get(nextId)
      if (step) unfoldGroupForStep(step.groupKey)
      select(new Set([nextId]))
      if (assemblyProgress.autoFocus) requestAnimationFrame(() => viewport.current?.frame(true))
    }
    if (nextDone.size === assemblyPlan.steps.length && assemblyPlan.steps.length > 0) {
      message('Вся рама собрана!')
    }
  }
  const toggleAssemblyStepDone = (id: string) => {
    const step = assemblyPlan.byId.get(id)
    if (!step) return
    const nextDone = new Set(assemblyProgress.doneIds)
    let nextCurrent = currentAssemblyStep?.id ?? id
    if (nextDone.has(id)) {
      nextDone.delete(id)
      nextCurrent = id
    } else {
      nextDone.add(id)
      if (id === currentAssemblyStep?.id) {
        nextCurrent = findNextPendingStepId(assemblyPlan, id, nextDone) ?? id
      }
    }
    setAssemblyProgress((prev) => ({ ...prev, doneIds: [...nextDone], currentId: nextCurrent }))
    if (nextCurrent && assemblyPlan.byId.has(nextCurrent)) {
      const nextStep = assemblyPlan.byId.get(nextCurrent)!
      unfoldGroupForStep(nextStep.groupKey)
      select(new Set([nextCurrent]))
      if (assemblyProgress.autoFocus) requestAnimationFrame(() => viewport.current?.frame(true))
    }
  }
  const toggleAssemblyGroupDone = (groupKey: string) => {
    const grp = assemblyPlan.groups.find((g) => g.key === groupKey)
    if (!grp || !grp.steps.length) return
    const allGroupDone = grp.steps.every((s) => assemblyDoneSet.has(s.id))
    const nextDone = new Set(assemblyProgress.doneIds)
    let nextCurrent = currentAssemblyStep?.id ?? null
    if (allGroupDone) {
      for (const s of grp.steps) nextDone.delete(s.id)
      nextCurrent = grp.steps[0].id
    } else {
      for (const s of grp.steps) nextDone.add(s.id)
      if (currentAssemblyStep?.groupKey === groupKey) {
        nextCurrent = findNextPendingStepId(assemblyPlan, grp.steps.at(-1)!.id, nextDone)
      }
    }
    setAssemblyProgress((prev) => ({ ...prev, doneIds: [...nextDone], currentId: nextCurrent }))
    if (nextCurrent && assemblyPlan.byId.has(nextCurrent)) {
      const nextStep = assemblyPlan.byId.get(nextCurrent)!
      unfoldGroupForStep(nextStep.groupKey)
      select(new Set([nextCurrent]))
      if (assemblyProgress.autoFocus) requestAnimationFrame(() => viewport.current?.frame(true))
    }
  }
  const stepAssemblyBy = (delta: number) => {
    if (!assemblyPlan.steps.length) return
    const curIdx = currentAssemblyStep?.stepIndex ?? 0
    const nextIdx = Math.max(0, Math.min(assemblyPlan.steps.length - 1, curIdx + delta))
    jumpToAssemblyStep(assemblyPlan.steps[nextIdx].id)
  }
  const jumpToNextAssemblyGroup = () => {
    if (assemblyPlan.groups.length <= 1 || !currentAssemblyStep) return
    const gIdx = assemblyPlan.groups.findIndex((g) => g.key === currentAssemblyStep.groupKey)
    const nextGrp = assemblyPlan.groups[(gIdx + 1) % assemblyPlan.groups.length]
    const target = nextGrp.steps.find((s) => !assemblyDoneSet.has(s.id)) ?? nextGrp.steps[0]
    if (target) jumpToAssemblyStep(target.id)
  }
  const resetAssemblyProgress = () => {
    const firstId = assemblyPlan.steps[0]?.id ?? null
    setAssemblyProgress((prev) => ({ ...prev, doneIds: [], currentId: firstId }))
    if (firstId) {
      const step = assemblyPlan.byId.get(firstId)
      if (step) unfoldGroupForStep(step.groupKey)
      select(new Set([firstId]))
    }
    message('Прогресс сборки сброшен')
  }
  const hasAutoJoint = !!(p.joints?.some((r) => !r.ids))
  const selected = p.parts.filter((x) => sel.has(x.id)),
    selectedObjs = objects.filter((o) => sel.has(o.id)),
    single = selected.length === 1 && !selectedObjs.length ? selected[0] : undefined,
    singleObj = selectedObjs.length === 1 && !selected.length ? selectedObjs[0] : undefined
  const current: Profile = selected[0] ?? profile
  const objHandleCount =
    singleObj && objectHasNodeHandles(singleObj) ? objectNodeHandles(singleObj, p.parts).length : 0
  const maxActive = twoPoint(singleObj)
    ? 1
    : objHandleCount > 0
      ? objHandleCount - 1
      : (single?.pts.length ?? 1) - 1
  const active = Math.max(0, Math.min(node, Math.max(0, maxActive)))
  const activeNodeSet = useMemo(() => {
    if (!single) return new Set<number>()
    const valid = selectedNodes.filter((i) => i >= 0 && i < single.pts.length)
    return new Set(valid.length ? valid : [active])
  }, [selectedNodes, single, active])
  const activeNodeList = useMemo(() => [...activeNodeSet].sort((a, b) => a - b), [activeNodeSet])
  const knot = single?.knots?.[active]
  const nodeCoord = single ? single.pts[active] : undefined
  const coincident = single && nodeCoord ? coincidentNodes(p.parts, nodeCoord) : []
  const activePin = single ? pinAt(p.pins, single.id, active) : undefined
  const canBindNode = Boolean(
    single &&
      moveTarget === 'node' &&
      coincident.length >= 2 &&
      (!activePin ||
        coincident.some((c) => !activePin.nodes.some((n) => n.part === c.part && n.index === c.index))),
  )
  const hasSelectedPin = Boolean(
    p.pins?.some((g) =>
      g.nodes.some((n) =>
        single && moveTarget === 'node' ? n.part === single.id && activeNodeSet.has(n.index) : sel.has(n.part),
      ),
    ) ||
      p.links?.some((l) => sel.has(l.a.id) || sel.has(l.b.id)),
  )
  const total = selected.length ? selected : p.parts
  const visible = p.parts.filter((x) => !x.hidden)
  const visibleObjects = objects.filter((o) => !o.hidden)
  const groupId = selected[0]?.group ?? selectedObjs[0]?.group
  const wholeGroup =
    groupId &&
    selected.every((x) => x.group === groupId) &&
    selectedObjs.every((o) => o.group === groupId) &&
    p.parts.filter((x) => x.group === groupId).length + objects.filter((o) => o.group === groupId).length ===
      sel.size
      ? groupId
      : undefined
  function message(text: string) {
    clearTimeout(timeout.current)
    warn(text)
    timeout.current = window.setTimeout(() => warn(''), 3400)
  }
  function saveSelectionAsObject(name?: string) {
    if (selectedObjs.some((object) => object.type === 'custom' ||
      object.sourcePartIds?.some((id) => !sel.has(id)))) {
      message('Выберите трубы и встроенные объекты без внешних зависимостей')
      return
    }
    const def = createCustomObjectFromSelection(name || `Свой объект ${customObjects.length + 1}`, selected, selectedObjs, p)
    onOpenCustomBuilder(def.id, def)
  }
  function commit(change: Partial<Project>, fromMcp = false) {
    sliderUndoRef.current = null
    setFilletDraft(null)
    const next = { ...p, ...change, date: Math.max(Date.now(), p.date + 1) }
    const byId = new Map(next.parts.map((x) => [x.id, x]))
    next.parts = next.parts.map((x) => {
      if (!x.mirror) return x
      const peer = byId.get(x.mirror.peer)
      return peer && peer.id !== x.id && peer.mirror?.peer === x.id ? x : { ...x, mirror: undefined }
    })
    if (next.objects) {
      const objById = new Map(next.objects.map((o) => [o.id, o]))
      const cleanedObjs = next.objects.map((o) => {
        if (!o.mirror) return o
        const peer = objById.get(o.mirror.peer)
        return peer && peer.id !== o.id && peer.mirror?.peer === o.id ? o : { ...o, mirror: undefined }
      })
      next.objects = cleanedObjs.length ? cleanedObjs : undefined
    }
    next.parts = syncLinkedEndpoints(next.parts, next.objects ?? [], next.links)
    if (!next.parts.every(validPart) || !(next.objects ?? []).every(validSceneObject)) {
      if (fromMcp) throw Error('Проверьте длину, координаты и параметры')
      message('Проверьте длину, координаты и параметры')
      return
    }
    next.groups = Object.fromEntries(
      Object.entries(next.groups).filter(
        ([id]) =>
          next.parts.some((t) => t.group === id) || (next.objects ?? []).some((o) => o.group === id),
      ),
    )
    if (next.joints?.length) {
      const alive = new Set(next.parts.map((x) => x.id))
      next.joints = next.joints
        .map((r) => (r.ids ? { ...r, ids: r.ids.filter((id) => alive.has(id)) } : r))
        .filter((r) => !r.ids || r.ids.length >= (r.caps ? 1 : 2))
    }
    if (next.pins?.length) {
      const cleaned = sanitizePins(next.parts, next.pins)
      next.pins = cleaned.length ? cleaned : undefined
    }
    if (next.measurements?.length) {
      const alive = new Set([...byId.keys(), ...(next.objects ?? []).map((object) => object.id)])
      next.measurements = next.measurements.filter((entry) => entry.kind === 'points' || alive.has(entry.itemId))
    }
    if (next.links?.length) {
      const cleanedLinks = sanitizeObjectLinks(next.objects ?? [], next.parts, next.links)
      next.links = cleanedLinks.length ? cleanedLinks : undefined
    }
    if (next.objects) {
      next.objects = syncDrive(next.objects, next.links)
      for (const o of next.objects) {
        if (o.type !== 'chain') continue
        const error = validateObjectParams(o.type,o.params)
        if (error) {
          if (fromMcp) throw Error(error)
          message(error)
          return
        }
      }
    }
    const nextHist: History = { undo: [...hist.undo, p].slice(-MAX_HISTORY), redo: [] }
    setHist(nextHist)
    persistHistory(nextHist)
    save(next)
  }
  function history(forward = false) {
    if (!forward && filletDraft) {
      cancelFillet()
      return
    }
    if (forward && filletDraft) {
      const base = filletDraft.base
      setFilletDraft(null)
      save({ ...base, date: Date.now() })
    }
    if (!forward && sliderUndoRef.current) {
      const start = sliderUndoRef.current
      sliderUndoRef.current = null
      const nextHist: History = { undo: hist.undo, redo: [...hist.redo, p].slice(-MAX_HISTORY) }
      setHist(nextHist)
      persistHistory(nextHist)
      reset()
      save({ ...start, date: Date.now() })
      return
    }
    sliderUndoRef.current = null
    const list = forward ? hist.redo : hist.undo
    if (!list.length) return
    const target = list[list.length - 1]
    const nextHist: History = forward
      ? { undo: [...hist.undo, p].slice(-MAX_HISTORY), redo: hist.redo.slice(0, -1) }
      : { undo: hist.undo.slice(0, -1), redo: [...hist.redo, p].slice(-MAX_HISTORY) }
    setHist(nextHist)
    persistHistory(nextHist)
    reset()
    if (measureMode === 'points') setTool('measure')
    save({ ...target, date: Date.now() })
  }
  function selectNode(i: number, focus = true, mode: boolean | 'toggle' = false) {
    if (i < 0) {
      setMoveTarget('part')
      setSelectedNodes([])
      return
    }
    if (mode === true) {
      const next = new Set(moveTarget === 'node' ? activeNodeSet : [])
      next.add(i)
      setSelectedNodes([...next].sort((a, b) => a - b))
      setNodeIndex(i)
    } else if (mode === 'toggle') {
      const next = new Set(moveTarget === 'node' ? activeNodeSet : [])
      if (next.has(i) && next.size > 1) {
        next.delete(i)
        const sorted = [...next].sort((a, b) => a - b)
        setSelectedNodes(sorted)
        if (active === i) setNodeIndex(sorted[0])
      } else {
        next.add(i)
        setSelectedNodes([...next].sort((a, b) => a - b))
        setNodeIndex(i)
      }
    } else {
      setNode(i)
    }
    if (focus) setMoveTarget('node')
  }
  function reset() {
    if (filletDraft) {
      const base = filletDraft.base
      setFilletDraft(null)
      save({ ...base, date: Date.now() })
    }
    viewport.current?.clear()
    setNode(0)
    setMoveTarget('part')
    extend(undefined)
    setPlacing(undefined)
    setPlacingTwoPoint(false)
    setRepositionId(null)
    setPendingRoute(null)
    setContinueFromStart(false)
    select(emptySets())
    setTool('select')
  }
  function switchTool(t: Tool) {
    if (tool === 'pen' && t === 'pen') return
    if (filletDraft) {
      const base = filletDraft.base
      setFilletDraft(null)
      save({ ...base, date: Date.now() })
    }
    viewport.current?.clear()
    if (t !== 'place') {
      setPlacing(undefined)
      setPlacingTwoPoint(false)
      setRepositionId(null)
    }
    setNode(0)
    setMoveTarget('part')
    extend(undefined)
    if (t !== 'place') setPlacing(undefined)
    if (t !== 'pen') setPendingRoute(null)
    setContinueFromStart(false)
    setTool(t)
    if (t !== 'select') select(emptySets())
  }
  function closeMeasurements() {
    setMeasureMode(null)
    setMeasureItem(undefined)
    setMeasurePoints(undefined)
    setMeasureOffset(undefined)
    setSelectedMeasurementId(undefined)
    setLeftTab('parts')
    reset()
  }
  function changeMeasurementMode(mode: MeasurementMode) {
    if (mode === measureMode) return
    switchTool(mode === 'points' ? 'measure' : 'select')
    select(emptySets())
    setMeasureItem(undefined)
    setMeasurePoints(undefined)
    setMeasureOffset(undefined)
    setMeasureViewDir(viewport.current?.viewDirection())
    setMeasureMode(mode)
  }
  function toggleMeasurements() {
    if (measureMode) {
      closeMeasurements()
      return
    }
    closeAssembly()
    closeInspect()
    setPickMode('')
    changeMeasurementMode('item')
    toggleRight(true)
    if (window.innerWidth <= 760) toggleLeft(false)
    else {
      toggleLeft(true)
      setLeftTab('measurements')
    }
  }
  function addRouteNow(draft: RouteDraft, pos: Coord) {
    const preset = getRoutePreset(draft.kind)
    let i = p.parts.length + 1
    const prefix = preset.defaultName + ' '
    while (p.parts.some((a) => a.name === prefix + i)) i++
    const part = makeSampleRoutePart(
      draft.kind,
      draft.diameter,
      draft.color,
      pos,
      draft.name.trim() || prefix + i,
    )
    const twin = symmetry.enabled ? mirrorPart(part, symmetry.axis, symmetry.origin) : null
    if (twin) {
      const origin: Coord = [...symmetry.origin]
      part.mirror = { peer: twin.id, axis: symmetry.axis, origin }
      twin.mirror = { peer: part.id, axis: symmetry.axis, origin }
    }
    commit({ parts: twin ? [...p.parts, part, twin] : [...p.parts, part] })
    setPendingRoute(null)
    setNode(0)
    setMoveTarget('part')
    select(new Set([part.id]))
    setTool('select')
  }
  function addSceneObject(
    draft: Omit<SceneObject, 'id' | 'pos'>,
    pos: Coord,
    snapLink?: { fromNode: string; to: ObjectLinkNode; toLabel: string; toName: string },
  ) {
    const obj: SceneObject = { ...draft, id: uid(), pos: [...pos] }
    if (obj.type === 'skid_plate' && obj.sourcePartIds?.length) {
      const fr = resolveSkidPlateFrame(obj, p.parts)
      obj.pos = fr.origin
      obj.rot = fr.rot
    }
    const twin =
      !obj.sourcePartIds?.length && symmetry.enabled
        ? mirrorSceneObject(obj, symmetry.axis, symmetry.origin)
        : null
    if (twin) {
      const origin: Coord = [...symmetry.origin]
      obj.mirror = { peer: twin.id, axis: symmetry.axis, origin }
      twin.mirror = { peer: obj.id, axis: symmetry.axis, origin }
    }
    const nextObjects = twin ? [...objects, obj, twin] : [...objects, obj]
    let nextLinks = p.links
    if (snapLink) {
      nextLinks = addObjectLink(nextLinks, { kind: 'object', id: obj.id, node: snapLink.fromNode }, snapLink.to)
      if (twin) {
        if (snapLink.to.kind === 'object') {
          const toObj = objects.find((x) => x.id === snapLink.to.id)
          if (toObj?.mirror) {
            nextLinks = addObjectLink(
              nextLinks,
              { kind: 'object', id: twin.id, node: snapLink.fromNode },
              { kind: 'object', id: toObj.mirror.peer, node: snapLink.to.node },
            )
          }
        } else {
          const toPart = p.parts.find((x) => x.id === snapLink.to.id)
          if (toPart?.mirror) {
            nextLinks = addObjectLink(
              nextLinks,
              { kind: 'object', id: twin.id, node: snapLink.fromNode },
              { kind: 'part', id: toPart.mirror.peer, node: snapLink.to.node },
            )
          }
        }
      }
      message(`Привязано: ${obj.name} (${snapLink.fromNode}) ↔ ${snapLink.toName} (${snapLink.toLabel})`)
    }
    commit({ objects: nextObjects, ...(nextLinks !== p.links ? { links: nextLinks } : {}) })
    setPlacing(undefined)
    setPlacingTwoPoint(false)
    setRepositionId(null)
    setNode(0)
    setMoveTarget('part')
    select(new Set([obj.id]))
    setTool('select')
  }
  function appendMirroredSnapLink(
    curLinks: ObjectLink[] | undefined,
    objId: string,
    twinId: string | undefined,
    snapLink: { fromNode: string; to: ObjectLinkNode },
  ): ObjectLink[] {
    let nextLinks = addObjectLink(curLinks, { kind: 'object', id: objId, node: snapLink.fromNode }, snapLink.to)
    if (twinId) {
      if (snapLink.to.kind === 'object') {
        const toObj = objects.find((x) => x.id === snapLink.to.id)
        if (toObj?.mirror) {
          nextLinks = addObjectLink(
            nextLinks,
            { kind: 'object', id: twinId, node: snapLink.fromNode },
            { kind: 'object', id: toObj.mirror.peer, node: snapLink.to.node },
          )
        }
      } else {
        const toPart = p.parts.find((x) => x.id === snapLink.to.id)
        if (toPart?.mirror) {
          nextLinks = addObjectLink(
            nextLinks,
            { kind: 'object', id: twinId, node: snapLink.fromNode },
            { kind: 'part', id: toPart.mirror.peer, node: snapLink.to.node },
          )
        }
      }
    }
    return nextLinks
  }
  function addByEndpoints(
    bot: Coord,
    top: Coord,
    botLink?: { fromNode: string; to: ObjectLinkNode; toLabel: string; toName: string },
    topLink?: { fromNode: string; to: ObjectLinkNode; toLabel: string; toName: string },
  ) {
    if (placing?.type === 'chain') {
      const current = objects.find(o=>o.id===repositionId && o.type==='chain')
      const chain = fitChain(current ?? {...placing, id:uid(),pos:bot},vec(bot),vec(top))
      let links = unbindObjectLinks(p.links,new Set([chain.id]))
      for (const link of [botLink,topLink]) {
        if (link) links = addObjectLink(links,{kind:'object',id:chain.id,node:link.fromNode},link.to)
      }
      const next = current ? objects.map(o=>o.id===chain.id?chain:o) : [...objects,chain]
      const fitted = syncDrive(next,links).find(o=>o.id===chain.id)!
      const error = validateObjectParams('chain',fitted.params)
      if (error) {
        message(error)
        return
      }
      commit({objects:next,links})
      setPlacing(undefined)
      setPlacingTwoPoint(false)
      setRepositionId(null)
      setMoveTarget('part')
      select(new Set([chain.id]))
      setTool('select')
      return
    }
    const mount = objects.find((o) => o.id === botLink?.to.id)
    const boltAxis = mount?.type === 'a_arm' ? objectBasis(mount)[0]
      : mount?.type === 'rear_swingarm' || mount?.type === 'bracket' ? objectBasis(mount)[1] : undefined
    const existing = repositionId
      ? objects.find((o) => o.id === repositionId && o.type === 'shock')
      : undefined
    if (existing) {
      const fitted = fitShockToEndpoints(existing, vec(bot), vec(top), undefined, boltAxis)
      const mapped = objects.map((o) => (o.id === fitted.id ? fitted : o))
      const mirrored = syncObjectMirrors(mapped, new Set([fitted.id]))
      let nextLinks = removeObjectNodeLinks(
        removeObjectNodeLinks(p.links, fitted.id, 'Нижн. ухо'),
        fitted.id,
        'Верх. ухо',
      )
      if (fitted.mirror) {
        nextLinks = removeObjectNodeLinks(
          removeObjectNodeLinks(nextLinks, fitted.mirror.peer, 'Нижн. ухо'),
          fitted.mirror.peer,
          'Верх. ухо',
        )
      }
      if (botLink) nextLinks = appendMirroredSnapLink(nextLinks, fitted.id, fitted.mirror?.peer, botLink)
      if (topLink) nextLinks = appendMirroredSnapLink(nextLinks, fitted.id, fitted.mirror?.peer, topLink)
      commit({ objects: mirrored, links: nextLinks })
      setPlacing(undefined)
      setPlacingTwoPoint(false)
      setRepositionId(null)
      setMoveTarget('part')
      select(new Set([fitted.id]))
      setTool('select')
      message(
        botLink && topLink
          ? `Амортизатор привязан: ${botLink.toName} ↔ ${topLink.toName}`
          : 'Амортизатор установлен по двум ушкам',
      )
      return
    }
    if (!placing) return
    const baseObj: SceneObject = { ...placing, id: uid(), pos: [0, 0, 0] }
    const fitted = fitShockToEndpoints(baseObj, vec(bot), vec(top), undefined, boltAxis)
    const twin = symmetry.enabled ? mirrorSceneObject(fitted, symmetry.axis, symmetry.origin) : null
    if (twin) {
      const origin: Coord = [...symmetry.origin]
      fitted.mirror = { peer: twin.id, axis: symmetry.axis, origin }
      twin.mirror = { peer: fitted.id, axis: symmetry.axis, origin }
    }
    const nextObjects = twin ? [...objects, fitted, twin] : [...objects, fitted]
    let nextLinks = p.links ?? []
    if (botLink) nextLinks = appendMirroredSnapLink(nextLinks, fitted.id, twin?.id, botLink)
    if (topLink) nextLinks = appendMirroredSnapLink(nextLinks, fitted.id, twin?.id, topLink)
    commit({
      objects: nextObjects,
      ...(nextLinks.length || p.links?.length ? { links: nextLinks } : {}),
    })
    setPlacing(undefined)
    setPlacingTwoPoint(false)
    setRepositionId(null)
    setNode(0)
    setMoveTarget('part')
    select(new Set([fitted.id]))
    setTool('select')
    if (botLink || topLink) {
      const partsMsg = [botLink?.toName, topLink?.toName].filter(Boolean).join(' ↔ ')
      message(`Амортизатор привязан: ${partsMsg}`)
    }
  }
  function add(pts: Coord[], knots?: Knot[], closed?: boolean) {
    const id = continuing?.id ?? uid()
    const restored = continuing && continueFromStart && knots ? reversePath({ pts, knots, closed }) : undefined
    const finalPts = restored?.pts ?? pts
    const finalKnots = restored?.knots ?? knots
    const activeRouteKind = pendingRoute?.kind ?? continuing?.route
    const activeRoutePreset = activeRouteKind ? getRoutePreset(activeRouteKind) : undefined
    let i = p.parts.length + 1
    const prefix = activeRoutePreset
      ? activeRoutePreset.defaultName + ' '
      : finalKnots
        ? 'Контур '
        : finalPts.length === 2
          ? 'Линия '
          : 'Безье '
    while (p.parts.some((a) => a.name === prefix + i)) i++
    const usedProfile = pendingRoute
      ? routeProfile(pendingRoute.kind, pendingRoute.diameter, pendingRoute.color)
      : continuing
        ? continuing
        : profile
    const part: Part = {
      ...continuing,
      ...usedProfile,
      name: continuing?.name ?? (pendingRoute?.name.trim() || prefix + i),
      id,
      pts: finalPts,
      knots: finalKnots,
      closed,
      ...(activeRouteKind ? { route: activeRouteKind } : {}),
    }
    if (continuing) {
      let nextPins: PinGroup[] | undefined
      if (continueFromStart && p.pins?.length) {
        const origAnchors = anchorIndices(continuing)
        const shift = finalPts.length - origAnchors.length
        const peerId = continuing.mirror?.peer
        const peer = peerId ? p.parts.find((x) => x.id === peerId) : undefined
        const mirroredPts =
          peer && continuing.mirror
            ? mirrorGeometry(part, continuing.mirror.axis, continuing.mirror.origin).pts
            : undefined
        nextPins = p.pins.map((g) => ({
          ...g,
          nodes: g.nodes.flatMap((n) => {
            if (n.part !== id && n.part !== peerId) return [n]
            const pos = origAnchors.indexOf(n.index)
            if (pos < 0) return []
            const newIdx = pos + shift
            if (newIdx < 0 || newIdx >= finalPts.length) return []
            if (n.part === id) {
              return near(finalPts[newIdx], continuing.pts[n.index]) ? [{ ...n, index: newIdx }] : []
            }
            return peer && mirroredPts && near(mirroredPts[newIdx], peer.pts[n.index])
              ? [{ ...n, index: newIdx }]
              : []
          }),
        }))
      }
      const updated = p.parts.map((x) => (x.id === id ? part : x))
      commit({
        parts: syncAll(updated, p.parts, nextPins ?? p.pins, new Set([id])),
        ...(nextPins !== undefined ? { pins: nextPins } : {}),
      })
    } else {
      const twin = symmetry.enabled ? mirrorPart(part, symmetry.axis, symmetry.origin) : null
      if (twin) {
        const origin: Coord = [...symmetry.origin]
        part.mirror = { peer: twin.id, axis: symmetry.axis, origin }
        twin.mirror = { peer: part.id, axis: symmetry.axis, origin }
      }
      commit({ parts: twin ? [...p.parts, part, twin] : [...p.parts, part] })
    }
    extend(undefined)
    setPendingRoute(null)
    setContinueFromStart(false)
    setNode(finalKnots && !continueFromStart ? finalPts.length - 1 : 0)
    setMoveTarget('part')
    select(new Set([id]))
    setTool('select')
  }
  function mirrorSelection() {
    if (!sel.size) return
    const partRes = mirrorOrSplitParts(
      p.parts,
      new Set(selected.map((x) => x.id)),
      symmetry.axis,
      symmetry.origin,
      { pins: p.pins, links: p.links, objects, joints: p.joints },
    )
    const baseObjects = partRes.objects ?? objects
    const objTwins: SceneObject[] = []
    const objUpdates = new Map<string, SceneObject>()
    for (const o of selectedObjs) {
      const twin = mirrorSceneObject(o, symmetry.axis, symmetry.origin)
      if (!twin) continue
      if (!o.mirror) {
        const origin: Coord = [...symmetry.origin]
        objUpdates.set(o.id, { ...o, mirror: { peer: twin.id, axis: symmetry.axis, origin } })
        twin.mirror = { peer: o.id, axis: symmetry.axis, origin }
      }
      objTwins.push(twin)
    }
    if (!partRes.twins.length && !objTwins.length) {
      message('Выбранные элементы уже лежат на плоскости симметрии')
      return
    }
    commit({
      parts: partRes.parts,
      objects: [...baseObjects.map((o) => objUpdates.get(o.id) ?? o), ...objTwins],
      ...(partRes.splitCount
        ? { pins: partRes.pins, links: partRes.links, joints: partRes.joints }
        : {}),
    })
    const onlySplits = partRes.splitCount > 0 && partRes.twins.length === partRes.splitPrimaries.length && !objTwins.length
    select(
      new Set([
        ...(onlySplits ? partRes.splitPrimaries.map((x) => x.id) : partRes.twins.map((x) => x.id)),
        ...objTwins.map((o) => o.id),
      ]),
    )
    if (partRes.splitCount > 0) {
      setNode(0)
      message('Контур разделён по плоскости симметрии и связан зеркально')
    }
  }
  function unlinkSymmetry() {
    const toUnlink = new Set<string>()
    for (const x of selected) {
      if (x.mirror) {
        toUnlink.add(x.id)
        toUnlink.add(x.mirror.peer)
      }
    }
    const toUnlinkObjs = new Set<string>()
    for (const o of selectedObjs) {
      if (o.mirror) {
        toUnlinkObjs.add(o.id)
        toUnlinkObjs.add(o.mirror.peer)
      }
    }
    if (!toUnlink.size && !toUnlinkObjs.size) return
    commit({
      parts: p.parts.map((x) => (toUnlink.has(x.id) ? { ...x, mirror: undefined } : x)),
      objects: objects.map((o) => (toUnlinkObjs.has(o.id) ? { ...o, mirror: undefined } : o)),
    })
    message('Симметрия отвязана')
  }
  const mirrorPeer = single?.mirror ? p.parts.find((x) => x.id === single.mirror!.peer) : undefined
  const objMirrorPeer = singleObj?.mirror ? objects.find((o) => o.id === singleObj.mirror!.peer) : undefined
  const snapIndices = useMemo(() => {
    if (!single?.mirror || single.closed || moveTarget !== 'node') return []
    const last = single.pts.length - 1
    const { axis, origin } = single.mirror
    return activeNodeList.filter(
      (i) => (i === 0 || i === last) && Math.abs(single.pts[i][axis] - origin[axis]) > 1e-4,
    )
  }, [single, moveTarget, activeNodeList])
  const canSnapToSymmetry = snapIndices.length > 0
  const canMergeMirror = Boolean(
    single?.mirror &&
      mirrorPeer &&
      !single.closed &&
      !mirrorPeer.closed &&
      (near(single.pts[0], mirrorPeer.pts[0]) ||
        near(single.pts.at(-1)!, mirrorPeer.pts.at(-1)!)),
  )
  function snapNodeToSymmetry() {
    if (!single?.mirror || !snapIndices.length) return
    const { axis, origin } = single.mirror
    const snapSet = new Set(snapIndices)
    patch({
      pts: single.pts.map((pt, i) => {
        if (!snapSet.has(i)) return pt
        const nextPt: Coord = [...pt]
        nextPt[axis] = origin[axis]
        return nextPt
      }),
    })
    message(snapIndices.length > 1 ? 'Узлы привязаны к плоскости симметрии' : 'Узел привязан к плоскости симметрии')
  }
  function mergeWithMirror() {
    if (!single || !mirrorPeer) return
    try {
      const merged = simplifyCollinearPath(joinParts([single, mirrorPeer]))
      const cleanName = single.name.replace(/^(Контур · )+/, '')
      const combined: Part = { ...single, ...merged, name: cleanName, mirror: undefined }
      const nextParts = p.parts
        .filter((x) => x.id !== mirrorPeer.id)
        .map((x) => (x.id === single.id ? combined : x))
      commit({
        parts: nextParts,
        objects: sanitizeObjectSourceParts(objects, nextParts, new Map([[mirrorPeer.id, single.id]])),
      })
      setSelection(new Set([single.id]))
      message(merged.closed ? 'Симметрия замкнута в цельный контур' : 'Симметрия объединена в одну деталь')
    } catch (err) {
      message((err as Error).message)
    }
  }
  function bindCurrentNode() {
    if (!single) return
    const res = bindNodesAt(p.parts, p.pins, single.id, active)
    if (res.count < 2) {
      message('Нет совпадающих точек для привязки')
      return
    }
    commit({ parts: res.parts, pins: res.pins })
    message('Привязано точек в узле: ' + res.count)
  }
  function unbindSelection() {
    if (!p.pins?.length && !p.links?.length) return
    if (single && moveTarget === 'node') {
      let nextPins = p.pins
      let removed = false
      for (const idx of activeNodeList) {
        if (pinAt(nextPins, single.id, idx)) {
          nextPins = unbindPins(nextPins, sel, { part: single.id, index: idx })
          removed = true
        }
      }
      if (removed) {
        commit({ pins: nextPins?.length ? nextPins : undefined })
        message('Привязка разделена')
        return
      }
    }
    const nextPins = unbindPins(p.pins, sel)
    const nextLinks = unbindObjectLinks(p.links, sel)
    commit({
      pins: nextPins.length ? nextPins : undefined,
      links: nextLinks?.length ? nextLinks : undefined,
    })
    message('Привязка разделена')
  }
  function toggleAutoJoint() {
    const rest = (p.joints ?? []).filter((r) => r.ids)
    commit({ joints: hasAutoJoint ? rest : [{ mode: 'auto', gap: 0, caps: false }, ...rest] })
  }
  function continuePath(part: Part) {
    const fromStart = moveTarget === 'node' && active === 0
    const { w, h, t, round, color } = part
    switchTool('pen')
    setProfile({ w, h, t, round, color })
    extend(part)
    setContinueFromStart(fromStart)
  }
  function join() {
    try {
      const path = joinParts(selected)
      const first = selected[0]
      const baseName = first.name.replace(/^(Контур · )+/, '')
      const combined: Part = { ...first, ...path, name: 'Контур · ' + baseName, mirror: undefined }
      const nextParts = p.parts
        .filter((x) => !sel.has(x.id) || x === first)
        .map((x) => (x === first ? combined : x))
      const remap = new Map<string, string>()
      for (const x of selected) if (x.id !== first.id) remap.set(x.id, first.id)
      commit({
        parts: nextParts,
        objects: sanitizeObjectSourceParts(objects, nextParts, remap),
      })
      setSelection(new Set([first.id]))
    } catch (err) {
      message((err as Error).message)
    }
  }
  function setKnot(k: Knot) {
    if (single?.knots) patch({ knots: single.knots.map((item, i) => (i === active ? k : item)) })
  }
  function setSelectedKnotsSmooth(smooth: boolean) {
    if (!single?.knots) return
    patch({
      knots: single.knots.map((item, i) =>
        activeNodeSet.has(i) ? (smooth ? smoothKnot(single, i) : item.cut ? { cut: item.cut } : {}) : item,
      ),
    })
  }
  function patch(changes: Partial<Part>, nextPins?: PinGroup[]) {
    const mapped = p.parts.map((x) => (sel.has(x.id) ? { ...x, ...changes } : x))
    const nextParts = syncAll(mapped, p.parts, nextPins ?? p.pins, sel)
    const nextObjects = p.links?.length
      ? syncObjectLinks(objects, objects, nextParts, p.parts, p.links, new Set(), sel)
      : objects
    commit({
      parts: nextParts,
      ...(nextObjects !== objects ? { objects: nextObjects } : {}),
      ...(nextPins !== undefined ? { pins: nextPins } : {}),
    })
  }
  function patchObjects(changes: Partial<SceneObject>) {
    const mapped = objects.map((o) => (sel.has(o.id) ? { ...o, ...changes } : o))
    const mirrored = syncObjectMirrors(mapped, sel)
    const synced = syncObjectLinks(mirrored, objects, p.parts, p.parts, p.links, sel, new Set())
    commit({ objects: synced })
  }
  function previewRouteDiameter(diameter: number) {
    if (!single?.route) return
    if (!sliderUndoRef.current) sliderUndoRef.current = p
    const prof = routeProfile(single.route, diameter, single.color)
    const mapped = p.parts.map((x) => (sel.has(x.id) ? { ...x, ...prof } : x))
    const synced = syncAll(mapped, p.parts, p.pins, sel)
    if (!synced.every(validPart)) return
    const nextObjects = p.links?.length
      ? syncObjectLinks(objects, objects, synced, p.parts, p.links, new Set(), sel)
      : objects
    save({ ...p, parts: synced, ...(nextObjects !== objects ? { objects: nextObjects } : {}), date: Date.now() })
  }
  function previewObjectParams(nextParams: Record<string, number>) {
    if (!singleObj) return
    if (!sliderUndoRef.current) sliderUndoRef.current = p
    const mapped = objects.map((o) => (sel.has(o.id) ? { ...o, params: nextParams } : o))
    const mirrored = syncObjectMirrors(mapped, sel)
    const synced = syncObjectLinks(mirrored, objects, p.parts, p.parts, p.links, sel, new Set())
    if (!synced.every(validSceneObject) || synced.some(o=>o.type==='chain' && validateObjectParams(o.type,o.params))) return
    save({ ...p, parts: syncLinkedEndpoints(p.parts, synced, p.links), objects: synced.length ? synced : undefined, date: Date.now() })
  }
  function commitSliderUndo() {
    const start = sliderUndoRef.current
    sliderUndoRef.current = null
    if (!start) return
    const nextHist: History = { undo: [...hist.undo, start].slice(-MAX_HISTORY), redo: [] }
    setHist(nextHist)
    persistHistory(nextHist)
  }
  function ungroupSelection() {
    commit({
      parts: p.parts.map((x) => (sel.has(x.id) ? { ...x, group: undefined } : x)),
      objects: objects.map((o) => (sel.has(o.id) ? { ...o, group: undefined } : o)),
    })
  }
  function applyProfile(changes: Partial<Profile>) {
    if (!sel.size && changes.round !== undefined) {
      setProfile({ ...presets.current[Number(changes.round)], color: profile.color })
      return
    }
    if (
      !validProfile({ ...current, ...changes }) ||
      selected.some((x) => !validProfile({ ...x, ...changes }))
    ) {
      message('Стенка должна быть тоньше половины каждой стороны. Размеры должны быть положительными.')
      return
    }
    if (sel.size) {
      if (changes.color && selectedObjs.length) {
        const mappedParts = p.parts.map((x) => (sel.has(x.id) ? { ...x, ...changes } : x))
        const mappedObjs = objects.map((o) => (sel.has(o.id) ? { ...o, color: changes.color! } : o))
        commit({
          parts: syncAll(mappedParts, p.parts, p.pins, sel),
          objects: syncObjectMirrors(mappedObjs, sel),
        })
      } else {
        patch(changes)
      }
    }
    const { w, h, t, round, color } = { ...current, ...changes }
    const next = { w, h, t, round, color }
    presets.current[Number(round)] = next
    setProfile(next)
  }
  function removeNode() {
    if (!single) return false
    if (!single.knots) {
      message('В линии должно быть минимум два узла')
      return true
    }
    const minPts = single.closed ? 3 : 2
    const toRemove = activeNodeList
    if (single.pts.length - toRemove.length < minPts) {
      message(
        single.closed
          ? 'В замкнутом контуре должно быть минимум три узла'
          : 'В контуре должно быть минимум два узла',
      )
      return true
    }
    const removeSet = new Set(toRemove)
    const indexMap = new Map<number, number>()
    let nextIdx = 0
    for (let i = 0; i < single.pts.length; i++) {
      if (!removeSet.has(i)) indexMap.set(i, nextIdx++)
    }
    const peerId = single.mirror?.peer
    const nextPins = (p.pins ?? []).map((g) => ({
      ...g,
      nodes: g.nodes.flatMap((n) => {
        if (n.part !== single.id && n.part !== peerId) return [n]
        const mapped = indexMap.get(n.index)
        return mapped === undefined ? [] : [{ ...n, index: mapped }]
      }),
    }))
    let nextCorners = single.corners
    for (let k = toRemove.length - 1; k >= 0; k--) {
      nextCorners = shiftCornersOnRemove(nextCorners, toRemove[k])
    }
    patch(
      {
        pts: single.pts.filter((_, i) => !removeSet.has(i)),
        knots: single.knots.filter((_, i) => !removeSet.has(i)),
        corners: nextCorners,
      },
      nextPins,
    )
    setNode(Math.max(0, Math.min(toRemove[0] - 1, single.pts.length - toRemove.length - 1)))
    return true
  }
  function remove() {
    if (!sel.size) return
    const toDelete = new Set(sel)
    for (const x of selected) if (x.mirror) toDelete.add(x.mirror.peer)
    for (const o of selectedObjs) if (o.mirror) toDelete.add(o.mirror.peer)
    const nextParts = p.parts.filter((x) => !toDelete.has(x.id))
    commit({
      parts: nextParts,
      objects: sanitizeObjectSourceParts(
        objects.filter((o) => !toDelete.has(o.id)),
        nextParts,
      ),
    })
    reset()
  }
  function copy() {
    if (!sel.size) return
    const map = new Map<string, string>(),
      groups = { ...p.groups }
    const offset = new Vector3(settings.plane === 'YZ' ? 0 : 50, settings.plane === 'YZ' ? 50 : 0, 0)
    const idMap = new Map([...selected.map((x) => [x.id, uid()] as const), ...selectedObjs.map((o) => [o.id, uid()] as const)])
    const mapGroup = (group?: string) => {
      if (!group) return undefined
      if (!map.has(group)) {
        const id = uid()
        map.set(group, id)
        groups[id] = groups[group] + ' · копия'
      }
      return map.get(group)
    }
    const items = transform(selected, sel, offset).map((x) => {
      const group = mapGroup(x.group)
      let mirror = x.mirror
      if (mirror && sel.has(mirror.peer)) {
        const origin: Coord = [...mirror.origin]
        origin[mirror.axis] += offset.getComponent(mirror.axis)
        mirror = { ...mirror, peer: idMap.get(mirror.peer)!, origin }
      } else {
        mirror = undefined
      }
      return { ...x, id: idMap.get(x.id)!, group, name: x.name + ' · копия', mirror }
    })
    const objItems = transformSceneObjects(selectedObjs, sel, offset, new Vector3()).map((o) => {
      const group = mapGroup(o.group)
      let mirror = o.mirror
      if (mirror && sel.has(mirror.peer)) {
        const origin: Coord = [...mirror.origin]
        origin[mirror.axis] += offset.getComponent(mirror.axis)
        mirror = { ...mirror, peer: idMap.get(mirror.peer)!, origin }
      } else {
        mirror = undefined
      }
      const sourcePartIds = o.sourcePartIds?.map((pid) => idMap.get(pid) ?? pid)
      return {
        ...o,
        id: idMap.get(o.id)!,
        group,
        name: o.name + ' · копия',
        mirror,
        ...(sourcePartIds?.length ? { sourcePartIds } : {}),
      }
    })
    const copiedLinks: ObjectLink[] = (p.links ?? [])
      .filter((l) => idMap.has(l.a.id) && idMap.has(l.b.id))
      .map((l) => ({
        id: uid(),
        a: { ...l.a, id: idMap.get(l.a.id)! },
        b: { ...l.b, id: idMap.get(l.b.id)! },
      }))
    commit({
      parts: [...p.parts, ...items],
      objects: [...objects, ...objItems],
      groups,
      ...(copiedLinks.length ? { links: [...(p.links ?? []), ...copiedLinks] } : {}),
    })
    select(new Set([...items.map((x) => x.id), ...objItems.map((o) => o.id)]))
  }
  function makeGroup(name: string) {
    const id = uid()
    commit({
      groups: { ...p.groups, [id]: name },
      parts: p.parts.map((x) => (sel.has(x.id) ? { ...x, group: id } : x)),
      objects: objects.map((o) => (sel.has(o.id) ? { ...o, group: id } : o)),
    })
  }
  function visibility(list: Part[], objList: SceneObject[] = []) {
    const ids = new Set([...list.map((x) => x.id), ...objList.map((o) => o.id)]),
      hidden = list.some((x) => !x.hidden) || objList.some((o) => !o.hidden)
    commit({
      parts: p.parts.map((x) => (ids.has(x.id) ? { ...x, hidden } : x)),
      objects: objects.map((o) => (ids.has(o.id) ? { ...o, hidden } : o)),
    })
    select(new Set([...sel].filter((id) => !ids.has(id))))
  }
  function hideSelected() {
    if (!selected.length && !selectedObjs.length) {
      message('Выберите деталь или объект')
      return
    }
    const ids = new Set([...selected.map((x) => x.id), ...selectedObjs.map((o) => o.id)])
    commit({
      parts: p.parts.map((x) => (ids.has(x.id) ? { ...x, hidden: true } : x)),
      objects: objects.map((o) => (ids.has(o.id) ? { ...o, hidden: true } : o)),
    })
    select(new Set([...sel].filter((id) => !ids.has(id))))
  }
  function showAllElements() {
    if (!p.parts.some((x) => x.hidden) && !objects.some((o) => o.hidden)) return
    commit({
      parts: p.parts.map((x) => (x.hidden ? { ...x, hidden: undefined } : x)),
      objects: objects.map((o) => (o.hidden ? { ...o, hidden: undefined } : o)),
    })
  }
  function buildCornerProject(
    draft: Pick<
      FilletDraft,
      'cleanBase' | 'partId' | 'peerId' | 'atPoint' | 'nodeIndex' | 'cornerId' | 'mode' | 'radius' | 'setback' | 'cutDepth' | 'cutCap'
    >,
  ): Project | null {
    try {
      const base = draft.cleanBase
      let nextParts: Part[]
      let nextPins: PinGroup[] | undefined = base.pins

      const applyCornerOp = (part: Part, idx: number) => {
        if (draft.mode === 'chamfer') {
          const r = chamferCorner(part, idx, draft.setback, draft.cornerId)
          return { path: r.path, up: r.up, addedNodes: r.addedNodes, corners: r.corners, removedNode: true }
        }
        if (draft.mode === 'cut') {
          const r = cutCornerTip(part, idx, draft.cutDepth, draft.cutCap, draft.cornerId)
          return { path: r.path, up: undefined, addedNodes: 0, corners: r.corners, removedNode: false }
        }
        const r = filletCorner(part, idx, draft.radius, draft.cornerId)
        return { path: r.path, up: r.up, addedNodes: r.addedNodes, corners: r.corners, removedNode: true }
      }

      if (draft.peerId) {
        const a = base.parts.find((x) => x.id === draft.partId)
        const b = base.parts.find((x) => x.id === draft.peerId)
        if (!a || !b) return null
        const joinHit = prepareCornerJoin(a, b, draft.atPoint)
        if (!joinHit) return null
        const res = applyCornerOp(joinHit.joined, joinHit.nodeIndex)
        const combined: Part = {
          ...a,
          ...res.path,
          corners: res.corners,
          ...(res.up ? { up: res.up } : {}),
          mirror: undefined,
        }
        const removedMirror = new Set([a.id, b.id])
        nextParts = base.parts
          .filter((x) => x.id !== b.id)
          .map((x) => {
            if (x.id === a.id) return combined
            return x.mirror && removedMirror.has(x.mirror.peer) ? { ...x, mirror: undefined } : x
          })
        if (base.pins?.length) {
          const combinedAnchors = anchorIndices(combined)
          const remapped = base.pins.map((g) => ({
            ...g,
            nodes: g.nodes.flatMap((n) => {
              if (n.part !== a.id && n.part !== b.id) return [n]
              const origPart = n.part === a.id ? a : b
              const origCoord = origPart.pts[n.index]
              if (!origCoord) return []
              const idx = combinedAnchors.find((k) => near(combined.pts[k], origCoord))
              return idx !== undefined ? [{ part: combined.id, index: idx }] : []
            }),
          }))
          const cleaned = sanitizePins(nextParts, remapped)
          nextPins = cleaned.length ? cleaned : undefined
        }
      } else {
        const target = base.parts.find((x) => x.id === draft.partId)
        if (!target) return null
        const res = applyCornerOp(target, draft.nodeIndex)
        const updatedPart: Part = {
          ...target,
          ...res.path,
          corners: res.corners,
          ...(res.up ? { up: res.up } : {}),
        }
        const peerId = target.mirror?.peer
        const shiftedPins = base.pins?.map((g) => ({
          ...g,
          nodes: g.nodes.flatMap((n) => {
            if (n.part !== target.id && n.part !== peerId) return [n]
            if (n.index === draft.nodeIndex) return res.removedNode ? [] : [n]
            if (n.index > draft.nodeIndex) return [{ ...n, index: n.index + res.addedNodes }]
            return [n]
          }),
        }))
        const mapped = base.parts.map((x) => (x.id === target.id ? updatedPart : x))
        nextParts = syncAll(mapped, base.parts, shiftedPins, new Set([target.id]))
        const cleaned = sanitizePins(nextParts, shiftedPins)
        nextPins = cleaned.length ? cleaned : undefined
      }

      if (!nextParts.every(validPart)) return null
      const alive = new Set(nextParts.map((x) => x.id))
      const nextJoints = base.joints?.length
        ? base.joints
            .map((r) => (r.ids ? { ...r, ids: r.ids.filter((id) => alive.has(id)) } : r))
            .filter((r) => !r.ids || r.ids.length >= (r.caps ? 1 : 2))
        : base.joints
      const nextGroups = Object.fromEntries(
        Object.entries(base.groups).filter(
          ([id]) => nextParts.some((t) => t.group === id) || (base.objects ?? []).some((o) => o.group === id),
        ),
      )
      const remap = draft.peerId ? new Map<string, string>([[draft.peerId, draft.partId]]) : undefined
      const nextObjects = base.objects
        ? sanitizeObjectSourceParts(base.objects, nextParts, remap)
        : base.objects
      return {
        ...base,
        parts: nextParts,
        objects: nextObjects,
        pins: nextPins,
        joints: nextJoints,
        groups: nextGroups,
        date: Date.now(),
      }
    } catch {
      return null
    }
  }
  function buildRestoredCornerProject(srcProject: Project, partId: string, cornerId: string) {
    const part = srcProject.parts.find((x) => x.id === partId)
    if (!part) return null
    const restored = restoreCornerOnPart(part, cornerId)
    if (!restored) return null
    const c = restored.corner
    const peerId = part.mirror?.peer
    const shiftedPins = srcProject.pins?.map((g) => ({
      ...g,
      nodes: g.nodes.flatMap((n) => {
        if (n.part !== part.id && n.part !== peerId) return [n]
        if (n.index >= c.start && n.index < c.start + c.count) return c.mode === 'cut' ? [n] : []
        if (n.index >= c.start + c.count) return [{ ...n, index: n.index - restored.removedNodes }]
        return [n]
      }),
    }))
    const mapped = srcProject.parts.map((x) => (x.id === part.id ? restored.part : x))
    const nextParts = syncAll(mapped, srcProject.parts, shiftedPins, new Set([part.id]))
    const cleaned = sanitizePins(nextParts, shiftedPins)
    const cleanProject: Project = {
      ...srcProject,
      parts: nextParts,
      pins: cleaned.length ? cleaned : undefined,
      date: Date.now(),
    }
    return { cleanProject, part: restored.part, nodeIndex: restored.nodeIndex, corner: c }
  }
  function startFillet(target: FilletTarget, initialMode: CornerMode = 'fillet') {
    const canFillet = target.info.maxRadius >= target.info.minRadius
    const canChamfer = Boolean(target.chamferInfo && target.chamferInfo.maxSetback >= target.chamferInfo.minSetback)
    const canCut = Boolean(target.cutInfo && target.cutInfo.maxDepth >= target.cutInfo.minDepth)
    if (initialMode === 'fillet' && !canFillet) {
      message('Стороны угла слишком короткие для скругления')
      return
    }
    if (initialMode === 'chamfer' && !canChamfer) {
      message('Стороны угла слишком короткие для фаски')
      return
    }
    if (initialMode === 'cut' && !canCut) {
      message('Недостаточно длины для обрезки выступа')
      return
    }
    let cleanBase = p
    let cornerId: string = uid()
    let isEditingExisting = false
    if (!target.peerId) {
      const existing = p.parts
        .find((x) => x.id === target.partId)
        ?.corners?.find((c) => target.nodeIndex >= c.start && target.nodeIndex < c.start + c.count)
      if (existing) {
        const res = buildRestoredCornerProject(p, target.partId, existing.id)
        if (res) {
          cleanBase = res.cleanProject
          cornerId = existing.id
          isEditingExisting = true
        }
      }
    }
    const draft: FilletDraft = {
      base: p,
      cleanBase,
      partId: target.partId,
      peerId: target.peerId,
      peerName: target.peerName,
      atPoint: target.atPoint,
      nodeIndex: target.nodeIndex,
      cornerId,
      isEditingExisting,
      mode: initialMode,
      radius: target.info.defaultRadius,
      setback: target.chamferInfo?.defaultSetback ?? 10,
      cutDepth: target.cutInfo?.currentDepth ?? target.cutInfo?.defaultDepth ?? 10,
      cutCap: Boolean(target.cutInfo?.currentCap),
      cornerDeg: target.info.cornerDeg,
      filletInfo: target.info,
      chamferInfo: target.chamferInfo,
      cutInfo: target.cutInfo,
      prevSel: new Set(sel),
      prevNode: active,
    }
    const next = buildCornerProject(draft)
    if (!next) {
      message('Не удалось обработать угол с текущими параметрами')
      return
    }
    sliderUndoRef.current = null
    setFilletDraft(draft)
    select(new Set([draft.partId]))
    setMoveTarget('node')
    setNode(draft.nodeIndex)
    save(next)
  }
  function editExistingCorner(partId: string, cornerId: string) {
    if (filletDraft) {
      if (filletDraft.cornerId === cornerId) return
      const restoredSaved = filletDraft.base
      setFilletDraft(null)
      save({ ...restoredSaved, date: Date.now() })
    }
    const res = buildRestoredCornerProject(p, partId, cornerId)
    if (!res) return
    const info = cornerFilletInfo(res.part, res.nodeIndex)
    if (!info) return
    const chamferInfo = cornerChamferInfo(res.part, res.nodeIndex)
    const cutInfo = res.part.route ? null : cornerTipCutInfo(res.part, res.nodeIndex)
    const c = res.corner
    const draft: FilletDraft = {
      base: p,
      cleanBase: res.cleanProject,
      partId,
      nodeIndex: res.nodeIndex,
      cornerId: c.id,
      isEditingExisting: true,
      mode: c.mode,
      radius: c.mode === 'fillet' ? c.value : info.defaultRadius,
      setback: c.mode === 'chamfer' ? c.value : (chamferInfo?.defaultSetback ?? 10),
      cutDepth: c.mode === 'cut' ? c.value : (cutInfo?.defaultDepth ?? 10),
      cutCap: c.mode === 'cut' ? Boolean(c.cap) : false,
      cornerDeg: info.cornerDeg,
      filletInfo: info,
      chamferInfo,
      cutInfo,
      prevSel: new Set(sel),
      prevNode: active,
    }
    const next = buildCornerProject(draft)
    if (!next) {
      message('Не удалось открыть обработку угла')
      return
    }
    sliderUndoRef.current = null
    setFilletDraft(draft)
    select(new Set([partId]))
    setMoveTarget('node')
    setNode(res.nodeIndex)
    save(next)
  }
  function restoreExistingCorner(partId: string, cornerId: string) {
    const src = filletDraft ? filletDraft.base : p
    const res = buildRestoredCornerProject(src, partId, cornerId)
    if (!res) return
    if (filletDraft) {
      const nextHist: History = { undo: [...hist.undo, src].slice(-MAX_HISTORY), redo: [] }
      setHist(nextHist)
      persistHistory(nextHist)
      setFilletDraft(null)
      save(res.cleanProject)
    } else {
      commit({ parts: res.cleanProject.parts, pins: res.cleanProject.pins })
    }
    select(new Set([partId]))
    setMoveTarget('node')
    setNode(res.nodeIndex)
  }
  function updateCornerDraft(patchDraft: Partial<Pick<FilletDraft, 'mode' | 'radius' | 'setback' | 'cutDepth' | 'cutCap'>>) {
    if (!filletDraft) return
    const candidate: FilletDraft = { ...filletDraft, ...patchDraft }
    if (candidate.mode === 'fillet') {
      if (!Number.isFinite(candidate.radius)) return
      candidate.radius = Math.max(
        candidate.filletInfo.minRadius,
        Math.min(candidate.filletInfo.maxRadius, candidate.radius),
      )
    } else if (candidate.mode === 'chamfer') {
      if (!candidate.chamferInfo || !Number.isFinite(candidate.setback)) return
      candidate.setback = Math.max(
        candidate.chamferInfo.minSetback,
        Math.min(candidate.chamferInfo.maxSetback, candidate.setback),
      )
    } else {
      if (!candidate.cutInfo || !Number.isFinite(candidate.cutDepth)) return
      candidate.cutDepth = Math.max(
        candidate.cutInfo.minDepth,
        Math.min(candidate.cutInfo.maxDepth, candidate.cutDepth),
      )
    }
    const next = buildCornerProject(candidate)
    if (!next) {
      message('Параметр угла вне допустимого диапазона')
      return
    }
    setFilletDraft(candidate)
    save(next)
  }
  function clearCornerCut(target: FilletTarget) {
    if (target.peerId) return
    const part = p.parts.find((x) => x.id === target.partId)
    if (!part?.knots?.[target.nodeIndex]?.cut) return
    const nextKnots = part.knots.map((k, i) => {
      if (i !== target.nodeIndex) return k
      const { cut: _removed, ...rest } = k
      return rest
    })
    commit({
      parts: syncAll(
        p.parts.map((x) => (x.id === part.id ? { ...part, knots: nextKnots } : x)),
        p.parts,
        p.pins,
        new Set([part.id]),
      ),
    })
  }
  function applyFillet() {
    if (!filletDraft) return
    const base = filletDraft.base
    const nextHist: History = { undo: [...hist.undo, base].slice(-MAX_HISTORY), redo: [] }
    setHist(nextHist)
    persistHistory(nextHist)
    setFilletDraft(null)
    save({ ...p, date: Date.now() })
  }
  function cancelFillet(restoreSelection = true) {
    if (!filletDraft) return
    const draft = filletDraft
    setFilletDraft(null)
    save({ ...draft.base, date: Date.now() })
    if (restoreSelection) {
      select(draft.prevSel)
      setNode(draft.prevNode)
    }
  }
  let filletTarget: FilletTarget | null = null
  if (!filletDraft) {
    const buildTarget = (
      part: Part,
      nodeIndex: number,
      info: CornerFilletInfo,
      peer?: { peerId: string; peerName: string; atPoint: Coord; joined: Part },
    ): FilletTarget => {
      const refPart = peer ? peer.joined : part
      return {
        partId: part.id,
        peerId: peer?.peerId,
        peerName: peer?.peerName,
        atPoint: peer?.atPoint,
        nodeIndex,
        info,
        chamferInfo: cornerChamferInfo(refPart, nodeIndex),
        cutInfo: refPart.route ? null : cornerTipCutInfo(refPart, nodeIndex),
      }
    }
    if (single && single.knots) {
      const info = cornerFilletInfo(single, active)
      if (info) {
        filletTarget = buildTarget(single, active, info)
      } else if (!single.closed && (active === 0 || active === single.pts.length - 1)) {
        const peerHit = findEndpointCornerPeer(p.parts, single, active)
        if (peerHit) {
          filletTarget = buildTarget(single, peerHit.nodeIndex, peerHit.info, {
            peerId: peerHit.peer.id,
            peerName: peerHit.peer.name,
            atPoint: single.pts[active],
            joined: peerHit.joined,
          })
        }
      }
    } else if (single && !single.knots) {
      const tryEnd = (endIdx: number): FilletTarget | null => {
        const peerHit = findEndpointCornerPeer(p.parts, single, endIdx)
        if (!peerHit) return null
        return buildTarget(single, peerHit.nodeIndex, peerHit.info, {
          peerId: peerHit.peer.id,
          peerName: peerHit.peer.name,
          atPoint: single.pts[endIdx],
          joined: peerHit.joined,
        })
      }
      if (moveTarget === 'node' && (active === 0 || active === single.pts.length - 1)) {
        filletTarget = tryEnd(active)
      } else if (moveTarget !== 'node') {
        const lastIdx = single.pts.length - 1
        const h0 = tryEnd(0)
        const hLast = tryEnd(lastIdx)
        filletTarget = active === lastIdx && hLast ? hLast : (h0 ?? hLast)
      }
    } else if (selected.length === 2 && !selectedObjs.length) {
      const joinHit = prepareCornerJoin(selected[0], selected[1])
      if (joinHit) {
        filletTarget = buildTarget(selected[0], joinHit.nodeIndex, joinHit.info, {
          peerId: selected[1].id,
          peerName: selected[1].name,
          atPoint: joinHit.joined.pts[joinHit.nodeIndex],
          joined: joinHit.joined,
        })
      }
    }
  }
  function setSelection(ids: Set<string>) {
    if (filletDraft) {
      const base = filletDraft.base
      setFilletDraft(null)
      save({ ...base, date: Date.now() })
    }
    switchTool('select')
    setNode(0)
    setMoveTarget('part')
    setHoveredParam(null)
    setHoveredPartParam(null)
    select(ids)
    if (assemblyOpen && ids.size === 1) {
      const [onlyId] = ids
      if (assemblyPlan.byId.has(onlyId)) {
        setAssemblyProgress((prev) => (prev.currentId === onlyId ? prev : { ...prev, currentId: onlyId }))
      }
    }
    if (window.innerWidth <= 1000) toggleLeft(false)
  }
  function pick(e: React.MouseEvent, list: Part[], objList: SceneObject[] = []) {
    if (measureMode) {
      if (measureMode === 'item') setMeasureItem((list[0] ?? objList[0])?.id)
      return
    }
    const ids = e.shiftKey || e.ctrlKey ? new Set(sel) : emptySets()
    const allIds = [...list.map((x) => x.id), ...objList.map((o) => o.id)]
    const clear = allIds.length > 0 && allIds.every((id) => ids.has(id))
    for (const id of allIds)
      if (clear) ids.delete(id)
      else ids.add(id)
    setSelection(ids)
  }
  function axisSettings(next: Partial<Settings>) {
    const s = { ...settings, ...next }
    if (!(s.step > 0 && s.step <= 1e5 && s.step >= 0.001 && Math.abs(s.height) <= 1e7)) {
      message('Проверьте шаг и высоту сетки')
      return
    }
    configure(s)
    if ('plane' in next || 'height' in next) {
      const a: Coord = [...custom]
      a[normal(s.plane)] = s.height
      setCustom(a)
    }
  }
  const effectiveProfile = useMemo(
    () =>
      tool === 'pen' && pendingRoute
        ? routeProfile(pendingRoute.kind, pendingRoute.diameter, pendingRoute.color)
        : profile,
    [tool, pendingRoute, profile],
  )
  const inspectCuts = useMemo(() => {
    if (!kinematics.enabled || !cad.cuts.size) return cad.cuts
    const cuts = new Map(cad.cuts)
    inspectParts.forEach((part, i) => {
      if (part !== p.parts[i]) cuts.delete(part.id)
    })
    return cuts
  }, [kinematics.enabled, cad.cuts, inspectParts, p.parts])
  const measurementPins = p.measurements ?? EMPTY_MEASUREMENTS
  const activeMeasurement = useMemo<MeasurementPin | undefined>(() => {
    if (measureMode === 'item' && measureItem) return { id: 'preview', kind: 'item', itemId: measureItem }
    if (measureMode === 'points' && measurePoints) {
      return {
        id: 'preview',
        kind: 'points',
        points: measurePoints,
        plane: measurePlane,
        ...(measureOffset !== undefined ? { offset: measureOffset } : {}),
      }
    }
  }, [measureMode, measureItem, measurePoints, measurePlane, measureOffset])
  const matchingMeasurementPin = activeMeasurement?.kind === 'item'
    ? measurementPins.find((pin) => pin.kind === 'item' && pin.itemId === activeMeasurement.itemId)
    : undefined
  const currentReading = useMemo(
    () => activeMeasurement && readMeasurement(activeMeasurement, measurementBounds, p.parts, objects, sceneBoxes, measureViewDir),
    [activeMeasurement, measurementBounds, p.parts, objects, sceneBoxes, measureViewDir],
  )
  const savedReadings = useMemo(
    () => measurementPins.flatMap((pin) => readMeasurement(pin, measurementBounds, p.parts, objects, sceneBoxes, measureViewDir) ?? []),
    [measurementPins, measurementBounds, p.parts, objects, sceneBoxes, measureViewDir],
  )
  const selectedPin = useMemo(
    () => measurementPins.find((pin) => pin.id === selectedMeasurementId),
    [measurementPins, selectedMeasurementId],
  )
  const selectedReading = useMemo(
    () => savedReadings.find((r) => r.id === selectedMeasurementId),
    [savedReadings, selectedMeasurementId],
  )
  const measurementOverlays = useMemo(() => {
    if (!measureMode || assemblyOpen || inspectOpen) return
    const saved = savedReadings.flatMap(({ id, overlay }) =>
      overlay && id !== matchingMeasurementPin?.id ? [{ ...overlay, bounds: undefined }] : [],
    )
    return currentReading?.overlay ? [...saved, currentReading.overlay] : saved
  }, [measureMode, assemblyOpen, inspectOpen, savedReadings, matchingMeasurementPin, currentReading])
  function pinMeasurement() {
    if (!activeMeasurement || !currentReading?.overlay || matchingMeasurementPin) return
    const id = uid()
    commit({ measurements: [...measurementPins, { ...activeMeasurement, id }] })
    setSelectedMeasurementId(id)
    setMeasureOffset(undefined)
    if (activeMeasurement.kind === 'points') viewport.current?.clear()
  }
  function updateSavedMeasurement(id: string, patch: { plane?: MeasurementPlane; offset?: number | undefined }) {
    commit({
      measurements: measurementPins.map((entry) => {
        if (entry.id !== id || entry.kind !== 'points') return entry
        const next: MeasurementPin = { ...entry }
        if (patch.plane !== undefined) next.plane = patch.plane
        if ('offset' in patch) {
          if (patch.offset === undefined) delete next.offset
          else next.offset = patch.offset
        }
        return next
      }),
    })
  }
  function updateMeasurementPlane(next: MeasurementPlane) {
    setMeasureViewDir(viewport.current?.viewDirection())
    if (!activeMeasurement && selectedPin?.kind === 'points') {
      updateSavedMeasurement(selectedPin.id, { plane: next, offset: undefined })
      return
    }
    setMeasurePlane(next)
    setMeasureOffset(undefined)
  }
  function updateMeasurementOffset(next: number | undefined) {
    if (!activeMeasurement && selectedPin?.kind === 'points') {
      updateSavedMeasurement(selectedPin.id, { offset: next })
      return
    }
    setMeasureOffset(next)
  }
  function selectSavedMeasurement(pin: MeasurementPin) {
    setSelectedMeasurementId(pin.id)
    if (!measureMode) {
      closeAssembly()
      closeInspect()
      setPickMode('')
      setMeasureViewDir(viewport.current?.viewDirection())
      setMeasureMode(pin.kind === 'points' ? 'points' : 'item')
      switchTool(pin.kind === 'points' ? 'measure' : 'select')
      toggleRight(true)
    }
    if (pin.kind === 'points') {
      setMeasurePoints(undefined)
      setMeasurePlane(pin.plane ?? 'auto')
      setMeasureOffset(undefined)
    } else {
      setMeasureItem(pin.itemId)
    }
  }
  const state = {
    ...settings,
    cuts: inspectCuts,
    parts: inspectParts,
    objects: inspectObjects,
    selected: sel,
    tool,
    profile: effectiveProfile,
    placing,
    placingTwoPoint,
    symmetry,
    pickMode,
    gizmoSpace,
    moveTarget,
    pins: p.pins ?? EMPTY_PINS,
    links: p.links ?? EMPTY_LINKS,
    constructionPoints: template?.points,
    section,
    assembly: assemblyVisual,
    measurementOverlays,
    measurePlane,
    measureNavigate: measureMode === 'navigate',
    selectedMeasurementId,
    onMeasureItem: measureMode === 'item' ? (id: string) => { setMeasureItem(id); setSelectedMeasurementId(undefined) } : undefined,
    onMeasurePoints: measureMode === 'points'
      ? (pts?: [Coord, Coord]) => {
          setMeasurePoints(pts)
          setMeasureOffset(undefined)
          if (pts) {
            setSelectedMeasurementId(undefined)
            setMeasureViewDir(viewport.current?.viewDirection())
          }
        }
      : undefined,
    onSectionOffset: (offset: number) => setSection((prev) => ({ ...prev, offset })),
    inspectKinematics: inspectOpen && inspectTab === 'kinematics' && kinematics.enabled,
    onWheelBump: (wheelId: string, deltaZ: number, phase: 'start' | 'move' | 'end') => {
      const corner = suspSummary.wheelToCorner.get(wheelId)
      if (!corner) return
      if (phase === 'start') {
        wheelDragBaseRef.current = kinematics[corner]
        setTimelinePlaying(false)
        return
      }
      if (phase === 'move') {
        const val = Math.max(-140, Math.min(180, Math.round(wheelDragBaseRef.current + deltaZ)))
        setKinematics((prev) => {
          const next: KinematicsConfig = { ...prev, [corner]: val }
          if ((corner === 'frontLeft' || corner === 'frontRight') && prev.linkFront) {
            next.frontLeft = val
            next.frontRight = val
          }
          if ((corner === 'rearLeft' || corner === 'rearRight') && (prev.linkRear || !suspSummary.hasRearIndep)) {
            next.rearLeft = val
            next.rearRight = val
          }
          return next
        })
      }
    },
    count,
    continuing,
    continueFromStart,
    node: selectNode,
    active,
    selectedNodes: activeNodeSet,
    activeCornerId: filletDraft?.cornerId,
    onCornerEdit: (partId: string, cornerId: string) => editExistingCorner(partId, cornerId),
    select: setSelection,
    add,
    addObject: (
      pos: Coord,
      snapLink?: { fromNode: string; to: ObjectLinkNode; toLabel: string; toName: string },
    ) => {
      if (placing) addSceneObject(placing, pos, snapLink)
    },
    addByEndpoints,
    edit: (parts: Part[], nextObjects?: SceneObject[], newLinks?: ObjectLink[]) =>
      kinematics.enabled ? message('Для изменения геометрии закройте кинематику') : commit({
        parts,
        ...(nextObjects !== undefined ? { objects: nextObjects } : {}),
        ...(newLinks !== undefined ? { links: newLinks } : {}),
      }),
    message,
    status: setStatus,
    rotation: setRotation,
    coords: setCoords,
    cancel: reset,
    onPlane: (plane: Plane) => configure((prev) => ({ ...prev, plane, height: 0 })),
    onZoomSteps: (move: number, angle: number) => setZoomSteps({ move, angle }),
    hoveredParam,
    hoveredPartParam,
    onSymmetryOrigin: (origin: Coord) => {
      setSymmetry((prev) => ({ ...prev, origin }))
      setPickMode('')
      message('Точка симметрии задана')
    },
    onRefEdge: (name: string) => {
      setRefEdgeName(name)
      setGizmoSpace('ref')
      setPickMode('')
      message('Опорная грань: ' + name)
    },
    onLinkPick: (kind: 'object' | 'part', targetId: string) => {
      const target = objects.find((o) => sel.has(o.id) && o.type !== 'skid_plate')
      const keepPos = pickMode === 'linkObjectKeepPos'
      setPickMode('')
      if (!target) return
      if (target.type === 'chain') {
        const wheel = objects.find(o=>o.id===targetId && (o.type==='sprocket'||o.type==='rear_axle'))
        if (!wheel) return message('Укажите звезду или задний вал')
        const index = moveTarget==='node' ? active : driveTarget(p.links,target.id,centers[0]) ? 1 : 0
        if (driveTarget(p.links,target.id,centers[1-index])?.id===wheel.id) return message('Выберите другую звезду для второго центра')
        const node = centers[index]
        const links = removeObjectNodeLinks(p.links,target.id,node)
        commit({links:addObjectLink(links,{kind:'object',id:target.id,node},sprocketNode(wheel))})
        return
      }
      if (keepPos) {
        const res = snapAndLinkObjects(target, kind, targetId, objects, p.parts, p.links)
        if (!res) {
          message('Не удалось привязать к выбранному элементу')
          return
        }
        let nextLinks = res.links
        if (target.mirror) {
          if (kind === 'object') {
            const toObj = objects.find((x) => x.id === targetId)
            if (toObj?.mirror) {
              nextLinks = addObjectLink(
                nextLinks,
                { kind: 'object', id: target.mirror.peer, node: res.fromLabel },
                { kind: 'object', id: toObj.mirror.peer, node: res.toLabel },
              )
            }
          } else {
            const toPart = p.parts.find((x) => x.id === targetId)
            if (toPart?.mirror) {
              const peerNode = res.toLabel === 'Середина' ? ('mid' as const) : Number(res.toLabel.replace('Узел ', '')) - 1
              nextLinks = addObjectLink(
                nextLinks,
                { kind: 'object', id: target.mirror.peer, node: res.fromLabel },
                { kind: 'part', id: toPart.mirror.peer, node: peerNode },
              )
            }
          }
        }
        commit({ links: nextLinks.length ? nextLinks : undefined })
        message(`Закреплено без сдвига: ${target.name} (${res.fromLabel}) ↔ ${res.targetName} (${res.toLabel})`)
        return
      }
      if (target.type === 'shock' && moveTarget === 'node') {
        const eyeIdx = active === 1 ? 1 : 0
        const eyeLabel = eyeIdx === 0 ? 'Нижн. ухо' : 'Верх. ухо'
        const res = snapAndLinkObjects(target, kind, targetId, objects, p.parts, p.links, eyeLabel)
        if (!res) {
          message('Не удалось привязать ушко к выбранному элементу')
          return
        }
        const [bot0, top0] = shockEndpoints(target)
        const fitted = fitShockToEndpoints(
          target,
          eyeIdx === 0 ? bot0.clone().add(res.delta) : bot0,
          eyeIdx === 1 ? top0.clone().add(res.delta) : top0,
          (1 - eyeIdx) as 0 | 1,
        )
        const moved = objects.map((o) => (o.id === fitted.id ? fitted : o))
        const mirrored = syncObjectMirrors(moved, new Set([fitted.id]))
        let nextLinks = res.links
        if (fitted.mirror) {
          nextLinks = removeObjectNodeLinks(nextLinks, fitted.mirror.peer, eyeLabel)
          if (kind === 'object') {
            const toObj = objects.find((x) => x.id === targetId)
            if (toObj?.mirror) {
              nextLinks = addObjectLink(
                nextLinks,
                { kind: 'object', id: fitted.mirror.peer, node: eyeLabel },
                { kind: 'object', id: toObj.mirror.peer, node: res.toLabel },
              )
            }
          } else {
            const toPart = p.parts.find((x) => x.id === targetId)
            if (toPart?.mirror) {
              const peerNode = res.toLabel === 'Середина' ? ('mid' as const) : Number(res.toLabel.replace('Узел ', '')) - 1
              nextLinks = addObjectLink(
                nextLinks,
                { kind: 'object', id: fitted.mirror.peer, node: eyeLabel },
                { kind: 'part', id: toPart.mirror.peer, node: peerNode },
              )
            }
          }
        }
        commit({ objects: mirrored, links: nextLinks })
        message(`Привязано: ${target.name} (${eyeLabel}) ↔ ${res.targetName} (${res.toLabel})`)
        return
      }
      const res = snapAndLinkObjects(target, kind, targetId, objects, p.parts, p.links)
      if (!res) {
        message('Не удалось привязать к выбранному элементу')
        return
      }
      const nextPos: Coord = [
        target.pos[0] + res.delta.x,
        target.pos[1] + res.delta.y,
        target.pos[2] + res.delta.z,
      ]
      const moved = objects.map((o) => (o.id === target.id ? { ...o, pos: nextPos } : o))
      const mirrored = syncObjectMirrors(moved, new Set([target.id]))
      const synced = syncObjectLinks(
        mirrored,
        objects,
        p.parts,
        p.parts,
        res.links,
        new Set([target.id]),
        new Set(),
      )
      commit({ objects: synced, links: res.links })
      message(`Привязано: ${target.name} (${res.fromLabel}) ↔ ${res.targetName} (${res.toLabel})`)
    },
    onTogglePlatePart: (partId: string) => {
      const target = objects.find((o) => sel.has(o.id) && o.type === 'skid_plate')
      if (!target) return
      const prevIds = target.sourcePartIds ?? []
      const nextIds = prevIds.includes(partId)
        ? prevIds.filter((x) => x !== partId)
        : [...prevIds, partId]
      const nextObj: SceneObject = {
        ...target,
        sourcePartIds: nextIds.length ? nextIds : undefined,
      }
      if (nextObj.sourcePartIds?.length) {
        const fr = resolveSkidPlateFrame(nextObj, p.parts)
        nextObj.pos = fr.origin
        nextObj.rot = fr.rot
      }
      commit({ objects: objects.map((o) => (o.id === target.id ? nextObj : o)) })
      const partName = p.parts.find((pt) => pt.id === partId)?.name ?? ''
      message(
        nextIds.includes(partId)
          ? `Добавлена граница «${partName}» (${nextIds.length})`
          : `Убрана граница «${partName}» (${nextIds.length})`,
      )
    },
    onPickCancel: () => setPickMode(''),
  }
  useLayoutEffect(() => {
    try {
      viewport.current = new View(canvas.current!, state)
    } catch (err) {
      console.error(err)
      setNoGL(true)
    }
    return () => {
      viewport.current?.destroy()
      clearTimeout(timeout.current)
    }
  }, [])
  useLayoutEffect(() => viewport.current?.update(state))
  useLayoutEffect(() => {
    const all = viewport.current?.allMeasurementBounds()
    if (!all) return
    setMeasurementBounds((prev) => (all.map.size || prev.size ? all.map : prev))
    setSceneBoxes((prev) => (all.boxes.length || prev.length ? all.boxes : prev))
  }, [measurementPins, measureMode, measureItem, measurePoints, inspectParts, inspectObjects, inspectCuts])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (modal || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
      const cmd = e.ctrlKey || e.metaKey,
        k = e.code
      if (measureMode) {
        if (k === 'Escape') {
          closeMeasurements()
          e.preventDefault()
        } else if (cmd && k === 'KeyZ') {
          history(e.shiftKey)
          e.preventDefault()
        } else if (cmd && k === 'KeyY') {
          history(true)
          e.preventDefault()
        } else if (!cmd && k === 'KeyF') {
          viewport.current?.frame(true)
          e.preventDefault()
        } else if (!cmd && !e.shiftKey && k === 'KeyH') {
          if (e.altKey) showAllElements()
          else if (sel.size) hideSelected()
          e.preventDefault()
        } else if (!cmd && k === 'KeyJ') {
          if (!e.repeat) axisSettings({ lines: !settings.lines })
          e.preventDefault()
        } else if (!cmd && k === 'KeyS') {
          axisSettings({ snap: !settings.snap })
          e.preventDefault()
        } else if (measureMode === 'points' && !cmd && viewport.current?.key(e)) {
          e.preventDefault()
        }
        return
      }
      if (k === 'Escape' && pickMode) {
        setPickMode('')
        e.preventDefault()
        return
      }
      if (filletDraft) {
        if (e.key === 'Escape') {
          cancelFillet()
          e.preventDefault()
          return
        }
        if (e.key === 'Enter' || e.code === 'NumpadEnter') {
          applyFillet()
          e.preventDefault()
          return
        }
      }
      if (inspectOpen && !modal && !rotation && !cmd) {
        if (
          k === 'Space' &&
          !(e.target instanceof HTMLButtonElement) &&
          !(e.target instanceof HTMLTextAreaElement)
        ) {
          if (!e.repeat) toggleTimelinePlay()
          e.preventDefault()
          return
        }
        if (k === 'ArrowLeft' || k === 'ArrowRight') {
          stepTimeline((k === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 0.05 : 0.01))
          e.preventDefault()
          return
        }
      }
      if (assemblyOpen) {
        if (
          !cmd &&
          k === 'Space' &&
          !(e.target instanceof HTMLButtonElement) &&
          !(e.target instanceof HTMLTextAreaElement)
        ) {
          if (!e.repeat) completeAndAdvanceAssembly()
          e.preventDefault()
          return
        }
        if (!cmd && (k === 'ArrowLeft' || k === 'ArrowRight')) {
          stepAssemblyBy(k === 'ArrowRight' ? 1 : -1)
          e.preventDefault()
          return
        }
        if (!cmd && k === 'KeyF') {
          viewport.current?.frame(true)
          e.preventDefault()
          return
        }
        if (cmd || k !== 'KeyJ') return
      }
      if (!cmd && k === 'KeyJ') {
        if (!e.repeat) axisSettings({ lines: !settings.lines })
        e.preventDefault()
        return
      }
      if (!cmd && !e.shiftKey && k === 'KeyH') {
        if (!e.repeat) {
          if (e.altKey) showAllElements()
          else hideSelected()
        }
        e.preventDefault()
        return
      }
      if (viewport.current?.key(e)) {
        e.preventDefault()
        return
      }
      if (cmd && k === 'KeyZ') history(e.shiftKey)
      else if (cmd && k === 'KeyY') history(true)
      else if (cmd && k === 'KeyA')
        setSelection(new Set([...visible.map((x) => x.id), ...visibleObjects.map((o) => o.id)]))
      else if (cmd && k === 'KeyG') {
        if (sel.size) {
          if (e.shiftKey) ungroupSelection()
          else open('group')
        }
      } else if (cmd) return
      else if (k === 'KeyV') switchTool('select')
      else if (k === 'KeyL') switchTool('line')
      else if (k === 'KeyB') switchTool('curve')
      else if (k === 'KeyP') switchTool('pen')
      else if (k === 'KeyM') switchTool('measure')
      else if (k === 'KeyO' || (k === 'KeyA' && e.shiftKey)) {
        open('addObject')
      } else if (k === 'KeyS') axisSettings({ snap: !settings.snap })
      else if (k === 'KeyF') viewport.current?.frame(true)
      else if (k === 'KeyG' || k === 'KeyR') {
        if (sel.size) viewport.current?.begin(k === 'KeyR')
        else message('Выберите деталь или группу')
      } else if (k === 'KeyD' && e.shiftKey) copy()
      else if (k === 'F2') {
        if (wholeGroup) open('groupName')
        else if (single) open('partName')
        else if (singleObj) open('objectName')
        else return
      } else if (k === 'Delete' || k === 'Backspace') {
        if (single && moveTarget === 'node') removeNode()
        else remove()
      }
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  function row(x: Part) {
    const Icon = x.knots ? PenTool : x.pts.length === 4 ? Spline : Slash
    const peerName = x.mirror ? p.parts.find((t) => t.id === x.mirror!.peer)?.name : undefined
    const routePreset = x.route ? getRoutePreset(x.route) : null
    const infoLabel = routePreset ? `${routePreset.label} Ø${fmt(x.w, 1)}` : spec(x)
    return (
      <div
        key={x.id}
        className={'tree-row ' + (sel.has(x.id) ? 'picked ' : '') + (x.hidden ? 'invisible-part' : '')}
      >
        <button
          className="tree-item"
          onClick={(e) => pick(e, [x])}
          onDoubleClick={() => {
            setSelection(new Set([x.id]))
            open('partName')
          }}
          title={x.name + ' · ' + infoLabel + ' мм (двойной клик — переименовать)'}
        >
          {x.route ? <RouteIcon kind={x.route} style={{ color: x.color }} /> : <Icon style={{ color: x.color }} />}
          <span>{x.name}</span>
        </button>
        {peerName && (
          <span className="sym-badge" title={'Связана симметрией с «' + peerName + '»'}>
            <FlipHorizontal2 />
          </span>
        )}
        <button className="icon" title={x.hidden ? 'Показать' : 'Скрыть'} onClick={() => visibility([x])}>
          {x.hidden ? <EyeOff /> : <Eye />}
        </button>
      </div>
    )
  }
  function objRow(o: SceneObject) {
    const peerName = o.mirror ? objects.find((t) => t.id === o.mirror!.peer)?.name : undefined
    const entry = getCatalogEntry(o.type, o.customId)
    const [sx, sy, sz] = objectSize(o)
    return (
      <div
        key={o.id}
        className={'tree-row ' + (sel.has(o.id) ? 'picked ' : '') + (o.hidden ? 'invisible-part' : '')}
      >
        <button
          className="tree-item"
          onClick={(e) => pick(e, [], [o])}
          onDoubleClick={() => {
            setSelection(new Set([o.id]))
            open('objectName')
          }}
          title={`${o.name} · ${entry.label} (${fmt(sx, 1)}×${fmt(sy, 1)}×${fmt(sz, 1)} мм)`}
        >
          <PrimitiveIcon type={o.type} style={{ color: o.color }} />
          <span>{o.name}</span>
        </button>
        {peerName && (
          <span className="sym-badge" title={'Связана симметрией с «' + peerName + '»'}>
            <FlipHorizontal2 />
          </span>
        )}
        <button
          className="icon"
          title={o.hidden ? 'Показать' : 'Скрыть'}
          onClick={() => visibility([], [o])}
        >
          {o.hidden ? <EyeOff /> : <Eye />}
        </button>
      </div>
    )
  }
  async function exportFile(format: string) {
    setBusy(format)
    setStepProgress(0)
    try {
      await export3d(p, format, cad.cuts, setStepProgress)
      open('')
    } catch (e) {
      message(e instanceof Error ? e.message : 'Ошибка экспорта')
      open('')
    } finally {
      setBusy('')
    }
  }
  const close = () => open('')
  const mcpApiRef = useRef<McpEditorApi | null>(null)
  mcpApiRef.current = {
    getProject: () => p,
    getCadState: () => ({
      warnings: cad.warnings,
      pending: cad.pending,
      progress: cad.progress,
      planCount: cad.plan.count,
      mitres: cad.plan.mitres,
      notches: cad.plan.notches,
      caps: cad.plan.caps,
    }),
    commit: change => flushSync(() => commit(change,true)),
    workspace: (params) => {
      const { selection, symmetry: enabled, mirrorAxis, mirrorOrigin, ...patch } = params
      const next = { ...settings, ...patch }
      if (Math.abs(next.height)>1e7 || next.step<0.001 || next.step>1e5) throw Error('Проверьте высоту и шаг сетки')
      if (selection?.some(id=>!p.parts.some(t=>t.id===id)&&!objects.some(o=>o.id===id))) throw Error('Деталь не найдена')
      const sym = {enabled:enabled??symmetry.enabled,axis:mirrorAxis??symmetry.axis,origin:mirrorOrigin??symmetry.origin}
      if(Object.keys(params).length)flushSync(()=>{
        if(Object.keys(patch).length)axisSettings(patch)
        setSymmetry(sym)
        if(selection)setSelection(new Set(selection))
      })
      return {...next,symmetry:sym,selection:selection??[...sel]}
    },
    exportModel: async format => {
      if(busy||cad.pending)throw Error('Дождитесь завершения расчёта или экспорта')
      setBusy(format)
      setStepProgress(0)
      try { await export3d(p,format,cad.cuts,setStepProgress) }
      finally { setBusy('') }
    },
    fillet: (part,nodeIndex,peerId,radius,opts) => {
      const mode: CornerMode=opts?.mode??'fillet'
      const atPoint=part.pts[nodeIndex]
      const peer=peerId?p.parts.find(t=>t.id===peerId&&t.id!==part.id):undefined
      if(!atPoint || (peerId&&!peer))throw Error('Узел или вторая деталь не найдены')
      const join=peer?prepareCornerJoin(part,peer,atPoint):null
      const existingCorner=!peer?part.corners?.find(c=>nodeIndex>=c.start&&nodeIndex<c.start+c.count):undefined
      const restored=existingCorner?buildRestoredCornerProject(p,part.id,existingCorner.id):null
      const cleanBase=restored?restored.cleanProject:p
      const refPart=peer?join?.joined:(restored?restored.part:part)
      const refIdx=join?.nodeIndex??restored?.nodeIndex??nodeIndex
      const cornerId=existingCorner?.id??uid()
      if(peer&&!refPart)throw Error('Нужен внутренний угол или общий конец двух труб одинакового профиля')

      if(mode==='cut'){
        if(refPart!.route)throw Error('Обрезка выступа доступна только для труб')
        if(opts?.clear){
          if(!part.knots?.[nodeIndex]?.cut)return {applied:false,mode:'cut',id:part.id,cleared:false}
          const nextKnots=part.knots.map((k,i)=>{
            if(i!==nodeIndex)return k
            const {cut:_c,...rest}=k
            return rest
          })
          const nextCorners=part.corners?.filter(c=>!(c.mode==='cut'&&c.start===nodeIndex))
          const mapped=p.parts.map(x=>x.id===part.id?{...part,knots:nextKnots,corners:nextCorners?.length?nextCorners:undefined}:x)
          const nextParts=syncAll(mapped,p.parts,p.pins,new Set([part.id]))
          flushSync(()=>commit({parts:nextParts},true))
          return {applied:true,mode:'cut',id:part.id,cleared:true}
        }
        const info=cornerTipCutInfo(refPart!,refIdx)
        if(!info)throw Error('Нужен внутренний угол или общий конец двух труб одинакового профиля')
        const depth=opts?.depth??opts?.distance??radius
        if(depth===undefined)return {...info,mode:'cut',applied:false}
        if(depth<info.minDepth||depth>info.maxDepth)throw Error('Глубина обрезки вне допустимого диапазона')
        const cap=Boolean(opts?.cap)
        const next=buildCornerProject({
          cleanBase,partId:part.id,nodeIndex:refIdx,peerId,atPoint,cornerId,
          mode:'cut',radius:0,setback:0,cutDepth:depth,cutCap:cap,
        })
        if(!next)throw Error('Не удалось обрезать выступ угла')
        const remap=(n:ObjectLinkNode):ObjectLinkNode=>{
          if(n.kind!=='part'||(n.id!==part.id && n.id!==(peerId??part.mirror?.peer)))return n
          const id=n.id===peerId?part.id:n.id
          if(n.node==='mid')return {...n,id}
          const before=p.parts.find(t=>t.id===n.id)!.pts[Number(n.node)]
          const after=next.parts.find(t=>t.id===id)!
          const index=anchorIndices(after).find(i=>near(after.pts[i],before))
          if(index===undefined)throw Error('Сначала отвяжите узел')
          return {...n,id,node:index}
        }
        next.links=p.links?.map(l=>({...l,a:remap(l.a),b:remap(l.b)}))
        flushSync(()=>commit(next,true))
        return {...info,mode:'cut',applied:true,id:part.id,depth,cap}
      }

      if(mode==='chamfer'){
        const info=cornerChamferInfo(refPart!,refIdx)
        if(!info)throw Error('Нужен внутренний угол или общий конец двух труб одинакового профиля')
        const distance=opts?.distance??radius
        if(distance===undefined)return {...info,mode:'chamfer',applied:false}
        if(distance<info.minSetback||distance>info.maxSetback)throw Error('Отступ фаски вне допустимого диапазона')
        const next=buildCornerProject({
          cleanBase,partId:part.id,nodeIndex:refIdx,peerId,atPoint,cornerId,
          mode:'chamfer',radius:0,setback:distance,cutDepth:0,cutCap:false,
        })
        if(!next)throw Error('Не удалось выполнить фаску угла')
        const remap=(n:ObjectLinkNode):ObjectLinkNode=>{
          if(n.kind!=='part'||(n.id!==part.id && n.id!==(peerId??part.mirror?.peer)))return n
          const id=n.id===peerId?part.id:n.id
          if(n.node==='mid')return {...n,id}
          const before=p.parts.find(t=>t.id===n.id)!.pts[Number(n.node)]
          const after=next.parts.find(t=>t.id===id)!
          const index=anchorIndices(after).find(i=>near(after.pts[i],before))
          if(index===undefined)throw Error('Сначала отвяжите узел фаски')
          return {...n,id,node:index}
        }
        next.links=p.links?.map(l=>({...l,a:remap(l.a),b:remap(l.b)}))
        flushSync(()=>commit(next,true))
        return {...info,mode:'chamfer',applied:true,id:part.id,distance}
      }

      const info=peer?join?.info:cornerFilletInfo(refPart!,refIdx)
      if(!info)throw Error('Нужен внутренний угол или общий конец двух труб одинакового профиля')
      if(radius===undefined)return {...info,applied:false}
      if(radius<info.minRadius||radius>info.maxRadius)throw Error('Радиус вне допустимого диапазона')
      const next=buildCornerProject({
        cleanBase,partId:part.id,nodeIndex:refIdx,peerId,atPoint,cornerId,
        mode:'fillet',radius,setback:0,cutDepth:0,cutCap:false,
      })
      if(!next)throw Error('Не удалось скруглить угол')
      const remap=(n:ObjectLinkNode):ObjectLinkNode=>{
        if(n.kind!=='part'||(n.id!==part.id && n.id!==(peerId??part.mirror?.peer)))return n
        const id=n.id===peerId?part.id:n.id
        if(n.node==='mid')return {...n,id}
        const before=p.parts.find(t=>t.id===n.id)!.pts[Number(n.node)]
        const after=next.parts.find(t=>t.id===id)!
        const index=anchorIndices(after).find(i=>near(after.pts[i],before))
        if(index===undefined)throw Error('Сначала отвяжите узел скругления')
        return {...n,id,node:index}
      }
      next.links=p.links?.map(l=>({...l,a:remap(l.a),b:remap(l.b)}))
      flushSync(()=>commit(next,true))
      return {...info,applied:true,id:part.id,radius}
    },
    inspection: () => {
      const plane=computeSectionPlane(section)
      return {open:inspectOpen,tab:inspectTab,bounds:modelBounds,
        section:{...section,normal:plane.clipNormal.toArray(),origin:plane.origin.toArray()},
        kinematics,summary:{...suspSummary,wheelToCorner:Object.fromEntries(suspSummary.wheelToCorner)},telemetry:kinResult.telemetry,
        timeline:{playing:timelinePlaying,speed:timelineSpeed,track:kinTrack,kinematicsPosition:kinT,
          sectionPosition:activeSecT,kinematicsDuration:KINEMATICS_DURATION_S,sectionDuration:SECTION_DURATION_S,
          kinBookmarks,secBookmarks,markers:kinMarkers}}
    },
    section: ({reset,...patch}) => {
      const next={...(reset?defaultSectionConfig():section),...patch,enabled:patch.enabled??!reset}
      flushSync(()=>{
        setTimelinePlaying(false)
        setInspectOpen(true)
        setInspectTab('section')
        setSection(next)
      })
    },
    timeline: (args) => {
      if(args.close){flushSync(closeInspect);return}
      const mode=args.mode??(args.track?'kinematics':inspectTab)
      if(mode==='section' && args.track)throw Error('Трек доступен только для кинематики')
      const position=args.position??(mode==='section'?activeSecT:kinTRef.current)
      flushSync(()=>{
        setInspectOpen(true)
        setInspectTab(mode)
        if(args.speed!==undefined)setTimelineSpeed(args.speed)
        if(args.track)setKinTrack(args.track)
        if(mode==='section'){
          if(args.position!==undefined)applySectionT(position)
          else {secTRef.current=position;setSection(prev=>({...prev,enabled:true}))}
        }else if(args.position!==undefined||args.track)applyKinematicsT(position,args.track)
        else setKinematics(prev=>({...prev,enabled:true}))
        if(args.bookmark){
          const rounded=Number(position.toFixed(4))
          const update=mode==='section'?setSecBookmarks:setKinBookmarks
          update(prev=>{
            const kept=prev.filter(x=>Math.abs(x-rounded)>0.008)
            return args.bookmark==='add'?[...kept,rounded].sort((a,b)=>a-b):kept
          })
        }
        setTimelinePlaying(args.playing??(mode===inspectTab&&args.position===undefined&&!args.track&&timelinePlaying))
      })
    },
    select: setSelection,
    orient: (view) => viewport.current?.orient(view),
    frame: (focusSelected = true) => viewport.current?.frame(focusSelected),
    screenshot: () => viewport.current?.screenshot() ?? null,
    notify: message,
    undo: () => history(false),
    redo: () => history(true),
    getHistoryState: () => ({ undoCount: hist.undo.length, redoCount: hist.redo.length }),
    getKinematics: () => kinematicsRef.current,
    setKinematics: (patch) => {
      const { openPanel, ...rest } = patch
      const baseCfg = rest.enabled === false ? defaultKinematicsConfig() : kinematicsRef.current
      const next: KinematicsConfig = { ...baseCfg, ...rest }
      kinematicsRef.current = next
      flushSync(() => {
        setTimelinePlaying(false)
        setKinematics(next)
        if (openPanel) {
          setInspectOpen(true)
          setInspectTab('kinematics')
        }
      })
      return next
    },
  }
  useLayoutEffect(() => {
    registerMcpEditor?.({
      getProject: () => mcpApiRef.current!.getProject(),
      workspace: args => mcpApiRef.current!.workspace(args),
      exportModel: format => mcpApiRef.current!.exportModel(format),
      fillet: (...args) => mcpApiRef.current!.fillet(...args),
      inspection: () => mcpApiRef.current!.inspection(),
      section: args => mcpApiRef.current!.section(args),
      timeline: args => mcpApiRef.current!.timeline(args),
      getCadState: () => mcpApiRef.current!.getCadState(),
      commit: (change) => mcpApiRef.current!.commit(change),
      select: (ids) => mcpApiRef.current!.select(ids),
      orient: (view) => mcpApiRef.current!.orient(view),
      frame: (focusSelected) => mcpApiRef.current!.frame(focusSelected),
      screenshot: () => mcpApiRef.current!.screenshot(),
      notify: (text) => mcpApiRef.current!.notify(text),
      undo: () => mcpApiRef.current!.undo(),
      redo: () => mcpApiRef.current!.redo(),
      getHistoryState: () => mcpApiRef.current!.getHistoryState(),
      getKinematics: () => mcpApiRef.current!.getKinematics(),
      setKinematics: (patch) => mcpApiRef.current!.setKinematics(patch),
    })
    return () => registerMcpEditor?.(null)
  }, [registerMcpEditor])
  const renderFilletButton = (target: FilletTarget) => {
    const canFillet = target.info.maxRadius >= target.info.minRadius
    const canChamfer = Boolean(
      target.chamferInfo && target.chamferInfo.maxSetback >= target.chamferInfo.minSetback,
    )
    const canCut = Boolean(target.cutInfo && target.cutInfo.maxDepth >= target.cutInfo.minDepth)
    const hasExistingCut = Boolean(!target.peerId && target.cutInfo?.currentDepth)
    return (
      <>
        <button
          className="btn wide"
          disabled={!canFillet}
          onClick={() => startFillet(target, 'fillet')}
        >
          <Radius />
          Скруглить угол
        </button>
        {(canCut || canChamfer) && (
          <button
            className="btn wide"
            onClick={() => startFillet(target, canCut ? 'cut' : 'chamfer')}
          >
            <Scissors />
            {hasExistingCut ? 'Изменить обрезку угла' : 'Обрезать угол'}
          </button>
        )}
        {hasExistingCut && (
          <button className="btn wide" onClick={() => clearCornerCut(target)}>
            <X />
            Убрать обрезку угла
          </button>
        )}
        {target.peerName && (
          <small className="param-hint">
            Стык с «{target.peerName}» · угол {fmt(target.info.cornerDeg, 1)}°
          </small>
        )}
        {!canFillet && (
          <small className="param-hint">
            Стороны слишком короткие для скругления (нужно R ≥ {fmt(target.info.minRadius, 1)} мм)
          </small>
        )}
      </>
    )
  }
  const Drawing = tool === 'pen' ? PenTool : tool === 'curve' ? Spline : Slash
  return (
    <div className="editor">
      <header className="ed-head flex items-center">
        {!template && (
          <>
            <button className="icon" title="К проектам" onClick={back}>
              <ArrowLeft />
            </button>
            <img src="/mark.svg" alt="" width="31" />
            <button className="project-title" onClick={() => open('name')} title="Переименовать проект">
              <span>{p.name}</span>
              <Pencil />
            </button>
            <span className={'save-status ' + (failed ? 'warning' : '')}>
              {!failed && <Check />}
              {failed ? 'Ошибка сохранения' : 'Локально'}
            </span>
          </>
        )}
        {template && (
          <button
            type="button"
            className={'btn' + (template.showInspector ? ' primary' : '')}
            aria-pressed={template.showInspector}
            onClick={template.toggleInspector}
          >
            Параметры шаблона
          </button>
        )}
        {mcpStatus && mcpStatus.port !== null && (
          <button
            type="button"
            className={'mcp-badge ' + (mcpStatus.connected ? 'online' : 'offline')}
            title="Открыть статус и журнал команд MCP"
            onClick={onOpenMcp}
          >
            <i />
            MCP{mcpLogCount > 0 ? ` · ${mcpLogCount}` : ''}
          </button>
        )}
        <div className="ml-auto flex gap-1 items-center">
          {(assemblyOpen || measureMode) && (
            <button
              type="button"
              className={'icon ' + (left ? 'enabled' : '')}
              title="Список деталей"
              aria-pressed={left}
              onClick={() => toggleLeft(!left)}
            >
              <PanelLeft />
            </button>
          )}
          {!assemblyOpen && (
            <>
              <button
                className="icon history-btn"
                aria-label="Назад"
                disabled={tool === 'pen' ? !penCount : !hist.undo.length}
                title={'Назад (' + hist.undo.length + '/' + MAX_HISTORY + ') · Ctrl Z'}
                onClick={() => (tool === 'pen' ? viewport.current?.undoPen() : history())}
              >
                <Undo2 />
                {tool !== 'pen' && hist.undo.length > 0 && <span>{hist.undo.length}</span>}
              </button>
              <button
                className="icon history-btn"
                aria-label="Вперёд"
                disabled={tool === 'pen' ? !viewport.current?.canRedoPen() : !hist.redo.length}
                title={'Вперёд (' + hist.redo.length + '/' + MAX_HISTORY + ') · Ctrl Y'}
                onClick={() => (tool === 'pen' ? viewport.current?.redoPen() : history(true))}
              >
                <Redo2 />
                {tool !== 'pen' && hist.redo.length > 0 && <span>{hist.redo.length}</span>}
              </button>
              <i />
            </>
          )}
          <button title="Горячие клавиши" className="icon shortcuts" onClick={() => open('keys')}>
            <Keyboard />
          </button>
          <button title="Справка" className="icon" onClick={() => open('help')}>
            <CircleHelp />
          </button>
          {!template && (
            <button type="button" className={'btn' + (measureMode ? ' primary' : '')} aria-label="Замеры" aria-pressed={Boolean(measureMode)} onClick={() => toggleMeasurements()}>
              <Ruler /> <span className="measure-mode-label">Замеры</span>
            </button>
          )}
          <button
            type="button"
            className={'btn' + (assemblyOpen ? ' primary' : '')}
            title="Пошаговая сборка рамы с группировкой и сохранением прогресса"
            aria-label="Сборка шаг за шагом"
            aria-pressed={assemblyOpen}
            onClick={openAssembly}
          >
            <ListChecks />
            Сборка
            {assemblySummary.done > 0 && assemblySummary.total > 0 && (
              <span className="asm-btn-badge">
                {assemblySummary.done}/{assemblySummary.total}
              </span>
            )}
          </button>
          <button
            type="button"
            className={'btn' + (inspectOpen ? ' primary' : '')}
            title="Режим инспекции: сечение и ход подвески"
            aria-label="Инспекция"
            aria-pressed={inspectOpen}
            onClick={openInspect}
          >
            <ScanEye />
            Инспекция
          </button>
          {openReport && <button className="btn" onClick={openReport} title="Отчёт по материалу и резке">
            <FileText />
            Отчёт
          </button>}
          <button className="btn primary" onClick={() => open('export')}>
            <Download />
            Экспорт
          </button>
        </div>
      </header>
      <div className={'toolbar items-center' + (assemblyOpen || measureMode ? '' : ' flex')} hidden={Boolean(assemblyOpen || measureMode)}>
        <button
          className={'icon ' + (left ? 'enabled' : '')}
          title="Дерево деталей"
          onClick={() => {
            toggleLeft(!left)
            if (window.innerWidth <= 760) toggleRight(false)
          }}
        >
          <PanelLeft />
        </button>
        <div className="scrollbar flex items-center">
          <Tools>
            {[MousePointer2, Slash, PenTool, Spline, Ruler].map((Icon, i) => (
              <button
                key={i}
                className={tool === toolKeys[i] ? 'chosen' : ''}
                title={toolNames[i] + ' · ' + ['V', 'L', 'P', 'B', 'M'][i]}
                onClick={() => switchTool(toolKeys[i])}
              >
                <Icon />
                <span>{toolNames[i]}</span>
              </button>
            ))}
            <button
              className={modal === 'addObject' || tool === 'place' ? 'chosen' : ''}
              title="Добавить примитив, объект или магистраль · O"
              onClick={() => open('addObject')}
            >
              <Shapes />
              <span>Добавить</span>
            </button>
          </Tools>
          <Tools>
            <button
              disabled={!sel.size}
              title="Переместить · G"
              onClick={() => viewport.current?.begin(false)}
            >
              <Move />
              <span>Сдвиг</span>
            </button>
            <button
              disabled={!sel.size}
              title="Вращать · R"
              className={rotation ? 'chosen' : ''}
              onClick={() =>
                rotation ? viewport.current?.clear() : viewport.current?.begin(true, -1, undefined, true)
              }
            >
              <Rotate3d />
              <span>Поворот</span>
            </button>
            <button disabled={!sel.size} title="Дублировать · Shift D" onClick={copy}>
              <Copy />
            </button>
            <button disabled={!sel.size} title="Удалить · Delete" onClick={remove}>
              <Trash2 />
            </button>
          </Tools>
          <Tools>
            <button
              className={settings.grid ? 'chosen' : ''}
              title={settings.grid ? 'Скрыть сетку' : 'Показать сетку'}
              aria-label="Сетка"
              aria-pressed={settings.grid}
              onClick={() => axisSettings({ grid: !settings.grid })}
            >
              <Grid2X2 />
              <span>Сетка</span>
            </button>
            <button
              className={settings.lines ? 'chosen' : ''}
              title="Все линии · J"
              aria-label="Все линии"
              aria-pressed={settings.lines}
              onClick={() => axisSettings({ lines: !settings.lines })}
            >
              <Waypoints />
              <span>Все линии</span>
            </button>
            <button
              className={settings.snap ? 'chosen' : ''}
              title="Привязка · S"
              onClick={() => axisSettings({ snap: !settings.snap })}
            >
              <Magnet />
              <span>Привязка</span>
            </button>
            <Num label="Шаг" unit="мм" value={settings.step} set={(step) => axisSettings({ step })} />
            <button
              className={symmetry.enabled ? 'chosen' : ''}
              title="Симметричное построение"
              aria-pressed={symmetry.enabled}
              onClick={() => {
                setPickMode('')
                setSymmetry((prev) => ({ ...prev, enabled: !prev.enabled }))
              }}
            >
              <FlipHorizontal2 />
              <span>Симметрия</span>
            </button>
            <button
              className={hasAutoJoint ? 'chosen' : ''}
              title="Автоматическая подрезка врезок труб"
              aria-pressed={hasAutoJoint}
              onClick={toggleAutoJoint}
            >
              <Scissors />
              <span>Авто-врез</span>
            </button>
            <button
              title="Обработка стыков"
              aria-label="Стыки"
              className={p.joints?.length ? 'enabled' : ''}
              onClick={() => open('joints')}
            >
              <Scissors />
              <span>Стыки</span>
            </button>
          </Tools>
        </div>
        <button
          className={'icon ml-auto ' + (right ? 'enabled' : '')}
          title="Свойства"
          onClick={() => {
            toggleRight(!right)
            if (window.innerWidth <= 760) toggleLeft(false)
          }}
        >
          <PanelRight />
        </button>
      </div>
      <main
        ref={workRef}
        className={'work' + (resizingPanel ? ' is-resizing' : '')}
        style={
          {
            '--tree-w': `${leftWidth}px`,
            '--inspector-w': `${rightWidth}px`,
          } as CSSProperties
        }
      >
        {left && (
          <aside className="tree">
            {assemblyOpen ? (
              <>
                <header>
                  <h2>
                    Сборка{' '}
                    <small>
                      {assemblySummary.done}/{assemblySummary.total}
                    </small>
                  </h2>
                  <button
                    type="button"
                    className="icon"
                    title="Свернуть или раскрыть все группы"
                    aria-label="Свернуть или раскрыть все группы"
                    onClick={() => {
                      const allFolded =
                        assemblyPlan.groups.length > 0 &&
                        assemblyPlan.groups.every((g) => {
                          if (g.isUserGroup) return fold.has(g.key)
                          const sk =
                            g.key === ROUTE_GROUP_KEY
                              ? 'route'
                              : g.key === PRIMITIVE_GROUP_KEY
                                ? 'primitive'
                                : g.key === OBJECT_GROUP_KEY
                                  ? 'object'
                                  : 'ungrouped'
                          return foldSections.has(sk)
                        })
                      if (allFolded) {
                        collapse(new Set())
                        setFoldSections(new Set())
                      } else {
                        const nextFold = new Set(fold)
                        const nextSec = new Set(foldSections)
                        for (const g of assemblyPlan.groups) {
                          if (g.isUserGroup) nextFold.add(g.key)
                          else {
                            const sk =
                              g.key === ROUTE_GROUP_KEY
                                ? 'route'
                                : g.key === PRIMITIVE_GROUP_KEY
                                  ? 'primitive'
                                  : g.key === OBJECT_GROUP_KEY
                                    ? 'object'
                                    : 'ungrouped'
                            nextSec.add(sk)
                          }
                        }
                        collapse(nextFold)
                        setFoldSections(nextSec)
                      }
                    }}
                  >
                    <Layers />
                  </button>
                </header>
                <div className="tree-asm-bar">
                  <progress
                    className="asm-progress"
                    max={assemblySummary.total || 1}
                    value={assemblySummary.done}
                    aria-label="Прогресс сборки в списке деталей"
                  />
                  <span>{assemblyPct}%</span>
                </div>
                <div className="tree-list" ref={treeListRef}>
                  {assemblyPlan.groups.map((grp) => {
                    const secKey =
                      grp.key === ROUTE_GROUP_KEY
                        ? 'route'
                        : grp.key === PRIMITIVE_GROUP_KEY
                          ? 'primitive'
                          : grp.key === OBJECT_GROUP_KEY
                            ? 'object'
                            : grp.key === UNGROUPED_KEY
                              ? 'ungrouped'
                              : ''
                    const isFolded = grp.isUserGroup ? fold.has(grp.key) : foldSections.has(secKey)
                    const grpDone = grp.steps.reduce(
                      (n, s) => n + (assemblyDoneSet.has(s.id) ? 1 : 0),
                      0,
                    )
                    const grpComplete = grpDone === grp.steps.length
                    const isActiveGroup = currentAssemblyStep?.groupKey === grp.key
                    const toggleFoldGroup = () => {
                      if (grp.isUserGroup) {
                        const next = new Set(fold)
                        if (next.has(grp.key)) next.delete(grp.key)
                        else next.add(grp.key)
                        collapse(next)
                      } else {
                        const next = new Set(foldSections)
                        if (next.has(secKey)) next.delete(secKey)
                        else next.add(secKey)
                        setFoldSections(next)
                      }
                    }
                    return (
                      <div
                        className={
                          'branch asm-branch' +
                          (grpComplete ? ' asm-group-done' : '') +
                          (isActiveGroup ? ' asm-group-active' : '')
                        }
                        key={grp.key}
                      >
                        <div className="tree-row asm-group-row">
                          <button
                            type="button"
                            className="icon"
                            title="Свернуть или раскрыть группу"
                            onClick={toggleFoldGroup}
                          >
                            {isFolded ? <ChevronRight /> : <ChevronDown />}
                          </button>
                          <button
                            type="button"
                            className={'asm-check-btn' + (grpComplete ? ' checked' : '')}
                            aria-pressed={grpComplete}
                            aria-label={
                              grpComplete
                                ? `Снять отметку со всей группы «${grp.title}»`
                                : `Отметить всю группу «${grp.title}» как собранную`
                            }
                            title={
                              grpComplete
                                ? 'Снять отметку со всей группы'
                                : 'Отметить всю группу собранной'
                            }
                            onClick={() => toggleAssemblyGroupDone(grp.key)}
                          >
                            {grpComplete && <Check size={11} />}
                          </button>
                          <button
                            type="button"
                            className="tree-item"
                            onClick={() => {
                              const firstTarget =
                                grp.steps.find((s) => !assemblyDoneSet.has(s.id)) ?? grp.steps[0]
                              if (firstTarget) jumpToAssemblyStep(firstTarget.id)
                            }}
                          >
                            {grp.isUserGroup ? <Folder /> : <Layers />}
                            <span>{grp.title}</span>
                            <small className={'asm-grp-count' + (grpComplete ? ' done' : '')}>
                              {grpDone}/{grp.steps.length}
                            </small>
                          </button>
                        </div>
                        {!isFolded && (
                          <div className="leaves">
                            {grp.steps.map((step) => {
                              const isDone = assemblyDoneSet.has(step.id)
                              const isCurrent = currentAssemblyStep?.id === step.id
                              const part = step.part
                              const obj = step.object
                              const Icon = part
                                ? part.knots
                                  ? PenTool
                                  : part.pts.length === 4
                                    ? Spline
                                    : Slash
                                : null
                              return (
                                <div
                                  key={step.id}
                                  className={
                                    'tree-row asm-row' +
                                    (isCurrent ? ' asm-current' : '') +
                                    (isDone ? ' asm-done' : '') +
                                    (sel.has(step.id) ? ' picked' : '')
                                  }
                                >
                                  <button
                                    type="button"
                                    className={'asm-check-btn' + (isDone ? ' checked' : '')}
                                    aria-pressed={isDone}
                                    aria-label={
                                      isDone
                                        ? `Снять отметку: ${step.name}`
                                        : `Отметить собранным: ${step.name}`
                                    }
                                    title={isDone ? 'Снять отметку' : 'Отметить собранным'}
                                    onClick={() => toggleAssemblyStepDone(step.id)}
                                  >
                                    {isDone && <Check size={11} />}
                                  </button>
                                  <button
                                    type="button"
                                    className="tree-item"
                                    onClick={() => jumpToAssemblyStep(step.id)}
                                    title={`Шаг ${step.stepIndex + 1}: ${step.name}`}
                                  >
                                    <em className="asm-step-num">{step.stepIndex + 1}</em>
                                    {part ? (
                                      part.route ? (
                                        <RouteIcon kind={part.route} style={{ color: part.color }} />
                                      ) : (
                                        Icon && <Icon style={{ color: part.color }} />
                                      )
                                    ) : obj ? (
                                      <PrimitiveIcon type={obj.type} style={{ color: obj.color }} />
                                    ) : null}
                                    <span>{step.name}</span>
                                  </button>
                                </div>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    )
                  })}
                  {!assemblyPlan.steps.length && (
                    <div className="empty-tree">
                      <ListChecks />
                      <p>Нет видимых деталей</p>
                    </div>
                  )}
                </div>
                <div className="tree-total">
                  <span>Прогресс сборки</span>
                  <b>
                    {assemblySummary.done} / {assemblySummary.total} ({assemblyPct}%)
                  </b>
                </div>
              </>
            ) : (
              <>
            <div
              className="tree-tabs"
              role="tablist"
              aria-label="Раздел левой панели"
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                  e.preventDefault()
                  const next = leftTab === 'parts' ? 'measurements' : 'parts'
                  setLeftTab(next)
                }
              }}
            >
              <button
                type="button"
                id="left-tab-parts"
                role="tab"
                className="tree-tab"
                aria-selected={leftTab === 'parts'}
                tabIndex={leftTab === 'parts' ? 0 : -1}
                onClick={() => setLeftTab('parts')}
              >
                Детали <small>{p.parts.length + objects.length}</small>
              </button>
              <button
                type="button"
                id="left-tab-measurements"
                role="tab"
                className="tree-tab"
                aria-selected={leftTab === 'measurements'}
                tabIndex={leftTab === 'measurements' ? 0 : -1}
                onClick={() => setLeftTab('measurements')}
              >
                Замеры <small>{savedReadings.length}</small>
              </button>
            </div>
            {leftTab === 'measurements' ? (
              <div
                className="tree-tabpanel"
                role="tabpanel"
                aria-labelledby="left-tab-measurements"
              >
                <header>
                  <h2>
                    Замеры <small>{savedReadings.length}</small>
                  </h2>
                  {!measureMode ? (
                    <button
                      type="button"
                      className="btn tree-measure-toggle"
                      onClick={() => toggleMeasurements()}
                    >
                      <Ruler size={14} /> Включить
                    </button>
                  ) : (
                    savedReadings.length > 0 && (
                      <button
                        type="button"
                        className="icon"
                        title="Удалить все замеры"
                        aria-label="Удалить все замеры"
                        onClick={() => {
                          setSelectedMeasurementId(undefined)
                          commit({ measurements: [] })
                        }}
                      >
                        <Trash2 />
                      </button>
                    )
                  )}
                </header>
                <div className="tree-list tree-measures">
                  {!measureMode && savedReadings.length > 0 && (
                    <p className="tree-measure-note">
                      В обычном режиме замеры скрыты. Нажмите «Включить» или выберите замер, чтобы показать их на 3D-сцене.
                    </p>
                  )}
                  {savedReadings.length === 0 ? (
                    <div className="empty-tree">
                      <Ruler />
                      <p>Нет закреплённых замеров</p>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => {
                          if (!measureMode) toggleMeasurements()
                          changeMeasurementMode('item')
                        }}
                      >
                        Измерить деталь
                      </button>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => {
                          if (!measureMode) toggleMeasurements()
                          changeMeasurementMode('points')
                        }}
                      >
                        Две точки
                      </button>
                    </div>
                  ) : (
                    savedReadings.map((reading) => {
                      const pin = measurementPins.find((item) => item.id === reading.id)
                      const isSelected = reading.id === selectedMeasurementId
                      const planeBadge = reading.plane ? (reading.plane === 'auto' ? '3D' : reading.plane) : 'Бокс'
                      return (
                        <div
                          key={reading.id}
                          className={'measure-saved-item tree-measure-item' + (isSelected ? ' is-selected' : '')}
                        >
                          <div className="measure-saved-heading">
                            <button
                              type="button"
                              className="tree-measure-select"
                              onClick={() => pin && selectSavedMeasurement(pin)}
                            >
                              <span className="measure-plane-badge">{planeBadge}</span>
                              <strong>{reading.name}</strong>
                              {reading.summary && <small className="measure-summary">{reading.summary}</small>}
                            </button>
                            <button
                              type="button"
                              className="icon"
                              aria-label={`Снять замер «${reading.name}»`}
                              onClick={() => {
                                if (selectedMeasurementId === reading.id) setSelectedMeasurementId(undefined)
                                commit({ measurements: measurementPins.filter((entry) => entry.id !== reading.id) })
                              }}
                            >
                              <X size={15} />
                            </button>
                          </div>
                          <MeasurementValues reading={reading} />
                          {!reading.overlay && <small>Деталь скрыта на сцене</small>}
                        </div>
                      )
                    })
                  )}
                </div>
              </div>
            ) : (
              <div
                className="tree-tabpanel"
                role="tabpanel"
                aria-labelledby="left-tab-parts"
              >
            <header>
              <h2>
                Детали <small>{p.parts.length + objects.length}</small>
              </h2>
              <button
                className="icon"
                title="Группировать · Ctrl G"
                disabled={!sel.size}
                onClick={() => open('group')}
              >
                <Group />
              </button>
              <button
                className="icon"
                title="Разгруппировать · Ctrl Shift G"
                disabled={!selected.some((x) => x.group) && !selectedObjs.some((o) => o.group)}
                onClick={ungroupSelection}
              >
                <Ungroup />
              </button>
            </header>
            <div className="tree-list">
              {Object.entries(p.groups).map(([id, name]) => {
                const list = p.parts.filter((x) => x.group === id)
                const objList = objects.filter((o) => o.group === id)
                return (
                  <div className="branch" key={id}>
                    <div className={'tree-row ' + (id === wholeGroup ? 'picked' : '')}>
                      <button
                        className="icon"
                        title="Свернуть или раскрыть"
                        onClick={() => {
                          const s = new Set(fold)
                          if (s.has(id)) s.delete(id)
                          else s.add(id)
                          collapse(s)
                        }}
                      >
                        {fold.has(id) ? <ChevronRight /> : <ChevronDown />}
                      </button>
                      <button className="tree-item" onClick={(e) => pick(e, list, objList)}>
                        <Folder />
                        <span>{name}</span>
                        <small>{list.length + objList.length}</small>
                      </button>
                      <button
                        className="icon"
                        title="Видимость группы"
                        onClick={() => visibility(list, objList)}
                      >
                        {list.every((x) => x.hidden) && objList.every((o) => o.hidden) ? <EyeOff /> : <Eye />}
                      </button>
                    </div>
                    {!fold.has(id) && (
                      <div className="leaves">
                        {list.map(row)}
                        {objList.map(objRow)}
                      </div>
                    )}
                  </div>
                )
              })}
              {p.parts.filter((x) => !x.group && !x.route).map(row)}
              {(() => {
                const routeList = p.parts.filter((x) => !x.group && Boolean(x.route))
                if (!routeList.length) return null
                return (
                  <div className="tree-section" key="route">
                    <div className="tree-section-head">
                      <button
                        className="icon"
                        title="Свернуть или раскрыть"
                        onClick={() => {
                          const s = new Set(foldSections)
                          if (s.has('route')) s.delete('route')
                          else s.add('route')
                          setFoldSections(s)
                        }}
                      >
                        {foldSections.has('route') ? <ChevronRight /> : <ChevronDown />}
                      </button>
                      <button className="tree-section-title" onClick={(e) => pick(e, routeList)}>
                        <span>Магистрали</span>
                        <small>{routeList.length}</small>
                      </button>
                      <button
                        className="icon"
                        title="Добавить в раздел «Магистрали»"
                        onClick={() => {
                          changeAddTab('route')
                          open('addObject')
                        }}
                      >
                        <Plus />
                      </button>
                      <button
                        className="icon"
                        title="Видимость раздела"
                        onClick={() => visibility(routeList)}
                      >
                        {routeList.every((x) => x.hidden) ? <EyeOff /> : <Eye />}
                      </button>
                    </div>
                    {!foldSections.has('route') && (
                      <div className="tree-section-items">{routeList.map(row)}</div>
                    )}
                  </div>
                )
              })()}
              {(
                [
                  ['primitive', 'Примитивы', objects.filter((o) => !o.group && o.category === 'primitive')],
                  ['object', 'Объекты', objects.filter((o) => !o.group && o.category === 'object')],
                  ['custom', 'Свои объекты', objects.filter((o) => !o.group && o.category === 'custom')],
                ] as const
              ).map(([cat, title, list]) =>
                list.length > 0 ? (
                  <div className="tree-section" key={cat}>
                    <div className="tree-section-head">
                      <button
                        className="icon"
                        title="Свернуть или раскрыть"
                        onClick={() => {
                          const s = new Set(foldSections)
                          if (s.has(cat)) s.delete(cat)
                          else s.add(cat)
                          setFoldSections(s)
                        }}
                      >
                        {foldSections.has(cat) ? <ChevronRight /> : <ChevronDown />}
                      </button>
                      <button className="tree-section-title" onClick={(e) => pick(e, [], list)}>
                        <span>{title}</span>
                        <small>{list.length}</small>
                      </button>
                      <button
                        className="icon"
                        title={'Добавить в раздел «' + title + '»'}
                        onClick={() => {
                          changeAddTab(cat)
                          open('addObject')
                        }}
                      >
                        <Plus />
                      </button>
                      <button
                        className="icon"
                        title="Видимость раздела"
                        onClick={() => visibility([], list)}
                      >
                        {list.every((o) => o.hidden) ? <EyeOff /> : <Eye />}
                      </button>
                    </div>
                    {!foldSections.has(cat) && <div className="tree-section-items">{list.map(objRow)}</div>}
                  </div>
                ) : null,
              )}
              {!p.parts.length && !objects.length && (
                <div className="empty-tree">
                  <Box />
                  <p>Пока нет деталей</p>
                  <button className="btn" onClick={() => switchTool('line')}>
                    Добавить линию
                  </button>
                  <button
                    className="btn"
                    onClick={() => {
                      changeAddTab('primitive')
                      open('addObject')
                    }}
                  >
                    Добавить примитив
                  </button>
                  <button
                    className="btn"
                    onClick={() => {
                      changeAddTab('object')
                      open('addObject')
                    }}
                  >
                    Добавить объект
                  </button>
                </div>
              )}
            </div>
            <div className="tree-total">
              <span>{sel.size ? 'Выбрано · ' + sel.size : 'Общая длина'}</span>
              {!selected.length && selectedObjs.length > 0 ? (
                <b>
                  {singleObj
                    ? (() => {
                        const [sx, sy, sz] = objectSize(singleObj, p.parts)
                        return `${fmt(sx, 1)} × ${fmt(sy, 1)} × ${fmt(sz, 1)} мм`
                      })()
                    : selectedObjs.length + ' элем.'}
                </b>
              ) : (
                <b>
                  {fmt(
                    total.reduce((n, x) => n + partLength(x), 0),
                  )}{' '}
                  мм
                </b>
              )}
            </div>
              </div>
            )}
              </>
            )}
            {template?.leftFooter}
          </aside>
        )}
        {left && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Изменить ширину панели деталей"
            aria-valuemin={LEFT_PANEL_MIN}
            aria-valuemax={LEFT_PANEL_MAX}
            aria-valuenow={leftWidth}
            tabIndex={0}
            title="Потяните для изменения ширины · Двойной клик — сбросить"
            className={'panel-resizer panel-resizer-left' + (resizingPanel === 'left' ? ' active' : '')}
            onPointerDown={(e) => startPanelResize('left', e)}
            onDoubleClick={() => setLeftWidth(defaultLeftWidth())}
            onKeyDown={(e) => handleResizerKey('left', e)}
          />
        )}
        <div className={'stage' + (inspectOpen ? ' inspect-active' : '')}>
          <canvas aria-label="Рабочая область 3D" ref={canvas} onContextMenu={(e) => e.preventDefault()} />
          <canvas className="guides" hidden={!settings.lines} aria-hidden="true" />
          <div className="snap-marker" hidden />
          <canvas className="axes" width={180} height={180} aria-hidden="true" />
          <div className="stage-top">
            <div className="view-buttons">
              <button title="Изометрия" onClick={() => viewport.current?.orient('3D')}>
                <Box /> 3D
              </button>
              {planes.map((pl, i) => (
                <button
                  key={pl}
                  className={settings.plane === pl ? 'enabled' : ''}
                  title={['Сверху', 'Спереди', 'Справа'][i]}
                  onClick={() => {
                    axisSettings({ plane: pl, height: 0 })
                    viewport.current?.orient(pl)
                  }}
                >
                  {pl}
                </button>
              ))}
              <button title="Вписать модель · F" onClick={() => viewport.current?.frame(true)}>
                <Focus />
              </button>
              <button
                className={settings.grid ? 'enabled' : ''}
                title={settings.grid ? 'Скрыть сетку' : 'Показать сетку'}
                aria-pressed={settings.grid}
                onClick={() => axisSettings({ grid: !settings.grid })}
              >
                <Grid2X2 />
              </button>
            </div>
            {!assemblyOpen && (
              <Num
                label={axes[normal(settings.plane)]}
                value={settings.height}
                set={(height) => axisSettings({ height })}
                unit="мм"
              />
            )}
          </div>
          {pickMode === 'plateLines' && (
            <div className="symmetry-bar" role="group" aria-label="Выбор границ пластины">
              <span className="bar-label">
                Границы пластины ({singleObj?.sourcePartIds?.length ?? 0})
              </span>
              <button className="on" onClick={() => setPickMode('')}>
                Готово
              </button>
            </div>
          )}
          {(pickMode === 'linkObject' || pickMode === 'linkObjectKeepPos') && singleObj && (
            <div className="symmetry-bar" role="group" aria-label="Привязка объекта к узлу">
              <span className="bar-label">
                {pickMode === 'linkObjectKeepPos'
                  ? `Кликните целевой объект (например, маятник или рычаг), чтобы закрепить «${singleObj.name}» без сдвига`
                  : `Выберите деталь или объект для «${singleObj.name}»`}
              </span>
              <button className="on" onClick={() => setPickMode('')}>
                Отмена
              </button>
            </div>
          )}
          {!assemblyOpen && symmetry.enabled && (
            <div className="symmetry-bar" role="group" aria-label="Настройки симметрии">
              <span className="bar-label">Ось</span>
              <div className="seg">
                {axes.map((ax, i) => (
                  <button
                    key={ax}
                    className={symmetry.axis === i ? 'on' : ''}
                    onClick={() => setSymmetry((prev) => ({ ...prev, axis: i as 0 | 1 | 2 }))}
                  >
                    {ax}
                  </button>
                ))}
              </div>
              <Points
                a={symmetry.origin}
                set={(origin) => setSymmetry((prev) => ({ ...prev, origin }))}
              />
              <button
                className={pickMode === 'symmetry' ? 'on' : ''}
                onClick={() => setPickMode((m) => (m === 'symmetry' ? '' : 'symmetry'))}
              >
                Указать точку
              </button>
              <button onClick={() => setSymmetry((prev) => ({ ...prev, origin: [0, 0, 0] }))}>
                Центр
              </button>
              {sel.size > 0 && <button onClick={mirrorSelection}>Отразить</button>}
            </div>
          )}
          {noGL && <div className="no-gl">Для 3D нужен WebGL 2. Включите аппаратное ускорение браузера.</div>}
          {assemblyOpen && (
            <AssemblyPanel
              plan={assemblyPlan}
              doneSet={assemblyDoneSet}
              currentStep={currentAssemblyStep}
              ghostFuture={assemblyProgress.ghostFuture}
              autoFocus={assemblyProgress.autoFocus}
              reportById={assemblyReportById}
              onClose={closeAssembly}
              onCompleteAndNext={completeAndAdvanceAssembly}
              onToggleStepDone={toggleAssemblyStepDone}
              onToggleGroupDone={toggleAssemblyGroupDone}
              onPrevStep={() => stepAssemblyBy(-1)}
              onNextStep={() => stepAssemblyBy(1)}
              onNextGroup={jumpToNextAssemblyGroup}
              onFocusCurrent={() => {
                if (currentAssemblyStep) {
                  select(new Set([currentAssemblyStep.id]))
                  requestAnimationFrame(() => viewport.current?.frame(true))
                }
              }}
              onToggleGhostFuture={(ghostFuture) =>
                setAssemblyProgress((prev) => ({ ...prev, ghostFuture }))
              }
              onToggleAutoFocus={(autoFocus) =>
                setAssemblyProgress((prev) => ({ ...prev, autoFocus }))
              }
              onResetProgress={resetAssemblyProgress}
            />
          )}
          {inspectOpen && (
            <div className="inspect-panel" role="region" aria-label="Режим инспекции">
              <div className="inspect-head">
                <span className="inspect-title">
                  <ScanEye size={15} />
                  Инспекция CAD
                </span>
                <button
                  type="button"
                  className="icon"
                  aria-label="Закрыть инспекцию"
                  title="Закрыть инспекцию"
                  onClick={closeInspect}
                >
                  <X size={15} />
                </button>
              </div>
              <div className="plate-quick-seg inspect-tabs" role="tablist" aria-label="Инструменты инспекции">
                <button
                  type="button"
                  role="tab"
                  aria-selected={inspectTab === 'section'}
                  className={inspectTab === 'section' ? 'on' : ''}
                  onClick={() => {
                    setTimelinePlaying(false)
                    setInspectTab('section')
                  }}
                >
                  Сечение
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={inspectTab === 'kinematics'}
                  className={inspectTab === 'kinematics' ? 'on' : ''}
                  onClick={() => {
                    setTimelinePlaying(false)
                    setInspectTab('kinematics')
                    setKinematics((prev) => ({ ...prev, enabled: true }))
                  }}
                >
                  Кинематика
                </button>
                <button
                  type="button"
                  disabled
                  title="Расчёт жёсткости и прочности — в следующем обновлении"
                >
                  Жёсткость
                </button>
              </div>

              {inspectTab === 'section' ? (
                <div className="inspect-body">
                  <label className="inspect-check">
                    <input
                      type="checkbox"
                      checked={section.enabled}
                      onChange={(e) => {
                        const checked = e.target.checked
                        if (!checked && inspectTab === 'section') setTimelinePlaying(false)
                        setSection((prev) => ({ ...prev, enabled: checked }))
                      }}
                    />
                    <span>Разрез активен</span>
                  </label>
                  <span className="sub-label">Плоскость среза</span>
                  <div className="plate-quick-seg" role="group" aria-label="Ось сечения">
                    {(
                      [
                        ['X', 'X (YZ)'],
                        ['Y', 'Y (XZ)'],
                        ['Z', 'Z (XY)'],
                      ] as const
                    ).map(([ax, lbl]) => (
                      <button
                        key={ax}
                        type="button"
                        className={section.axis === ax ? 'on' : ''}
                        onClick={() => {
                          if (inspectTab === 'section') setTimelinePlaying(false)
                          secTRef.current = 0.5
                          setSecT(0.5)
                          const idx = ax === 'Y' ? 1 : ax === 'Z' ? 2 : 0
                          setSection((prev) => ({
                            ...prev,
                            enabled: true,
                            axis: ax as SectionAxis,
                            offset: Math.round(modelBounds.center[idx]),
                          }))
                        }}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                  {(() => {
                    const axIdx = section.axis === 'Y' ? 1 : section.axis === 'Z' ? 2 : 0
                    const sMin = modelBounds.min[axIdx]
                    const sMax = modelBounds.max[axIdx]
                    return (
                      <div className="param-field mt-2">
                        <Num
                          label="Расстояние"
                          unit="мм"
                          value={section.offset}
                          set={(offset) => {
                            if (inspectTab === 'section') setTimelinePlaying(false)
                            setSection((prev) => ({ ...prev, enabled: true, offset }))
                          }}
                        />
                        <input
                          type="range"
                          className="param-range"
                          aria-label="Расстояние ползунок"
                          min={sMin}
                          max={sMax}
                          step={5}
                          value={Math.max(sMin, Math.min(sMax, section.offset))}
                          onChange={(e) => {
                            if (inspectTab === 'section') setTimelinePlaying(false)
                            setSection((prev) => ({ ...prev, enabled: true, offset: Number(e.target.value) }))
                          }}
                        />
                      </div>
                    )
                  })()}
                  <div className="param-field">
                    <Num
                      label="Угол 1"
                      unit="°"
                      value={section.angleA}
                      set={(angleA) =>
                        setSection((prev) => ({ ...prev, angleA: Math.max(-85, Math.min(85, angleA)) }))
                      }
                    />
                    <input
                      type="range"
                      className="param-range"
                      aria-label="Угол 1 ползунок"
                      min={-85}
                      max={85}
                      step={1}
                      value={section.angleA}
                      onChange={(e) => setSection((prev) => ({ ...prev, angleA: Number(e.target.value) }))}
                    />
                  </div>
                  <div className="param-field">
                    <Num
                      label="Угол 2"
                      unit="°"
                      value={section.angleB}
                      set={(angleB) =>
                        setSection((prev) => ({ ...prev, angleB: Math.max(-85, Math.min(85, angleB)) }))
                      }
                    />
                    <input
                      type="range"
                      className="param-range"
                      aria-label="Угол 2 ползунок"
                      min={-85}
                      max={85}
                      step={1}
                      value={section.angleB}
                      onChange={(e) => setSection((prev) => ({ ...prev, angleB: Number(e.target.value) }))}
                    />
                  </div>
                  <div className="inspect-two-btn mt-2" role="group" aria-label="Сторона среза">
                    <button
                      type="button"
                      className={!section.flip ? 'on' : ''}
                      onClick={() => setSection((prev) => ({ ...prev, flip: false }))}
                    >
                      Эта сторона
                    </button>
                    <button
                      type="button"
                      className={section.flip ? 'on' : ''}
                      onClick={() => setSection((prev) => ({ ...prev, flip: true }))}
                    >
                      Обратная
                    </button>
                  </div>
                  <label className="inspect-check mt-2">
                    <input
                      type="checkbox"
                      checked={section.showContours}
                      onChange={(e) => setSection((prev) => ({ ...prev, showContours: e.target.checked }))}
                    />
                    <span>Контур среза</span>
                  </label>
                  <label className="inspect-check">
                    <input
                      type="checkbox"
                      checked={section.showPlane}
                      onChange={(e) => setSection((prev) => ({ ...prev, showPlane: e.target.checked }))}
                    />
                    <span>Показать плоскость</span>
                  </label>
                  <div className="inspect-actions mt-2">
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        if (inspectTab === 'section') setTimelinePlaying(false)
                        secTRef.current = 0.5
                        setSecT(0.5)
                        setSection((prev) => ({
                          ...defaultSectionConfig(),
                          enabled: prev.enabled,
                          offset: Math.round(modelBounds.center[0]),
                        }))
                      }}
                    >
                      <RotateCcw size={13} />
                      Сбросить
                    </button>
                    <button type="button" className="btn primary" onClick={closeInspect}>
                      Готово
                    </button>
                  </div>
                </div>
              ) : (
                <div className="inspect-body">
                  <p className="inspect-note">
                    Тяните любое колесо вверх/вниз в 3D или ползунки — геометрия проекта не меняется.
                  </p>
                  {suspSummary.hasFront && (
                    <>
                      <div className="param-field">
                        <Num
                          label="Перед лев."
                          unit="мм"
                          value={kinematics.frontLeft}
                          set={(v) => {
                            setTimelinePlaying(false)
                            const bump = Math.max(-140, Math.min(180, v))
                            setKinematics((prev) => ({
                              ...prev,
                              enabled: true,
                              frontLeft: bump,
                              ...(prev.linkFront ? { frontRight: bump } : {}),
                            }))
                          }}
                        />
                        <input
                          type="range"
                          className="param-range"
                          aria-label="Перед лев. ход"
                          min={-120}
                          max={160}
                          step={2}
                          value={kinematics.frontLeft}
                          onChange={(e) => {
                            setTimelinePlaying(false)
                            const bump = Number(e.target.value)
                            setKinematics((prev) => ({
                              ...prev,
                              enabled: true,
                              frontLeft: bump,
                              ...(prev.linkFront ? { frontRight: bump } : {}),
                            }))
                          }}
                        />
                      </div>
                      <div className="param-field">
                        <Num
                          label="Перед прав."
                          unit="мм"
                          value={kinematics.frontRight}
                          set={(v) => {
                            setTimelinePlaying(false)
                            const bump = Math.max(-140, Math.min(180, v))
                            setKinematics((prev) => ({
                              ...prev,
                              enabled: true,
                              frontRight: bump,
                              ...(prev.linkFront ? { frontLeft: bump } : {}),
                            }))
                          }}
                        />
                        <input
                          type="range"
                          className="param-range"
                          aria-label="Перед прав. ход"
                          min={-120}
                          max={160}
                          step={2}
                          value={kinematics.frontRight}
                          onChange={(e) => {
                            setTimelinePlaying(false)
                            const bump = Number(e.target.value)
                            setKinematics((prev) => ({
                              ...prev,
                              enabled: true,
                              frontRight: bump,
                              ...(prev.linkFront ? { frontLeft: bump } : {}),
                            }))
                          }}
                        />
                      </div>
                      <label className="inspect-check">
                        <input
                          type="checkbox"
                          checked={kinematics.linkFront}
                          onChange={(e) =>
                            setKinematics((prev) => ({
                              ...prev,
                              linkFront: e.target.checked,
                              ...(e.target.checked ? { frontRight: prev.frontLeft } : {}),
                            }))
                          }
                        />
                        <span>Связать переднюю ось</span>
                      </label>
                    </>
                  )}
                  {suspSummary.hasRearIndep ? (
                    <>
                      <div className="param-field mt-2">
                        <Num
                          label="Зад лев."
                          unit="мм"
                          value={kinematics.rearLeft}
                          set={(v) => {
                            setTimelinePlaying(false)
                            const bump = Math.max(-140, Math.min(180, v))
                            setKinematics((prev) => ({
                              ...prev,
                              enabled: true,
                              rearLeft: bump,
                              ...(prev.linkRear ? { rearRight: bump } : {}),
                            }))
                          }}
                        />
                        <input
                          type="range"
                          className="param-range"
                          aria-label="Зад лев. ход"
                          min={-120}
                          max={160}
                          step={2}
                          value={kinematics.rearLeft}
                          onChange={(e) => {
                            setTimelinePlaying(false)
                            const bump = Number(e.target.value)
                            setKinematics((prev) => ({
                              ...prev,
                              enabled: true,
                              rearLeft: bump,
                              ...(prev.linkRear ? { rearRight: bump } : {}),
                            }))
                          }}
                        />
                      </div>
                      <div className="param-field">
                        <Num
                          label="Зад прав."
                          unit="мм"
                          value={kinematics.rearRight}
                          set={(v) => {
                            setTimelinePlaying(false)
                            const bump = Math.max(-140, Math.min(180, v))
                            setKinematics((prev) => ({
                              ...prev,
                              enabled: true,
                              rearRight: bump,
                              ...(prev.linkRear ? { rearLeft: bump } : {}),
                            }))
                          }}
                        />
                        <input
                          type="range"
                          className="param-range"
                          aria-label="Зад прав. ход"
                          min={-120}
                          max={160}
                          step={2}
                          value={kinematics.rearRight}
                          onChange={(e) => {
                            setTimelinePlaying(false)
                            const bump = Number(e.target.value)
                            setKinematics((prev) => ({
                              ...prev,
                              enabled: true,
                              rearRight: bump,
                              ...(prev.linkRear ? { rearLeft: bump } : {}),
                            }))
                          }}
                        />
                      </div>
                      <label className="inspect-check">
                        <input
                          type="checkbox"
                          checked={kinematics.linkRear}
                          onChange={(e) =>
                            setKinematics((prev) => ({
                              ...prev,
                              linkRear: e.target.checked,
                              ...(e.target.checked ? { rearRight: prev.rearLeft } : {}),
                            }))
                          }
                        />
                        <span>Связать заднюю ось</span>
                      </label>
                    </>
                  ) : suspSummary.hasRearSwingarm ? (
                    <div className="param-field mt-2">
                      <Num
                        label="Задний маятник Z"
                        unit="мм"
                        value={kinematics.rearLeft}
                        set={(v) => {
                          setTimelinePlaying(false)
                          const bump = Math.max(-140, Math.min(180, v))
                          setKinematics((prev) => ({ ...prev, enabled: true, rearLeft: bump, rearRight: bump }))
                        }}
                      />
                      <input
                        type="range"
                        className="param-range"
                        aria-label="Задний маятник ход"
                        min={-120}
                        max={160}
                        step={2}
                        value={kinematics.rearLeft}
                        onChange={(e) => {
                          setTimelinePlaying(false)
                          const bump = Number(e.target.value)
                          setKinematics((prev) => ({ ...prev, enabled: true, rearLeft: bump, rearRight: bump }))
                        }}
                      />
                    </div>
                  ) : (
                    <p className="inspect-note mt-2">Задняя ось жёсткая (для хода добавьте маятник или IRS-рычаги).</p>
                  )}

                  <div className="inspect-presets mt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setTimelinePlaying(false)
                        setKinTrack('bump')
                        kinTRef.current = 0.25
                        setKinT(0.25)
                        setKinematics((prev) => ({
                          ...prev,
                          enabled: true,
                          frontLeft: 80,
                          frontRight: 80,
                          rearLeft: 80,
                          rearRight: 80,
                        }))
                      }}
                    >
                      Сжатие
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTimelinePlaying(false)
                        setKinTrack('diagonal')
                        kinTRef.current = 0.25
                        setKinT(0.25)
                        setKinematics((prev) => ({
                          ...prev,
                          enabled: true,
                          frontLeft: 85,
                          frontRight: -45,
                          rearLeft: -45,
                          rearRight: 85,
                        }))
                      }}
                    >
                      Диагоналка
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTimelinePlaying(false)
                        setKinTrack('roll')
                        kinTRef.current = 0.75
                        setKinT(0.75)
                        setKinematics((prev) => ({
                          ...prev,
                          enabled: true,
                          frontLeft: -60,
                          frontRight: 60,
                          rearLeft: -60,
                          rearRight: 60,
                        }))
                      }}
                    >
                      Крен
                    </button>
                    <button
                      type="button"
                      className={timelinePlaying && inspectTab === 'kinematics' ? 'on' : ''}
                      onClick={toggleTimelinePlay}
                    >
                      {timelinePlaying && inspectTab === 'kinematics' ? <Pause size={12} /> : <Play size={12} />}
                      Ход
                    </button>
                  </div>

                  {kinResult.telemetry.length > 0 && (
                    <div className="inspect-telemetry mt-2">
                      {kinResult.telemetry.map((t) => (
                        <div key={t.key} className="inspect-tel-row">
                          <span>
                            {t.label}
                            {t.attachedNames?.length ? (
                              <span
                                style={{
                                  display: 'block',
                                  fontSize: '10px',
                                  opacity: 0.72,
                                  fontWeight: 400,
                                  lineHeight: 1.25,
                                }}
                              >
                                С подвеской: {t.attachedNames.join(', ')}
                              </span>
                            ) : null}
                          </span>
                          <b>
                            {t.armAngleDeg >= 0 ? '+' : ''}{fmt(t.armAngleDeg)}°
                            {t.shockDeltaMm !== undefined && (
                              <> · Аморт: {t.shockDeltaMm >= 0 ? '+' : ''}{fmt(t.shockDeltaMm)} мм</>
                            )}
                          </b>
                          {t.bottomedOut && <em className="inspect-warn">Пробой!</em>}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="inspect-actions mt-2">
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        setTimelinePlaying(false)
                        kinTRef.current = 0
                        setKinT(0)
                        setKinematics((prev) => ({ ...defaultKinematicsConfig(), enabled: true, linkFront: prev.linkFront, linkRear: prev.linkRear }))
                      }}
                    >
                      <RotateCcw size={13} />
                      Сброс 0
                    </button>
                    <button type="button" className="btn primary" onClick={closeInspect}>
                      Готово
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
          {!assemblyOpen && !!p.joints?.length && (
            <button
              className={'joint-state ' + (cad.warnings.length ? 'warning' : '')}
              onClick={() => open('joints')}
            >
              {cad.pending ? (
                <>
                  <LoaderCircle className="animate-spin" />
                  Расчёт стыков · {cad.progress}%
                </>
              ) : cad.warnings.length ? (
                <>
                  <TriangleAlert />
                  Проверьте стыки · {cad.warnings.length}
                </>
              ) : (
                <>
                  <Scissors />
                  Стыки · {cad.plan.count}
                  {cad.plan.caps > 0 ? '　Заглушки · ' + cad.plan.caps : ''}
                </>
              )}
            </button>
          )}
          {note && <div className="toast warning">{note}</div>}
          {rotation ? (
            <div className="rotation-panel" role="group" aria-label="Поворот детали">
              <div className="rotation-row">
                {planes.map((plane) => {
                  const i = normal(plane)
                  return (
                    <button
                      key={plane}
                      title={'Плоскость ' + plane + ' · Ось ' + axes[i]}
                      aria-pressed={rotation.axis === i}
                      onClick={() => viewport.current?.chooseAxis(i)}
                    >
                      <kbd style={{ color: ['#ef7372', '#61cf94', '#73aaff'][i] }}>{axes[i]}</kbd>
                      {plane}
                    </button>
                  )
                })}
                <button
                  aria-pressed={rotation.axis === profileAxis}
                  title="Повернуть сечение каждой трубы · R R"
                  onClick={() => viewport.current?.chooseAxis(profileAxis)}
                >
                  <Rotate3d />
                  Вдоль трубы
                </button>
              </div>
              <div className="rotation-row">
                <label className="number">
                  <input
                    aria-label="Угол поворота"
                    inputMode="decimal"
                    value={rotation.value}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => viewport.current?.rotationInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') viewport.current?.clear()
                      else if (e.key === 'Enter') viewport.current?.finish()
                      else if (
                        ['KeyX', 'KeyY', 'KeyZ', 'KeyR'].includes(e.code) &&
                        !e.ctrlKey &&
                        !e.metaKey
                      ) {
                        e.preventDefault()
                        viewport.current?.chooseAxis(
                          e.code === 'KeyR' ? profileAxis : axes.indexOf(e.code.slice(3)),
                        )
                      }
                    }}
                  />
                  <em>°</em>
                </label>
                <button
                  aria-label="Отменить поворот"
                  title="Отменить · Esc"
                  onClick={() => viewport.current?.clear()}
                >
                  <X />
                </button>
                <button
                  className="btn primary"
                  aria-label="Применить поворот"
                  title="Применить · Enter"
                  onClick={() => viewport.current?.finish()}
                >
                  <Check />
                </button>
              </div>
              <small>
                {rotation.axis === profileAxis && selected.length > 0 && selected.every((p) => p.round)
                  ? 'Круглое сечение выглядит одинаково при любом угле'
                  : (rotation.dragOnly ? 'Тяните мышью в сцене' : 'Двигайте мышью') +
                    ' или введите угол · Enter — применить · Esc — отменить'}
              </small>
            </div>
          ) : (
            <>
              {!assemblyOpen && sel.size > 0 && tool === 'select' && !pickMode && (
                <div className="gizmo-bar" role="group" aria-label="Оси перемещения">
                  <button
                    className={gizmoSpace === 'world' ? 'on' : ''}
                    onClick={() => setGizmoSpace('world')}
                  >
                    Оси XYZ
                  </button>
                  <button
                    className={gizmoSpace === 'local' ? 'on' : ''}
                    onClick={() => setGizmoSpace('local')}
                  >
                    Вдоль грани
                  </button>
                  <button
                    className={gizmoSpace === 'ref' ? 'on' : ''}
                    onClick={() => setPickMode('refEdge')}
                    title="Выбрать другую трубу как направляющую грань"
                  >
                    {gizmoSpace === 'ref' && refEdgeName ? 'Грань: ' + refEdgeName : 'Указать грань'}
                  </button>
                  {single && (
                    <>
                      <i />
                      <button
                        className={moveTarget === 'part' ? 'on' : ''}
                        onClick={() => setMoveTarget('part')}
                      >
                        Деталь
                      </button>
                      <button
                        className={moveTarget === 'node' ? 'on' : ''}
                        onClick={() => setMoveTarget('node')}
                      >
                        Узел
                      </button>
                      {canBindNode && (
                        <button
                          className="pin-btn"
                          title="Привязать все совпадающие точки в этом узле"
                          onClick={bindCurrentNode}
                        >
                          Привязать ({coincident.length})
                        </button>
                      )}
                    </>
                  )}
                  {singleObj && objectHasNodeHandles(singleObj) && (() => {
                    const objHandles = objectNodeHandles(singleObj, p.parts)
                    const activeH = moveTarget === 'node' ? objHandles[Math.max(0, Math.min(active, objHandles.length - 1))] : undefined
                    return (
                      <>
                        <i />
                        <button
                          className={moveTarget === 'part' ? 'on' : ''}
                          onClick={() => selectNode(-1)}
                        >
                          Объект
                        </button>
                        <button
                          className={moveTarget === 'node' ? 'on' : ''}
                          onClick={() => selectNode(Math.max(0, Math.min(active, objHandles.length - 1)), true)}
                          title={activeH?.hint ?? 'Регулировка отдельного узла стрелками без переноса всего объекта'}
                        >
                          {activeH ? 'Узел: ' + activeH.shortLabel : 'Узел'}
                        </button>
                      </>
                    )
                  })()}
                  {hasSelectedPin && (
                    <button
                      className="pin-btn warn"
                      title="Отвязать точку или деталь, чтобы двигать её отдельно"
                      onClick={unbindSelection}
                    >
                      Разделить привязку
                    </button>
                  )}
                </div>
              )}
              {!inspectOpen && (
                <div className="hint">
                  {pickMode === 'symmetry'
                    ? 'Щёлкните точку относительности симметрии · Esc — отмена'
                    : pickMode === 'refEdge'
                      ? 'Щёлкните по трубе для выбора грани перемещения · Esc — отмена'
                      : pickMode === 'plateLines'
                        ? 'Щёлкните линии или контуры рамы для заполнения пластиной · ПКМ / Esc — готово'
                        : pickMode === 'linkObject'
                          ? 'Щёлкните целевой объект или линию рамы для магнитной привязки · ПКМ / Esc — отмена'
                          : pickMode === 'linkObjectKeepPos'
                            ? 'Щёлкните целевой объект для закрепления без сдвига · ПКМ / Esc — отмена'
                            : status ||
                        (tool === 'pen'
                          ? pendingRoute
                            ? 'Трасса «' + pendingRoute.name + '» · Щёлкайте точки · Enter — готово · Esc — отмена'
                            : 'Щелчок — угол · Потяните для изгиба'
                          : tool === 'place' && placing
                            ? 'Поставить «' + placing.name + '» · Щёлкните в сцене · Esc — отмена'
                            : tool !== 'select'
                              ? 'Укажите начало'
                              : settings.lines && !sel.size
                                ? settings.snap
                                  ? 'Белые точки — узлы · Зелёные — общие узлы · Shift — без привязки'
                                  : 'Привязка выключена · S — включить'
                                : assemblyOpen && currentAssemblyStep
                                  ? `Сборка · Шаг ${currentAssemblyStep.stepIndex + 1}/${assemblySummary.total}: «${currentAssemblyStep.name}» · Пробел — отметить и далее · ←/→ — шаги`
                                  : sel.size
                                    ? 'G — сдвиг · R — поворот · Shift — мультивыбор'
                                    : p.parts.length || objects.length
                                      ? 'ПКМ — орбита · СКМ — панорама · F — вписать'
                                      : 'Начните с инструмента «Линия», «Безье» или «Добавить»')}
                  {tool === 'pen' && penCount > 0 && (
                    <>
                      <button
                        title="Убрать последний узел · Backspace"
                        onClick={() => viewport.current?.undoPen()}
                      >
                        <Undo2 />
                      </button>
                      <button
                        className="pen-finish"
                        disabled={penCount < 2}
                        onClick={() => viewport.current?.finishPen()}
                      >
                        Готово ↵
                      </button>
                    </>
                  )}
                  {tool !== 'select' && (
                    <button title="Отменить · Esc" onClick={reset}>
                      <X />
                    </button>
                  )}
                </div>
              )}
              {inspectOpen && (
                <InspectTimeline
                  mode={inspectTab}
                  t={inspectTab === 'section' ? activeSecT : kinT}
                  playing={timelinePlaying}
                  speed={timelineSpeed}
                  section={section}
                  sectionBounds={{ min: secMin, max: secMax }}
                  kinTrack={kinTrack}
                  kinTelemetry={kinResult.telemetry}
                  kinMarkers={kinMarkers}
                  bookmarks={inspectTab === 'section' ? secBookmarks : kinBookmarks}
                  onTogglePlay={toggleTimelinePlay}
                  onScrub={scrubTimeline}
                  onStep={stepTimeline}
                  onResetStart={resetTimelineStart}
                  onSpeedChange={setTimelineSpeed}
                  onKinTrackChange={(track) => {
                    setKinTrack(track)
                    applyKinematicsT(kinTRef.current, track)
                  }}
                  onToggleBookmark={toggleTimelineBookmark}
                  onRemoveBookmark={removeTimelineBookmark}
                />
              )}
            </>
          )}
        </div>
        {(right || measureMode) && !assemblyOpen && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Изменить ширину панели свойств"
            aria-valuemin={RIGHT_PANEL_MIN}
            aria-valuemax={RIGHT_PANEL_MAX}
            aria-valuenow={rightWidth}
            tabIndex={0}
            title="Потяните для изменения ширины · Двойной клик — сбросить"
            className={'panel-resizer panel-resizer-right' + (resizingPanel === 'right' ? ' active' : '')}
            onPointerDown={(e) => startPanelResize('right', e)}
            onDoubleClick={() => setRightWidth(defaultRightWidth())}
            onKeyDown={(e) => handleResizerKey('right', e)}
          />
        )}
        {(right || measureMode) && !assemblyOpen && (
          <aside className="inspector">
            {measureMode ? (
              <MeasurementsPanel
                mode={measureMode}
                changeMode={changeMeasurementMode}
                plane={measurePlane}
                changePlane={updateMeasurementPlane}
                offset={
                  activeMeasurement?.kind === 'points'
                    ? measureOffset
                    : selectedPin?.kind === 'points'
                      ? selectedPin.offset
                      : undefined
                }
                changeOffset={updateMeasurementOffset}
                current={currentReading}
                selected={selectedReading}
                saved={savedReadings}
                showSaved={!left}
                canPin={Boolean(currentReading?.overlay && !matchingMeasurementPin)}
                pin={pinMeasurement}
                remove={(id) => {
                  if (selectedMeasurementId === id) setSelectedMeasurementId(undefined)
                  commit({ measurements: measurementPins.filter((entry) => entry.id !== id) })
                }}
                close={closeMeasurements}
                onOpenLeftList={() => {
                  toggleLeft(true)
                  setLeftTab('measurements')
                }}
              />
            ) : template?.showInspector ? template.inspector : <>
            <header>
              <h2>
                {tool === 'pen'
                  ? 'Перо'
                  : tool === 'measure'
                    ? 'Замер'
                    : tool === 'place'
                      ? 'Размещение'
                      : sel.size
                        ? 'Свойства'
                        : 'Новая деталь'}
              </h2>
              <span>мм</span>
            </header>
            {tool === 'measure' ? (
              <section>
                <h3>Расстояние между точками</h3>
                <p>
                  Щёлкните по двум концам деталей или точкам сетки. Расстояние и разности координат появятся
                  внизу.
                </p>
                <button className="btn wide" onClick={reset}>
                  Завершить замер
                </button>
              </section>
            ) : tool === 'place' && placing ? (
              <>
                <section className="ins-name">
                  <div className="obj-head">
                    <span className={'cat-badge' + (placing.category === 'object' || placing.category === 'custom' ? ' is-object' : '')}>
                      {placing.category === 'primitive' ? 'Примитив' : placing.category === 'custom' ? 'Свой объект' : 'Объект'}
                    </span>
                    <strong>{placing.name}</strong>
                  </div>
                  <p>{getCatalogEntry(placing.type, placing.customId).label}</p>
                </section>
                <section>
                  <h3>Координаты точки</h3>
                  <Points a={custom} set={setCustom} />
                  <button className="btn wide primary" onClick={() => viewport.current?.place(custom)}>
                    <Shapes />
                    Поставить точку
                  </button>
                  <button className="btn wide" onClick={reset}>
                    <X />
                    Отменить
                  </button>
                  <p>Щёлкните в 3D-сцене для размещения элемента или введите точные координаты.</p>
                </section>
              </>
            ) : singleObj ? (
              (() => {
                const entry = getCatalogEntry(singleObj.type, singleObj.customId)
                const normParams = normalizeObjectParams(singleObj.type, singleObj.params, singleObj.customId)
                const instanceParams = singleObj.type === 'custom' ? singleObj.params : normParams
                const [sx, sy, sz] = objectSize(singleObj, p.parts)
                const plateFrame = singleObj.type === 'skid_plate' ? resolveSkidPlateFrame(singleObj, p.parts) : null
                const isLinkedPlate = singleObj.type === 'skid_plate' && Boolean(singleObj.sourcePartIds?.length)
                const curOpacity = singleObj.opacity ?? 1
                const chainMates = centers.map(label => objects.find(o=>o.id===driveTarget(p.links,singleObj.id,label)?.id))
                const shaft = objects.find(o=> (o.type==='gearbox'||o.type==='engine') &&
                  p.links?.some(({a,b}) => (a.id===singleObj.id&&b.id===o.id)||(b.id===singleObj.id&&a.id===o.id)))
                const bindDrive = (node:string,id:string) => {
                  const chain = singleObj.type==='chain'
                  const links = (p.links??[]).filter(({a,b})=>{
                    const [me,other] = a.id===singleObj.id ? [a,b] : [b,a]
                    if (me.id!==singleObj.id || me.node!==node) return true
                    return !chain && objects.some(o=>o.id===other.id&&o.type==='chain')
                  })
                  const peer = objects.find(o=>o.id===id)
                  if (!peer) return commit({links})
                  const to:ObjectLinkNode = chain ? sprocketNode(peer)
                    : {kind:'object',id,node:peer.type==='engine'?'Вал':'Посадка звезды'}
                  commit({links:addObjectLink(links,{kind:'object',id:singleObj.id,node},to)})
                }
                const updatePlateLinks = (nextIds: string[]) => {
                  const cleanIds = nextIds.filter((id) => p.parts.some((pt) => pt.id === id && !pt.route))
                  const nextObj: SceneObject = {
                    ...singleObj,
                    sourcePartIds: cleanIds.length ? cleanIds : undefined,
                  }
                  if (cleanIds.length) {
                    const fr = resolveSkidPlateFrame(nextObj, p.parts)
                    patchObjects({ sourcePartIds: nextObj.sourcePartIds, pos: fr.origin, rot: fr.rot })
                  } else {
                    patchObjects({ sourcePartIds: undefined })
                  }
                }
                const rotateAxis90 = (axisIdx: 0 | 1 | 2) => {
                  const axisVec = new Vector3().setComponent(axisIdx, 1)
                  const rotated = transformSceneObjects(
                    [singleObj],
                    new Set([singleObj.id]),
                    new Vector3(),
                    new Vector3(...singleObj.pos),
                    axisVec,
                    90,
                  )[0]
                  patchObjects({ rot: rotated.rot })
                }
                return (
                  <>
                    <section className="ins-name">
                      <div className="obj-meta-row">
                        <span className={'cat-badge' + (singleObj.category === 'object' || singleObj.category === 'custom' ? ' is-object' : '')}>
                          {singleObj.category === 'primitive' ? 'Примитив' : singleObj.category === 'custom' ? 'Свой объект' : 'Объект'}
                        </span>
                        <span className="obj-type-label">{entry.label}</span>
                      </div>
                      <button onClick={() => open('objectName')}>
                        <span>{singleObj.name}</span>
                        <Pencil />
                      </button>
                      <div className="obj-size-line">
                        <span>Габариты:</span>
                        <b>
                          {fmt(sx, 1)} × {fmt(sy, 1)} × {fmt(sz, 1)} мм
                        </b>
                      </div>
                      {singleObj.type === 'custom' && singleObj.customId && (
                        <button
                          type="button"
                          className="btn wide mt-2"
                          title="Изменить шаблон в конструкторе объектов (обновится во всех проектах)"
                          onClick={() => onOpenCustomBuilder(singleObj.customId)}
                        >
                          <Blocks size={16} />
                          Редактировать шаблон
                        </button>
                      )}
                      {singleObj.mirror && (
                        <div className="sym-link-box">
                          <span>
                            Симметрия ({axes[singleObj.mirror.axis]}): {objMirrorPeer?.name ?? ''}
                          </span>
                          <button className="btn wide" onClick={unlinkSymmetry}>
                            <FlipHorizontal2 />
                            Отвязать симметрию
                          </button>
                        </div>
                      )}
                    </section>
                    {singleObj.type === 'skid_plate' && (
                      <section>
                        <h3>Границы по линиям</h3>
                        {singleObj.sourcePartIds?.length ? (
                          <div className="linked-parts-chips">
                            {singleObj.sourcePartIds.map((pid) => {
                              const linkedPart = p.parts.find((pt) => pt.id === pid)
                              return (
                                <span key={pid} className="linked-part-chip">
                                  <span>{linkedPart?.name ?? pid}</span>
                                  <button
                                    type="button"
                                    title="Убрать границу"
                                    aria-label={'Убрать границу ' + (linkedPart?.name ?? pid)}
                                    onClick={() =>
                                      updatePlateLinks(singleObj.sourcePartIds!.filter((id) => id !== pid))
                                    }
                                  >
                                    <X size={12} />
                                  </button>
                                </span>
                              )
                            })}
                          </div>
                        ) : (
                          <p>Линии не привязаны — пластина использует ширину X и длину Y.</p>
                        )}
                        <button
                          type="button"
                          className={'btn wide' + (pickMode === 'plateLines' ? ' primary' : '')}
                          onClick={() => setPickMode(pickMode === 'plateLines' ? '' : 'plateLines')}
                        >
                          <Link2 />
                          {pickMode === 'plateLines' ? 'Завершить выбор линий' : 'Указать линии на сцене'}
                        </button>
                        <select
                          className="field route-kind-select mt-2"
                          aria-label="Добавить линию или контур"
                          value=""
                          onChange={(e) => {
                            const id = e.target.value
                            if (!id) return
                            const prev = singleObj.sourcePartIds ?? []
                            if (!prev.includes(id)) updatePlateLinks([...prev, id])
                          }}
                        >
                          <option value="">+ Добавить линию / контур</option>
                          {p.parts
                            .filter((pt) => !pt.route && !(singleObj.sourcePartIds ?? []).includes(pt.id))
                            .map((pt) => (
                              <option key={pt.id} value={pt.id}>
                                {pt.name}
                                {pt.closed ? ' (замкн.)' : ''}
                              </option>
                            ))}
                        </select>
                        {isLinkedPlate && plateFrame && (
                          <button
                            type="button"
                            className="btn wide mt-2"
                            onClick={() => {
                              patchObjects({
                                sourcePartIds: undefined,
                                pos: plateFrame.origin,
                                rot: plateFrame.rot,
                                params: {
                                  ...normParams,
                                  w: Math.max(20, Math.round(plateFrame.size[0])),
                                  d: Math.max(20, Math.round(plateFrame.size[1])),
                                },
                              })
                              if (pickMode === 'plateLines') setPickMode('')
                            }}
                          >
                            <Unlink />
                            Отвязать линии
                          </button>
                        )}
                      </section>
                    )}
                    <section>
                      {singleObj.type==='sprocket' && (
                        <div className="drive-panel">
                          <h3>Посадка на вал</h3>
                          <select className="field route-kind-select" aria-label="Вал для звезды"
                            value={shaft?.id??''} onChange={e=>bindDrive('Центр',e.target.value)}>
                            <option value="">Свободная звезда</option>
                            {objects.filter(o=>o.type==='gearbox'||o.type==='engine').map(o=>(
                              <option key={o.id} value={o.id}>{o.name} · {o.type==='gearbox'?'выход':'вал'}</option>
                            ))}
                          </select>
                          <p>Делительный Ø {fmt(pitchDiameter(normParams.teeth,normParams.pitch))} мм · Наружный Ø {fmt(outerFactor(normParams.teeth)*normParams.pitch)} мм</p>
                          {shaft && shaft.params.shaftDiameter!==normParams.boreDiameter &&
                            <small className="drive-warning">Вал Ø {fmt(shaft.params.shaftDiameter)} мм. Проверьте посадочный диаметр.</small>}
                        </div>
                      )}
                      {singleObj.type==='chain' && (() => {
                        const path=chainPath(normParams)
                        const points=chainEnds(singleObj)
                        const {evenLinks}=path
                        const coupled=chainMates[0]&&chainMates[1]
                        const direction=points[1].clone().sub(points[0])
                        const skew=chainMates.some(o=>o && Math.abs(objectBasis(o)[1].dot(direction))>0.1)
                        const clash=chainMates.some(o=>o && (o.params.sprocketThickness??o.params.thickness)>=normParams.innerWidth)
                        return <div className="drive-panel">
                          <h3>Центры звёзд</h3>
                          <div className="plate-quick-seg">
                            {['Вся цепь',...centers].map((label,i)=>(
                              <button type="button" className={(i===0?moveTarget!=='node':moveTarget==='node'&&active===i-1)?'on':''}
                                key={label} onClick={()=>selectNode(i-1)}>{label}</button>
                            ))}
                          </div>
                          {centers.map((label,i)=>(
                            <div key={label} className="drive-mate">
                              <span className="sub-label">{label} · Ø {fmt(i?normParams.diameterB:normParams.diameterA)} мм</span>
                              <select className="field route-kind-select" aria-label={'Привязка · '+label}
                                value={chainMates[i]?.id??''} onChange={e=>bindDrive(label,e.target.value)}>
                                <option value="">Свободный центр</option>
                                {objects.filter(o=>(o.type==='sprocket'||o.type==='rear_axle')&&o.id!==chainMates[1-i]?.id).map(o=>(
                                  <option key={o.id} value={o.id}>{o.name} · {o.params.teeth??o.params.sprocketTeeth}T</option>
                                ))}
                              </select>
                              {!chainMates[i] && <div role="group" aria-label={label}><Points a={xyz(points[i])} set={coord=>{
                                points[i]=vec(coord)
                                patchObjects(fitChain(singleObj,points[0],points[1]))
                              }}/></div>}
                            </div>
                          ))}
                          <button type="button" className="btn wide" onClick={()=>{
                            const {id:_id,pos:_pos,...draft}=singleObj
                            switchTool('place')
                            setRepositionId(singleObj.id)
                            setPlacing(draft)
                            setPlacingTwoPoint(true)
                          }}><Crosshair/>По двум звёздам</button>
                          <div className="drive-stats">
                            <span>Межосевое <b>{fmt(normParams.centerDistance)} мм</b></span>
                            <span>Без провиса <b>{fmt(path.minimum)} мм</b></span>
                            <span>По контуру <b>{fmt(path.length)} мм</b></span>
                            <span>Звеньев ≈ <b>{path.count}</b></span>
                            {coupled && <span>Передаточное число <b>{fmt((chainMates[1]!.params.teeth??chainMates[1]!.params.sprocketTeeth)/(chainMates[0]!.params.teeth??chainMates[0]!.params.sprocketTeeth),1)}</b></span>}
                          </div>
                          <button type="button" className="btn wide" onClick={()=>patchObjects({params:{...normParams,length:normParams.length?0:evenLinks*normParams.pitch}})}>
                            {normParams.length ? 'Вернуть автоподбор длины' : <>Задать {evenLinks} зв. · {fmt(evenLinks*normParams.pitch)} мм</>}
                          </button>
                          {normParams.length>0 && normParams.length<path.minimum-0.01 && <small className="drive-warning">Не хватает {fmt(path.minimum-normParams.length)} мм. Показана натянутая цепь.</small>}
                          {path.target>path.length+0.01 && <small className="drive-warning">Превышен предел провисания. Уменьшите длину.</small>}
                          {skew && <small className="drive-warning">Звёзды смещены друг относительно друга. Совместите плоскости венцов.</small>}
                          {clash && <small className="drive-warning">Венец шире зазора между пластинами.</small>}
                          {chainMates.some(o=>o&&Math.abs(wheelPitch(o)-normParams.pitch)>0.01) && <small className="drive-warning">Шаг звёзд различается. Проверьте диаметры и число зубьев.</small>}
                        </div>
                      })()}
                      <h3>Параметры</h3>
                      {singleObj.type === 'skid_plate' && (
                        <>
                          <div className="plate-quick-seg" role="group" aria-label="Посадка относительно труб">
                            {[
                              [-1, 'Снизу труб'],
                              [0, 'По осям'],
                              [1, 'Сверху'],
                            ].map(([val, lbl]) => (
                              <button
                                key={String(val)}
                                type="button"
                                className={normParams.mount === Number(val) ? 'on' : ''}
                                onClick={() => patchObjects({ params: { ...normParams, mount: Number(val) } })}
                              >
                                {lbl}
                              </button>
                            ))}
                          </div>
                          <div className="plate-quick-seg mb-3" role="group" aria-label="Рифление">
                            {[
                              [0, 'Гладкий'],
                              [1, 'Чечевица'],
                              [2, 'Рёбра'],
                            ].map(([val, lbl]) => (
                              <button
                                key={String(val)}
                                type="button"
                                className={normParams.ribStyle === Number(val) ? 'on' : ''}
                                onClick={() => patchObjects({ params: { ...normParams, ribStyle: Number(val) } })}
                              >
                                {lbl}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                      <div className="section-fields">
                        {entry.fields.map((f) => {
                          if (singleObj.type==='chain' && (
                            (f.key==='diameterA'&&chainMates[0]) || (f.key==='diameterB'&&chainMates[1]) ||
                            (f.key==='centerDistance'&&chainMates.every(Boolean)) || (f.key==='pitch'&&chainMates.some(Boolean))
                          )) return <Num key={f.key} label={f.label} unit={f.unit} value={normParams[f.key]} readonly set={()=>{}}/>
                          if (isLinkedPlate && (f.key === 'w' || f.key === 'd')) return null
                          const cur = normParams[f.key] ?? entry.defaults[f.key]
                          if (f.kind === 'toggle') {
                            const on = cur >= 0.5
                            return (
                              <div
                                key={singleObj.id + ':' + f.key}
                                className="param-field"
                                onMouseEnter={() => setHoveredParam({ objectId: singleObj.id, key: f.key })}
                                onMouseLeave={() =>
                                  setHoveredParam((prev) =>
                                    prev?.objectId === singleObj.id && prev.key === f.key ? null : prev,
                                  )
                                }
                              >
                                <div className="param-toggle-row">
                                  <span>{f.label}</span>
                                  <div className="switch param-toggle-seg" role="group" aria-label={f.label}>
                                    <button
                                      type="button"
                                      className={!on ? 'on' : ''}
                                      onClick={() => patchObjects({ params: { ...instanceParams, [f.key]: 0 } })}
                                    >
                                      Нет
                                    </button>
                                    <button
                                      type="button"
                                      className={on ? 'on' : ''}
                                      onClick={() => patchObjects({ params: { ...instanceParams, [f.key]: 1 } })}
                                    >
                                      Да
                                    </button>
                                  </div>
                                </div>
                                {f.hint && <small className="param-hint">{f.hint}</small>}
                              </div>
                            )
                          }
                          if (f.kind === 'choice' && f.options?.length) {
                            return (
                              <div
                                key={singleObj.id + ':' + f.key}
                                className="param-field"
                                onMouseEnter={() => setHoveredParam({ objectId: singleObj.id, key: f.key })}
                                onMouseLeave={() =>
                                  setHoveredParam((prev) =>
                                    prev?.objectId === singleObj.id && prev.key === f.key ? null : prev,
                                  )
                                }
                              >
                                <span className="sub-label">{f.label}</span>
                                <div className="plate-quick-seg" role="group" aria-label={f.label}>
                                  {f.options.map((opt) => (
                                    <button
                                      key={opt.value}
                                      type="button"
                                      className={Math.round(cur) === opt.value ? 'on' : ''}
                                      onClick={() => patchObjects({ params: { ...instanceParams, [f.key]: opt.value } })}
                                    >
                                      {opt.label}
                                    </button>
                                  ))}
                                </div>
                                {f.hint && <small className="param-hint">{f.hint}</small>}
                              </div>
                            )
                          }
                          const b = sliderBounds(singleObj.type, f, normParams)
                          const clamped = Math.min(b.max, Math.max(b.min, cur))
                          const pct = b.max > b.min ? ((clamped - b.min) / (b.max - b.min)) * 100 : 0
                          return (
                            <div
                              key={singleObj.id + ':' + f.key}
                              className="param-field"
                              onMouseEnter={() => setHoveredParam({ objectId: singleObj.id, key: f.key })}
                              onMouseLeave={() =>
                                setHoveredParam((prev) =>
                                  prev?.objectId === singleObj.id && prev.key === f.key ? null : prev,
                                )
                              }
                            >
                              <Num
                                label={f.label}
                                unit={f.unit}
                                value={cur}
                                set={(v) => {
                                  const val = f.integer ? Math.round(v) : v
                                  const nextParams = { ...normParams, [f.key]: val }
                                  const err = validateObjectParams(singleObj.type, nextParams, singleObj.customId)
                                  if (err) {
                                    message(err)
                                    return
                                  }
                                  patchObjects({ params: { ...instanceParams, [f.key]: val } })
                                }}
                              />
                              <input
                                type="range"
                                className="param-range"
                                aria-label={f.label + ' ползунок'}
                                min={b.min}
                                max={b.max}
                                step={b.step}
                                value={clamped}
                                style={{ '--pct': pct + '%' } as CSSProperties}
                                onChange={(e) => {
                                  const rawVal = Number(e.target.value)
                                  const val = f.integer ? Math.round(rawVal) : rawVal
                                  const nextParams = { ...normParams, [f.key]: val }
                                  if (validateObjectParams(singleObj.type, nextParams, singleObj.customId)) return
                                  previewObjectParams({ ...instanceParams, [f.key]: val })
                                }}
                                onPointerUp={commitSliderUndo}
                                onBlur={commitSliderUndo}
                                onKeyUp={commitSliderUndo}
                              />
                              {f.hint && <small className="param-hint">{f.hint}</small>}
                            </div>
                          )
                        })}
                      </div>
                    </section>
                    {singleObj.type === 'custom' && Object.keys(singleObj.params).length > 0 && (
                      <button type="button" className="btn wide" onClick={() => patchObjects({ params: {} })}>
                        Сбросить параметры к шаблону
                      </button>
                    )}
                    {isLinkedPlate && plateFrame ? (
                      <section>
                        <h3>Положение по линиям</h3>
                        <p>
                          Центр: {fmt(plateFrame.origin[0], 1)} / {fmt(plateFrame.origin[1], 1)} /{' '}
                          {fmt(plateFrame.origin[2], 1)} мм. Пластина автоматически следует за привязанными
                          линиями рамы.
                        </p>
                      </section>
                    ) : (
                      <>
                        {singleObj.type === 'shock' && (() => {
                          const [shockBot, shockTop] = shockEndpoints(singleObj)
                          const applyShockEndpoints = (
                            nextBot: ReturnType<typeof vec>,
                            nextTop: ReturnType<typeof vec>,
                            fixedEnd: 0 | 1,
                          ) => {
                            const fitted = fitShockToEndpoints(singleObj, nextBot, nextTop, fixedEnd)
                            const mapped = objects.map((o) => (o.id === fitted.id ? fitted : o))
                            commit({ objects: syncObjectMirrors(mapped, new Set([fitted.id])) })
                          }
                          return (
                            <section>
                              <h3>Ушки амортизатора</h3>
                              <div className="plate-quick-seg mb-3" role="group" aria-label="Режим перемещения амортизатора">
                                <button
                                  type="button"
                                  className={moveTarget !== 'node' ? 'on' : ''}
                                  onClick={() => selectNode(-1)}
                                >
                                  Весь
                                </button>
                                <button
                                  type="button"
                                  className={moveTarget === 'node' && active !== 1 ? 'on' : ''}
                                  onClick={() => selectNode(0, true)}
                                >
                                  Нижн. ухо
                                </button>
                                <button
                                  type="button"
                                  className={moveTarget === 'node' && active === 1 ? 'on' : ''}
                                  onClick={() => selectNode(1, true)}
                                >
                                  Верх. ухо
                                </button>
                              </div>
                              <div role="group" aria-label="Нижн. ухо">
                                <span className="sub-label">Нижн. ухо</span>
                                <Points
                                  a={xyz(shockBot)}
                                  set={(coord) => applyShockEndpoints(vec(coord), shockTop, 1)}
                                />
                              </div>
                              <div role="group" aria-label="Верх. ухо" className="mt-2">
                                <span className="sub-label">Верх. ухо</span>
                                <Points
                                  a={xyz(shockTop)}
                                  set={(coord) => applyShockEndpoints(shockBot, vec(coord), 0)}
                                />
                              </div>
                              <button
                                type="button"
                                className="btn wide mt-2"
                                onClick={() => {
                                  const { id: _id, pos: _pos, ...draft } = singleObj
                                  switchTool('place')
                                  setRepositionId(singleObj.id)
                                  setPlacing(draft)
                                  setPlacingTwoPoint(true)
                                }}
                              >
                                <Crosshair />
                                Растянуть по 2 точкам…
                              </button>
                            </section>
                          )
                        })()}
                        {singleObj && objectHasNodeHandles(singleObj) && (() => {
                          const objHandles = objectNodeHandles(singleObj, p.parts)
                          const activeH = moveTarget === 'node' ? objHandles[Math.max(0, Math.min(active, objHandles.length - 1))] : undefined
                          return (
                            <section>
                              <h3>Регулируемые узлы</h3>
                              <div className="plate-quick-seg mb-2" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }} role="group" aria-label="Выбор регулируемого узла">
                                <button
                                  type="button"
                                  className={moveTarget !== 'node' ? 'on' : ''}
                                  onClick={() => selectNode(-1)}
                                >
                                  Весь
                                </button>
                                {objHandles.map((h, idx) => (
                                  <button
                                    key={h.label}
                                    type="button"
                                    className={moveTarget === 'node' && active === idx ? 'on' : ''}
                                    onClick={() => selectNode(idx, true)}
                                    title={h.hint}
                                  >
                                    {h.shortLabel}
                                  </button>
                                ))}
                              </div>
                              {activeH?.hint && <small className="param-hint">{activeH.hint}</small>}
                            </section>
                          )
                        })()}
                        <section>
                          <h3>Позиция</h3>
                          <Points a={singleObj.pos} set={(pos) => patchObjects({ pos })} />
                        </section>
                        <section>
                          <h3>Поворот (°)</h3>
                          <Points a={singleObj.rot} set={(rot) => patchObjects({ rot })} />
                          <div className="rot-quick">
                            <button type="button" onClick={() => rotateAxis90(0)}>
                              X +90°
                            </button>
                            <button type="button" onClick={() => rotateAxis90(1)}>
                              Y +90°
                            </button>
                            <button type="button" onClick={() => rotateAxis90(2)}>
                              Z +90°
                            </button>
                            <button type="button" onClick={() => patchObjects({ rot: [0, 0, 0] })}>
                              0°
                            </button>
                          </div>
                        </section>
                        {(() => {
                          const objLinks = objectLinksFor(p.links, singleObj.id)
                          return (
                            <section>
                              <h3>Связи узлов</h3>
                              {objLinks.length > 0 ? (
                                <div className="linked-parts-chips">
                                  {objLinks.map((lnk) => {
                                    const me = lnk.a.id === singleObj.id ? lnk.a : lnk.b
                                    const other = lnk.a.id === singleObj.id ? lnk.b : lnk.a
                                    const otherName =
                                      other.kind === 'object'
                                        ? (objects.find((x) => x.id === other.id)?.name ?? other.id)
                                        : (p.parts.find((x) => x.id === other.id)?.name ?? other.id)
                                    const otherNode =
                                      other.kind === 'part'
                                        ? other.node === 'mid'
                                          ? 'Середина'
                                          : 'Узел ' + (Number(other.node) + 1)
                                        : String(other.node)
                                    return (
                                      <span key={lnk.id} className="linked-part-chip">
                                        <span>
                                          {String(me.node)} ↔ {otherName} · {otherNode}
                                        </span>
                                        <button
                                          type="button"
                                          title="Удалить связь"
                                          aria-label={`Удалить связь ${otherName}`}
                                          onClick={() => {
                                            const nextLinks = removeObjectLink(p.links, lnk.id)
                                            commit({ links: nextLinks.length ? nextLinks : undefined })
                                          }}
                                        >
                                          <X size={12} />
                                        </button>
                                      </span>
                                    )
                                  })}
                                </div>
                              ) : (
                                <p>
                                  Включите «Привязка» (S) и перетащите объект за узел к другому узлу, или выберите
                                  цель ниже.
                                </p>
                              )}
                              <button
                                type="button"
                                className={'btn wide' + (pickMode === 'linkObject' ? ' primary' : '')}
                                onClick={() => setPickMode(pickMode === 'linkObject' ? '' : 'linkObject')}
                              >
                                <Link2 />
                                {pickMode === 'linkObject' ? 'Отменить привязку' : 'Привязать к объекту…'}
                              </button>
                              <button
                                type="button"
                                className={'btn wide mt-2' + (pickMode === 'linkObjectKeepPos' ? ' primary' : '')}
                                onClick={() =>
                                  setPickMode(pickMode === 'linkObjectKeepPos' ? '' : 'linkObjectKeepPos')
                                }
                                title="Привязать объект к выбранному узлу без перемещения (для совместного хода в кинематике)"
                              >
                                <Link2 />
                                {pickMode === 'linkObjectKeepPos'
                                  ? 'Отменить привязку'
                                  : 'Привязать без сдвига…'}
                              </button>
                              <button
                                type="button"
                                className="btn wide mt-2"
                                onClick={() => {
                                  const res = autoBindObjectLinks(
                                    objects,
                                    p.parts,
                                    p.links,
                                    60,
                                    new Set([singleObj.id]),
                                  )
                                  if (!res.added) {
                                    message('Рядом не найдено совместимых узлов')
                                    return
                                  }
                                  commit({ links: res.links })
                                  message(`Создано связей: ${res.added}`)
                                }}
                              >
                                <Magnet />
                                Авто-связать рядом
                              </button>
                              {objLinks.length > 0 && (
                                <button type="button" className="btn wide mt-2" onClick={unbindSelection}>
                                  <Unlink />
                                  Отвязать все
                                </button>
                              )}
                            </section>
                          )
                        })()}
                      </>
                    )}
                    <section>
                      <h3>Цвет</h3>
                      <div className="colors">
                        {palette.map((color) => (
                          <button
                            key={color}
                            title={color}
                            aria-label={'Цвет ' + color}
                            className={color === singleObj.color ? 'colored' : ''}
                            style={{ background: color }}
                            onClick={() => patchObjects({ color })}
                          />
                        ))}
                        <label title="Свой цвет">
                          <input
                            type="color"
                            value={singleObj.color}
                            onChange={(e) => patchObjects({ color: e.target.value })}
                          />
                        </label>
                      </div>
                      <div className="switch opacity-seg mt-3">
                        {[
                          [1, '100%'],
                          [0.6, '60%'],
                          [0.3, '30%'],
                        ].map(([val, lbl]) => (
                          <button
                            key={String(val)}
                            type="button"
                            className={Math.abs(curOpacity - Number(val)) < 0.02 ? 'on' : ''}
                            onClick={() => patchObjects({ opacity: Number(val) < 0.999 ? Number(val) : undefined })}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </section>
                    <section>
                      <button className="btn wide" onClick={() => open('group')}>
                        <Group />В новую группу
                      </button>
                      {singleObj.group && (
                        <button className="btn wide" onClick={ungroupSelection}>
                          <Ungroup />
                          Убрать из группы
                        </button>
                      )}
                    </section>
                  </>
                )
              })()
            ) : selectedObjs.length > 0 && !selected.length ? (
              <>
                <section className="ins-name">
                  <button disabled={!wholeGroup} onClick={() => wholeGroup && open('groupName')}>
                    <span>
                      {wholeGroup ? p.groups[wholeGroup] : 'Выбрано элементов · ' + selectedObjs.length}
                    </span>
                    {wholeGroup && <Pencil />}
                  </button>
                  {selectedObjs.some((o) => o.mirror) && (
                    <div className="sym-link-box">
                      <span>Есть связанные по симметрии элементы</span>
                      <button className="btn wide" onClick={unlinkSymmetry}>
                        <FlipHorizontal2 />
                        Отвязать симметрию
                      </button>
                    </div>
                  )}
                </section>
                <section>
                  <h3>Цвет</h3>
                  <div className="colors">
                    {palette.map((color) => (
                      <button
                        key={color}
                        title={color}
                        aria-label={'Цвет ' + color}
                        className={color === selectedObjs[0].color ? 'colored' : ''}
                        style={{ background: color }}
                        onClick={() => patchObjects({ color })}
                      />
                    ))}
                    <label title="Свой цвет">
                      <input
                        type="color"
                        value={selectedObjs[0].color}
                        onChange={(e) => patchObjects({ color: e.target.value })}
                      />
                    </label>
                  </div>
                  <div className="switch opacity-seg mt-3">
                    {[
                      [1, '100%'],
                      [0.6, '60%'],
                      [0.3, '30%'],
                    ].map(([val, lbl]) => (
                      <button
                        key={String(val)}
                        type="button"
                        className={
                          Math.abs((selectedObjs[0].opacity ?? 1) - Number(val)) < 0.02 ? 'on' : ''
                        }
                        onClick={() => patchObjects({ opacity: Number(val) < 0.999 ? Number(val) : undefined })}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </section>
                <section>
                  <button className="btn wide" onClick={() => open('group')}>
                    <Group />В новую группу
                  </button>
                  {selectedObjs.some((o) => o.group) && (
                    <button className="btn wide" onClick={ungroupSelection}>
                      <Ungroup />
                      Убрать из группы
                    </button>
                  )}
                  {!template && <button
                    className="btn wide"
                    onClick={() => saveSelectionAsObject(wholeGroup ? p.groups[wholeGroup] : undefined)}
                  >
                    <Blocks size={16} />
                    Сохранить как свой объект
                  </button>}
                </section>
              </>
            ) : (
              <>
                {sel.size > 0 && (
                  <section className="ins-name">
                    <button
                      disabled={!wholeGroup && !single}
                      onClick={() => open(wholeGroup ? 'groupName' : 'partName')}
                    >
                      <span>
                        {wholeGroup ? p.groups[wholeGroup] : single?.name || 'Выбрано деталей · ' + sel.size}
                      </span>
                      {(wholeGroup || single) && <Pencil />}
                    </button>
                    {single && (
                      <Num
                        label="Длина"
                        unit="мм"
                        value={partLength(single)}
                        set={(n) => {
                          if (n <= 0) return message('Длина должна быть больше нуля')
                          const a = vec(single.pts[0]),
                            scale = n / partLength(single)
                          patch({
                            knots: mapKnots(single.knots, (v) => v.multiplyScalar(scale)),
                            pts: single.pts.map((pt) => xyz(vec(pt).sub(a).multiplyScalar(scale).add(a))),
                            corners: single.corners?.map((c) => ({
                              ...c,
                              origin: xyz(vec(c.origin).sub(a).multiplyScalar(scale).add(a)),
                              ...(c.mode !== 'cut' ? { value: c.value * scale } : {}),
                              ...(c.prevOut ? { prevOut: xyz(vec(c.prevOut).multiplyScalar(scale)) } : {}),
                              ...(c.nextIn ? { nextIn: xyz(vec(c.nextIn).multiplyScalar(scale)) } : {}),
                            })),
                          })
                        }}
                      />
                    )}
                    {sel.size > 1 && !selectedObjs.length && (
                      <>
                        <button className="btn wide" onClick={() => open('joints')}>
                          <Scissors />
                          Обработать стык
                        </button>
                        <button className="btn wide" onClick={join}>
                          <Link2 />
                          Соединить в контур
                        </button>
                        {filletTarget && renderFilletButton(filletTarget)}
                        <p>Сечение должно совпадать. Цвет и группа сохранятся от первой детали в дереве.</p>
                      </>
                    )}
                    {selected.some((x) => x.mirror) && (
                      <div className="sym-link-box">
                        <span>
                          {single?.mirror
                            ? 'Симметрия (' +
                              axes[single.mirror.axis] +
                              '): ' +
                              (mirrorPeer?.name ?? '')
                            : 'Есть связанные по симметрии детали'}
                        </span>
                        {canSnapToSymmetry && (
                          <button className="btn wide" onClick={snapNodeToSymmetry}>
                            <Magnet />
                            Привязать узел к оси симметрии
                          </button>
                        )}
                        {canMergeMirror && (
                          <button className="btn wide" onClick={mergeWithMirror}>
                            <Link2 />
                            Объединить с симметрией
                          </button>
                        )}
                        <button className="btn wide" onClick={unlinkSymmetry}>
                          <FlipHorizontal2 />
                          Отвязать симметрию
                        </button>
                      </div>
                    )}
                    {hasSelectedPin && (
                      <button className="btn wide" onClick={unbindSelection}>
                        <Unlink />
                        Разделить привязку
                      </button>
                    )}
                  </section>
                )}
                {tool === 'pen' && (
                  <section className="pen-guide">
                    <h3>{continuing ? 'Продолжение контура' : 'Непрерывная линия'}</h3>
                    <p>
                      Щёлкните для угла или потяните мышью для плавного изгиба. Для замыкания нажмите первый
                      узел.
                    </p>
                    <button
                      className="btn wide primary"
                      disabled={penCount < 2}
                      onClick={() => viewport.current?.finishPen()}
                    >
                      <Check />
                      Завершить <kbd>Enter</kbd>
                    </button>
                    {penCount >= 3 && (
                      <button className="btn wide" onClick={() => viewport.current?.finishPen(true)}>
                        Замкнуть контур
                      </button>
                    )}
                  </section>
                )}
                {single?.route ? (
                  <section>
                    <h3>Магистраль</h3>
                    {(() => {
                      const preset = getRoutePreset(single.route!)
                      const minR = routeMinBendRadius(single)
                      const limitR = routeBendLimit(single.route!, single.w)
                      const clampedD = Math.min(preset.max, Math.max(preset.min, single.w))
                      const pct = preset.max > preset.min ? ((clampedD - preset.min) / (preset.max - preset.min)) * 100 : 0
                      return (
                        <div className="section-fields">
                          <label className="catalog-name-label">
                            <span>Тип</span>
                            <select
                              className="field route-kind-select"
                              value={single.route}
                              onChange={(e) => {
                                const nextKind = e.target.value as RouteKind
                                const nextPreset = getRoutePreset(nextKind)
                                patch({
                                  route: nextKind,
                                  ...routeProfile(nextKind, nextPreset.defaultDiameter, nextPreset.defaultColor),
                                })
                              }}
                            >
                              {ROUTE_CATALOG.map((r) => (
                                <option key={r.kind} value={r.kind}>
                                  {r.label}
                                </option>
                              ))}
                            </select>
                          </label>
                          <div
                            className="param-field"
                            onMouseEnter={() => setHoveredPartParam('diameter')}
                            onMouseLeave={() =>
                              setHoveredPartParam((prev) => (prev === 'diameter' ? null : prev))
                            }
                          >
                            <Num
                              label="Диаметр Ø"
                              unit="мм"
                              value={single.w}
                              set={(w) => {
                                if (w < 1 || w > 200) return message('Диаметр должен быть 1…200 мм')
                                patch({ ...routeProfile(single.route!, w, single.color) })
                              }}
                            />
                            <input
                              type="range"
                              className="param-range"
                              aria-label="Диаметр Ø ползунок"
                              min={preset.min}
                              max={preset.max}
                              step={preset.step}
                              value={clampedD}
                              style={{ '--pct': pct + '%' } as CSSProperties}
                              onChange={(e) => previewRouteDiameter(Number(e.target.value))}
                              onPointerUp={commitSliderUndo}
                              onBlur={commitSliderUndo}
                              onKeyUp={commitSliderUndo}
                            />
                            <small className="param-hint">
                              {minR === null
                                ? `Прямая линия · Мин. радиус ≥ ${fmt(limitR)} мм`
                                : `Мин. радиус гиба: R${fmt(minR, 1)} мм (норма ≥ ${fmt(limitR)} мм)`}
                            </small>
                          </div>
                          {minR !== null && minR < limitR && (
                            <p className="route-warn">
                              Слишком крутой изгиб: R{fmt(minR, 1)} &lt; {fmt(limitR)} мм (возможен залом)
                            </p>
                          )}
                        </div>
                      )
                    })()}
                  </section>
                ) : (
                  <section>
                    <h3>Профиль</h3>
                    <div className="switch wide">
                      <button
                        className={!current.round ? 'on' : ''}
                        onClick={() => applyProfile({ round: false })}
                      >
                        <Square />
                        Квадрат
                      </button>
                      <button
                        className={current.round ? 'on' : ''}
                        onClick={() => applyProfile({ round: true })}
                      >
                        <Circle />
                        Круг
                      </button>
                    </div>
                    {selected.some((x) => spec(x, 3) !== spec(current, 3)) && (
                      <p>Показано сечение первой детали. Изменения применятся ко всем выбранным.</p>
                    )}
                    <div className="section-fields">
                      <div
                        onMouseEnter={() => setHoveredPartParam('w')}
                        onMouseLeave={() => setHoveredPartParam((prev) => (prev === 'w' ? null : prev))}
                      >
                        <Num
                          label={current.round ? 'Диаметр' : 'Длина стороны'}
                          unit="мм"
                          value={current.w}
                          set={(w) => applyProfile({ w })}
                        />
                      </div>
                      {!current.round && (
                        <div
                          onMouseEnter={() => setHoveredPartParam('h')}
                          onMouseLeave={() => setHoveredPartParam((prev) => (prev === 'h' ? null : prev))}
                        >
                          <Num label="Высота" unit="мм" value={current.h} set={(h) => applyProfile({ h })} />
                        </div>
                      )}
                      <div
                        onMouseEnter={() => setHoveredPartParam('t')}
                        onMouseLeave={() => setHoveredPartParam((prev) => (prev === 't' ? null : prev))}
                      >
                        <Num label="Стенка" unit="мм" value={current.t} set={(t) => applyProfile({ t })} />
                      </div>
                      {single && !single.round && (
                        <div
                          onMouseEnter={() => setHoveredPartParam('roll')}
                          onMouseLeave={() => setHoveredPartParam((prev) => (prev === 'roll' ? null : prev))}
                        >
                          <Num
                            label="Поворот профиля"
                            unit="°"
                            value={rotation?.roll ?? profileAngle(single)}
                            readonly={!!rotation}
                            set={(degrees) => patch({ up: rolledUp({ ...single, up: undefined }, degrees) })}
                          />
                        </div>
                      )}
                    </div>
                  </section>
                )}
                <section>
                  <h3>Цвет</h3>
                  <div className="colors">
                    {palette.map((color) => (
                      <button
                        key={color}
                        title={color}
                        aria-label={'Цвет ' + color}
                        className={color === current.color ? 'colored' : ''}
                        style={{ background: color }}
                        onClick={() => applyProfile({ color })}
                      />
                    ))}
                    <label title="Свой цвет">
                      <input
                        type="color"
                        value={current.color}
                        onChange={(e) => applyProfile({ color: e.target.value })}
                      />
                    </label>
                  </div>
                </section>
                {single && knot && (
                  <section className="pen-edit">
                    {filletDraft ? (
                      (() => {
                        const canFillet = filletDraft.filletInfo.maxRadius >= filletDraft.filletInfo.minRadius
                        const canChamfer = Boolean(
                          filletDraft.chamferInfo &&
                            filletDraft.chamferInfo.maxSetback >= filletDraft.chamferInfo.minSetback,
                        )
                        const canCut = Boolean(
                          filletDraft.cutInfo && filletDraft.cutInfo.maxDepth >= filletDraft.cutInfo.minDepth,
                        )
                        const modeTitle =
                          filletDraft.mode === 'fillet'
                            ? 'Скругление угла'
                            : filletDraft.mode === 'chamfer'
                              ? 'Фаска угла'
                              : 'Обрезка выступа'
                        const sliderMin =
                          filletDraft.mode === 'fillet'
                            ? filletDraft.filletInfo.minRadius
                            : filletDraft.mode === 'chamfer'
                              ? (filletDraft.chamferInfo?.minSetback ?? 1)
                              : (filletDraft.cutInfo?.minDepth ?? 0.5)
                        const sliderMax =
                          filletDraft.mode === 'fillet'
                            ? filletDraft.filletInfo.maxRadius
                            : filletDraft.mode === 'chamfer'
                              ? (filletDraft.chamferInfo?.maxSetback ?? 10)
                              : (filletDraft.cutInfo?.maxDepth ?? 10)
                        const sliderVal =
                          filletDraft.mode === 'fillet'
                            ? filletDraft.radius
                            : filletDraft.mode === 'chamfer'
                              ? filletDraft.setback
                              : filletDraft.cutDepth
                        const clampedVal = Math.min(sliderMax, Math.max(sliderMin, sliderVal))
                        const pct =
                          sliderMax > sliderMin ? ((clampedVal - sliderMin) / (sliderMax - sliderMin)) * 100 : 100
                        const chamferBridgeLen =
                          2 * filletDraft.setback * Math.sin(((filletDraft.cornerDeg / 2) * Math.PI) / 180)
                        const nodeOffset = filletDraft.cutInfo
                          ? filletDraft.cutInfo.tipOffset - filletDraft.cutDepth
                          : 0
                        return (
                          <div className="fillet-box">
                            <div className="fillet-head">
                              <b>{modeTitle}</b>
                              <span>{fmt(filletDraft.cornerDeg, 1)}°</span>
                            </div>
                            <div className="switch wide fillet-mode-switch" role="group" aria-label="Режим обработки угла">
                              <button
                                type="button"
                                className={filletDraft.mode === 'fillet' ? 'on' : ''}
                                disabled={!canFillet}
                                onClick={() => updateCornerDraft({ mode: 'fillet' })}
                              >
                                Скругл.
                              </button>
                              <button
                                type="button"
                                className={filletDraft.mode === 'chamfer' ? 'on' : ''}
                                disabled={!canChamfer}
                                onClick={() => updateCornerDraft({ mode: 'chamfer' })}
                              >
                                Фаска
                              </button>
                              <button
                                type="button"
                                className={filletDraft.mode === 'cut' ? 'on' : ''}
                                disabled={!canCut}
                                onClick={() => updateCornerDraft({ mode: 'cut' })}
                              >
                                Срез
                              </button>
                            </div>
                            {filletDraft.peerName && (
                              <small className="param-hint">Объединено с «{filletDraft.peerName}»</small>
                            )}
                            <div className="param-field">
                              <Num
                                label={
                                  filletDraft.mode === 'fillet'
                                    ? 'Радиус R'
                                    : filletDraft.mode === 'chamfer'
                                      ? 'Отступ D'
                                      : 'Глубина среза'
                                }
                                unit="мм"
                                value={sliderVal}
                                set={(v) =>
                                  updateCornerDraft(
                                    filletDraft.mode === 'fillet'
                                      ? { radius: v }
                                      : filletDraft.mode === 'chamfer'
                                        ? { setback: v }
                                        : { cutDepth: v },
                                  )
                                }
                              />
                              <input
                                type="range"
                                className="param-range"
                                aria-label="Параметр угла ползунок"
                                min={sliderMin}
                                max={sliderMax}
                                step={0.5}
                                value={clampedVal}
                                style={{ '--pct': pct + '%' } as CSSProperties}
                                onChange={(e) => {
                                  const v = Number(e.target.value)
                                  updateCornerDraft(
                                    filletDraft.mode === 'fillet'
                                      ? { radius: v }
                                      : filletDraft.mode === 'chamfer'
                                        ? { setback: v }
                                        : { cutDepth: v },
                                  )
                                }}
                              />
                              <small className="param-hint">
                                {filletDraft.mode === 'fillet'
                                  ? `Прямые участки сохраняются · R ${fmt(sliderMin, 1)}…${fmt(sliderMax, 1)} мм`
                                  : filletDraft.mode === 'chamfer'
                                    ? `Перемычка ≈ ${fmt(chamferBridgeLen, 1)} мм · D ${fmt(sliderMin, 1)}…${fmt(sliderMax, 1)} мм`
                                    : Math.abs(nodeOffset) < 0.25
                                      ? `Срез по центру узла · ${fmt(sliderMin, 1)}…${fmt(sliderMax, 1)} мм`
                                      : nodeOffset > 0
                                        ? `До узла ${fmt(nodeOffset, 1)} мм · ${fmt(sliderMin, 1)}…${fmt(sliderMax, 1)} мм`
                                        : `За узлом ${fmt(-nodeOffset, 1)} мм · ${fmt(sliderMin, 1)}…${fmt(sliderMax, 1)} мм`}
                              </small>
                            </div>
                            {filletDraft.mode === 'cut' && (
                              <div className="switch wide" role="group" aria-label="Торец среза">
                                <button
                                  type="button"
                                  className={!filletDraft.cutCap ? 'on' : ''}
                                  onClick={() => updateCornerDraft({ cutCap: false })}
                                >
                                  Полый срез
                                </button>
                                <button
                                  type="button"
                                  className={filletDraft.cutCap ? 'on' : ''}
                                  onClick={() => updateCornerDraft({ cutCap: true })}
                                >
                                  С заглушкой
                                </button>
                              </div>
                            )}
                            <div className="fillet-actions">
                              <button className="btn primary" onClick={applyFillet}>
                                <Check />
                                Применить
                              </button>
                              <button className="btn" onClick={() => cancelFillet()}>
                                <X />
                                Отмена
                              </button>
                            </div>
                            {filletDraft.isEditingExisting && (
                              <button
                                type="button"
                                className="btn wide"
                                onClick={() => restoreExistingCorner(filletDraft.partId, filletDraft.cornerId)}
                              >
                                <RotateCcw />
                                Восстановить острый угол
                              </button>
                            )}
                          </div>
                        )
                      })()
                    ) : moveTarget === 'node' && activeNodeList.length > 1 ? (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <b>
                            Выбрано узлов: {activeNodeList.length} из {single.pts.length}
                          </b>
                          <button
                            type="button"
                            className="node-reset"
                            onClick={() => selectNode(active, true, false)}
                          >
                            Один узел
                          </button>
                        </div>
                        {single.pts.length <= 32 && (
                          <div className="node-chips" title="Клик — один узел, Shift+клик — добавить или убрать">
                            {single.pts.map((_, i) => (
                              <button
                                key={i}
                                type="button"
                                className={'node-chip' + (activeNodeSet.has(i) ? ' on' : '')}
                                onClick={(e) => selectNode(i, true, e.shiftKey || e.ctrlKey ? 'toggle' : false)}
                              >
                                {i + 1}
                              </button>
                            ))}
                          </div>
                        )}
                        <MultiNodePoints
                          pts={single.pts}
                          indices={activeNodeList}
                          onChange={(nextPts) => {
                            const nextCorners = single.corners
                              ?.map((c) => {
                                let overlaps = false
                                for (let idx = c.start; idx < c.start + c.count; idx++) {
                                  if (activeNodeSet.has(idx)) {
                                    overlaps = true
                                    break
                                  }
                                }
                                if (!overlaps) return c
                                return c.mode === 'cut' && c.count === 1
                                  ? { ...c, origin: nextPts[c.start] }
                                  : null
                              })
                              .filter((c): c is NonNullable<typeof c> => c !== null)
                            patch({
                              pts: nextPts,
                              corners: nextCorners?.length ? nextCorners : undefined,
                            })
                          }}
                        />
                        <div className="switch wide mt-3">
                          <button
                            className={activeNodeList.every((i) => !single.knots![i].in && !single.knots![i].out) ? 'on' : ''}
                            onClick={() => setSelectedKnotsSmooth(false)}
                          >
                            Угол
                          </button>
                          <button
                            className={activeNodeList.every((i) => (single.knots![i].in || single.knots![i].out) && !single.knots![i].split) ? 'on' : ''}
                            onClick={() => setSelectedKnotsSmooth(true)}
                          >
                            Плавный
                          </button>
                        </div>
                        <div className="node-actions">
                          <button className="btn" onClick={() => viewport.current?.begin(false)}>
                            <Move />
                            Переместить
                          </button>
                          <button className="btn" onClick={() => viewport.current?.begin(true)}>
                            <RotateCw />
                            Повернуть
                          </button>
                        </div>
                        <button
                          className="btn wide"
                          disabled={single.pts.length - activeNodeList.length < (single.closed ? 3 : 2)}
                          onClick={removeNode}
                        >
                          <Trash2 />
                          Удалить узлы ({activeNodeList.length})
                        </button>
                      </>
                    ) : (
                      <>
                        <div className="flex items-center justify-between">
                          <button
                            className="icon"
                            title="Предыдущий узел"
                            disabled={active === 0}
                            onClick={() => selectNode(active - 1)}
                          >
                            <ChevronLeft />
                          </button>
                          <b>
                            Узел {active + 1} из {single.pts.length}
                          </b>
                          <button
                            className="icon"
                            title="Следующий узел"
                            disabled={active === single.pts.length - 1}
                            onClick={() => selectNode(active + 1)}
                          >
                            <ChevronRight />
                          </button>
                        </div>
                        {single.pts.length <= 32 && (
                          <div className="node-chips" title="Shift+клик — выбрать несколько узлов">
                            {single.pts.map((_, i) => (
                              <button
                                key={i}
                                type="button"
                                className={'node-chip' + (activeNodeSet.has(i) ? ' on' : '')}
                                onClick={(e) => selectNode(i, true, e.shiftKey || e.ctrlKey ? 'toggle' : false)}
                              >
                                {i + 1}
                              </button>
                            ))}
                          </div>
                        )}
                        <Points
                          a={single.pts[active]}
                          set={(v) => {
                            const nextCorners = single.corners
                              ?.map((c) => {
                                if (active >= c.start && active < c.start + c.count) {
                                  return c.mode === 'cut' ? { ...c, origin: v } : null
                                }
                                return c
                              })
                              .filter((c): c is NonNullable<typeof c> => c !== null)
                            patch({
                              pts: single.pts.map((a, i) => (i === active ? v : a)),
                              corners: nextCorners?.length ? nextCorners : undefined,
                            })
                          }}
                        />
                        <div className="switch wide mt-3">
                          <button
                            className={!knot.in && !knot.out ? 'on' : ''}
                            onClick={() => setKnot(knot.cut ? { cut: knot.cut } : {})}
                          >
                            Угол
                          </button>
                          <button
                            className={(knot.in || knot.out) && !knot.split ? 'on' : ''}
                            onClick={() => setKnot(smoothKnot(single, active))}
                          >
                            Плавный
                          </button>
                        </div>
                        {(() => {
                          const activeCorner = single.corners?.find(
                            (c) => active >= c.start && active < c.start + c.count,
                          )
                          if (!activeCorner || activeCorner.mode === 'cut') return null
                          const lbl =
                            activeCorner.mode === 'fillet'
                              ? `Скругление R${fmt(activeCorner.value, 1)} мм`
                              : `Фаска D${fmt(activeCorner.value, 1)} мм`
                          return (
                            <>
                              <button
                                className="btn wide"
                                onClick={() => editExistingCorner(single.id, activeCorner.id)}
                              >
                                <Radius />
                                Изменить: {lbl}
                              </button>
                              <button
                                className="btn wide"
                                onClick={() => restoreExistingCorner(single.id, activeCorner.id)}
                              >
                                <RotateCcw />
                                Восстановить острый угол
                              </button>
                            </>
                          )
                        })()}
                        {filletTarget && renderFilletButton(filletTarget)}
                        {(knot.in || knot.out) && (
                          <p>Потяните жёлтый маркер. С Alt направляющие двигаются независимо.</p>
                        )}
                    <button
                      className="btn wide"
                      onClick={() => {
                        const i = single.closed ? active : Math.min(active, single.pts.length - 2)
                        const nextPins = (p.pins ?? []).map((g) => ({
                          ...g,
                          nodes: g.nodes.map((n) =>
                            n.part === single.id && n.index > i ? { ...n, index: n.index + 1 } : n,
                          ),
                        }))
                        patch(
                          { ...insertKnot(single, i), corners: shiftCornersOnInsert(single.corners, i) },
                          nextPins,
                        )
                        setNode(i + 1)
                      }}
                    >
                      <Plus />
                      {!single.closed && active === single.pts.length - 1
                        ? 'Вставить узел перед'
                        : 'Вставить узел после'}
                    </button>
                    <button
                      className="btn wide"
                      disabled={single.pts.length <= (single.closed ? 3 : 2)}
                      onClick={removeNode}
                    >
                      <Trash2 />
                      Удалить узел
                    </button>
                    {activePin && <p>Связано точек в узле: {activePin.nodes.length}</p>}
                    {canBindNode && (
                      <button className="btn wide" onClick={bindCurrentNode}>
                        <Link2 />
                        Привязать точки ({coincident.length})
                      </button>
                    )}
                    {activePin && (
                      <button className="btn wide" onClick={unbindSelection}>
                        <Unlink />
                        Разделить привязку
                      </button>
                    )}
                    {single.closed ? (
                      <button
                        className="btn wide"
                        onClick={() => {
                          const nLen = single.pts.length
                          const nextPins = (p.pins ?? []).map((g) => ({
                            ...g,
                            nodes: g.nodes.flatMap((n) => {
                              if (n.part !== single.id) return [n]
                              if (n.index === active)
                                return [
                                  { part: single.id, index: 0 },
                                  { part: single.id, index: nLen },
                                ]
                              return [{ part: single.id, index: (n.index - active + nLen) % nLen }]
                            }),
                          }))
                          patch({ ...openPathAt(single, active), corners: undefined }, nextPins)
                          setNode(0)
                          message('Контур разомкнут в узле ' + (active + 1))
                        }}
                      >
                        Разомкнуть в узле
                      </button>
                    ) : (
                      <>
                        {active > 0 && active < single.pts.length - 1 && (
                          <button
                            className="btn wide"
                            onClick={() => {
                              const [left, right] = splitPathAt(single, active)
                              const secondId = uid()
                              const firstPart: Part = { ...single, ...left, corners: undefined, mirror: undefined }
                              const secondPart: Part = {
                                ...single,
                                ...right,
                                corners: undefined,
                                id: secondId,
                                name: single.name + ' · 2',
                                mirror: undefined,
                              }
                              const peer = single.mirror
                                ? p.parts.find((x) => x.id === single.mirror!.peer)
                                : undefined
                              let nextParts: Part[]
                              if (peer && single.mirror) {
                                const { axis, origin } = single.mirror
                                const peerSecondId = uid()
                                const peerFirst: Part = {
                                  ...peer,
                                  ...mirrorGeometry(firstPart, axis, origin),
                                  mirror: { peer: firstPart.id, axis, origin },
                                }
                                const peerSecond: Part = {
                                  ...peer,
                                  ...mirrorGeometry(secondPart, axis, origin),
                                  id: peerSecondId,
                                  name: peer.name + ' · 2',
                                  mirror: { peer: secondPart.id, axis, origin },
                                }
                                firstPart.mirror = { peer: peerFirst.id, axis, origin }
                                secondPart.mirror = { peer: peerSecond.id, axis, origin }
                                nextParts = p.parts.flatMap((x) =>
                                  x.id === single.id
                                    ? [firstPart, secondPart]
                                    : x.id === peer.id
                                      ? [peerFirst, peerSecond]
                                      : [x],
                                )
                              } else {
                                nextParts = p.parts.flatMap((x) =>
                                  x.id === single.id ? [firstPart, secondPart] : [x],
                                )
                              }
                              const nextPins = (p.pins ?? []).map((g) => ({
                                ...g,
                                nodes: g.nodes.flatMap((n) => {
                                  if (n.part !== single.id) return [n]
                                  if (n.index === active)
                                    return [
                                      { part: single.id, index: active },
                                      { part: secondId, index: 0 },
                                    ]
                                  if (n.index > active) return [{ part: secondId, index: n.index - active }]
                                  return [n]
                                }),
                              }))
                              commit({ parts: nextParts, pins: nextPins })
                              select(new Set([secondId]))
                              setNode(0)
                            }}
                          >
                            Разделить в узле
                          </button>
                        )}
                        {single.pts.length >= 3 && (
                          <button
                            className="btn wide"
                            onClick={() => {
                              const closedPath = closePath(single)
                              const lastIdx = single.pts.length - 1
                              const nextPins =
                                closedPath.pts.length < single.pts.length
                                  ? (p.pins ?? []).map((g) => ({
                                      ...g,
                                      nodes: g.nodes.map((n) =>
                                        n.part === single.id && n.index === lastIdx ? { ...n, index: 0 } : n,
                                      ),
                                    }))
                                  : undefined
                              const validCorners = single.corners?.filter(
                                (c) => c.start + c.count <= closedPath.pts.length,
                              )
                              patch(
                                { ...closedPath, corners: validCorners?.length ? validCorners : undefined },
                                nextPins,
                              )
                            }}
                          >
                            Замкнуть контур
                          </button>
                        )}
                      </>
                    )}
                      </>
                    )}
                  </section>
                )}
                {single && !single.knots && (
                  <section>
                    <h3>{single.pts.length === 2 ? 'Линия' : 'Кривая Безье'}</h3>
                    {moveTarget === 'node' && activeNodeList.length > 1 && (
                      <div className="multi-node-box">
                        <div className="flex items-center justify-between gap-2">
                          <b>Выбрано точек: {activeNodeList.length}</b>
                          <button
                            type="button"
                            className="node-reset"
                            onClick={() => selectNode(active, true, false)}
                          >
                            Сбросить
                          </button>
                        </div>
                        <MultiNodePoints
                          pts={single.pts}
                          indices={activeNodeList}
                          onChange={(nextPts) => patch({ pts: nextPts })}
                        />
                        <div className="node-actions">
                          <button className="btn" onClick={() => viewport.current?.begin(false)}>
                            <Move />
                            Переместить
                          </button>
                          <button className="btn" onClick={() => viewport.current?.begin(true)}>
                            <RotateCw />
                            Повернуть
                          </button>
                        </div>
                      </div>
                    )}
                    {single.pts.map((a, i) => (
                      <div
                        className={'point-row' + (moveTarget === 'node' && activeNodeSet.has(i) ? ' picked' : '')}
                        key={single.id + i}
                      >
                        <p
                          title="Клик — выбрать точку, Shift+клик — добавить или убрать"
                          onClick={(e) => selectNode(i, true, e.shiftKey || e.ctrlKey ? 'toggle' : false)}
                        >
                          {!i ? 'Начало' : i === single.pts.length - 1 ? 'Конец' : 'Точка изгиба ' + i}
                        </p>
                        <Points
                          a={a}
                          set={(v) => patch({ pts: single.pts.map((pt, j) => (j === i ? v : pt)) })}
                        />
                      </div>
                    ))}
                    {activePin && <p>Связано точек в узле: {activePin.nodes.length}</p>}
                    {canBindNode && (
                      <button className="btn wide" onClick={bindCurrentNode}>
                        <Link2 />
                        Привязать точки ({coincident.length})
                      </button>
                    )}
                    {activePin && (
                      <button className="btn wide" onClick={unbindSelection}>
                        <Unlink />
                        Разделить привязку
                      </button>
                    )}
                    {filletTarget && renderFilletButton(filletTarget)}
                  </section>
                )}
                {single && !single.closed && !single.hidden && (
                  <section>
                    <button className="btn wide" onClick={() => continuePath(single)}>
                      <PenTool />
                      Продолжить пером
                    </button>
                  </section>
                )}
                {tool !== 'select' && (
                  <section>
                    <h3>Координаты точки</h3>
                    <Points a={custom} set={setCustom} />
                    <button className="btn wide" onClick={() => viewport.current?.place(custom)}>
                      <Drawing />
                      Поставить точку
                    </button>
                    <p>
                      {tool === 'pen'
                        ? 'Каждая точка добавляет узел.'
                        : tool === 'line'
                          ? 'Поставьте начало и конец отрезка.'
                          : 'Поставьте начало и конец, затем две точки изгиба.'}{' '}
                      Можно также щёлкнуть по сетке.
                    </p>
                  </section>
                )}
                {!sel.size && tool === 'select' && (
                  <>
                    <section>
                      <h3>Построение</h3>
                      <button className="btn wide" onClick={() => switchTool('pen')}>
                        <PenTool />
                        Перо <kbd>P</kbd>
                      </button>
                      <button className="btn wide" onClick={() => switchTool('line')}>
                        <Slash />
                        Линия <kbd>L</kbd>
                      </button>
                      <button className="btn wide" onClick={() => switchTool('curve')}>
                        <Spline />
                        Кривая Безье <kbd>B</kbd>
                      </button>
                    </section>
                    <section>
                      <h3>Примитивы и объекты</h3>
                      <button
                        className="btn wide"
                        onClick={() => {
                          changeAddTab('primitive')
                          open('addObject')
                        }}
                      >
                        <Shapes />
                        Примитивы <kbd>O</kbd>
                      </button>
                      <button
                        className="btn wide"
                        onClick={() => {
                          changeAddTab('object')
                          open('addObject')
                        }}
                      >
                        <Box />
                        Объекты
                      </button>
                      <button
                        className="btn wide"
                        onClick={() => {
                          changeAddTab('custom')
                          open('addObject')
                        }}
                      >
                        <Blocks />
                        Свои объекты
                      </button>
                      <button
                        className="btn wide"
                        onClick={() => {
                          changeAddTab('route')
                          open('addObject')
                        }}
                      >
                        <Spline />
                        Магистрали и провода
                      </button>
                    </section>
                  </>
                )}
                {sel.size > 0 && (
                  <section>
                    <button className="btn wide" onClick={() => open('group')}>
                      <Group />В новую группу
                    </button>
                    {(selected.some((x) => x.group) || selectedObjs.some((o) => o.group)) && (
                      <button className="btn wide" onClick={ungroupSelection}>
                        <Ungroup />
                        Убрать из группы
                      </button>
                    )}
                    {!template && <button
                      className="btn wide"
                      onClick={() => saveSelectionAsObject(wholeGroup ? p.groups[wholeGroup] : single?.name)}
                    >
                      <Blocks size={16} />
                      Сохранить как свой объект
                    </button>}
                  </section>
                )}
              </>
            )}
            </>}
          </aside>
        )}
      </main>
      <footer className="ed-foot">
        <span>Плоскость {settings.plane}</span>
        <span>
          {settings.snap
            ? `Шаг ${fmt(zoomSteps.move)} мм${zoomSteps.move !== settings.step ? ` (база ${fmt(settings.step)})` : ''} · Угол ${fmt(zoomSteps.angle)}°`
            : 'Без привязки'}
        </span>
        <div className="ml-auto flex gap-4">
          {coords.map((v, i) => (
            <span key={i}>
              <b>{axes[i]}</b> {fmt(v)}
            </span>
          ))}{' '}
          мм
        </div>
      </footer>
      {['help', 'keys'].includes(modal) && <Help keys={modal === 'keys'} close={close} />}
      {modal === 'joints' && (
        <JointDialog
          project={p}
          selected={sel}
          close={close}
          warnings={cad.warnings}
          retry={cad.retry}
          apply={(joints) => {
            commit({ joints })
            close()
          }}
        />
      )}
      {['name', 'group', 'groupName', 'partName', 'objectName'].includes(modal) && (
        <NameForm
          title={
            modal === 'group' ? 'Новая группа' : modal === 'name' ? 'Название проекта' : 'Изменить название'
          }
          initial={
            modal === 'name'
              ? p.name
              : modal === 'groupName'
                ? p.groups[wholeGroup!]
                : modal === 'partName'
                  ? single!.name
                  : modal === 'objectName'
                    ? singleObj!.name
                    : 'Группа ' + (Object.keys(p.groups).length + 1)
          }
          action={modal === 'group' ? 'Создать' : 'Сохранить'}
          close={close}
          save={(name) => {
            if (modal === 'name') commit({ name })
            if (modal === 'partName') patch({ name })
            if (modal === 'objectName') patchObjects({ name })
            if (modal === 'groupName') commit({ groups: { ...p.groups, [wholeGroup!]: name } })
            if (modal === 'group') makeGroup(name)
            close()
          }}
        />
      )}
      {modal === 'addObject' && (
        <AddObjectModal
          initialTab={addTab}
          existingObjects={objects}
          existingParts={p.parts}
          customObjects={customObjects}
          allowCustom={!template}
          selectedPartIds={selected.filter((x) => !x.route).map((x) => x.id)}
          onTabChange={changeAddTab}
          onOpenBuilder={(customId) => onOpenCustomBuilder(customId)}
          close={close}
          onAddNow={(draft) => {
            const n = normal(settings.plane)
            const pos: Coord = [0, 0, 0]
            pos[n] = settings.height
            addSceneObject(draft, pos)
            close()
          }}
          onStartPlace={(draft) => {
            close()
            switchTool('place')
            setRepositionId(null)
            setPlacingTwoPoint(false)
            setPlacing(draft)
          }}
          onStartPlaceTwoPoint={(draft) => {
            close()
            switchTool('place')
            setRepositionId(null)
            setPlacing(draft)
            setPlacingTwoPoint(true)
          }}
          onStartPickPlateLines={(draft) => {
            close()
            const n = normal(settings.plane)
            const pos: Coord = [0, 0, 0]
            pos[n] = settings.height
            addSceneObject(draft, pos)
            setPickMode('plateLines')
          }}
          onAddRouteNow={(draft) => {
            const n = normal(settings.plane)
            const pos: Coord = [0, 0, 0]
            pos[n] = settings.height
            addRouteNow(draft, pos)
            close()
          }}
          onStartRoute={(draft) => {
            close()
            if (tool === 'pen') {
              viewport.current?.clear()
              extend(undefined)
              setContinueFromStart(false)
            }
            setPendingRoute(draft)
            switchTool('pen')
          }}
        />
      )}
      {modal === 'export' && (
        <Modal
          title="Экспорт проекта"
          close={() => {
            if (!busy) close()
          }}
        >
          <p>
            В 3D попадут только видимые элементы ({visible.length + visibleObjects.length}). Трубы сохраняются
            отдельно.
            {p.joints?.length
              ? ' Подрезка стыков и заглушки включены в геометрию.'
              : ' Для подрезки труб используйте «Стыки».'}
          </p>
          {cad.pending && <p>Расчёт стыков · {cad.progress}%</p>}
          {!!cad.warnings.length && (
            <p className="warning">Перед экспортом исправьте ошибки в разделе «Стыки». {cad.warnings[0]}</p>
          )}
          <div className="export-list">
            {[
              ['step', 'STEP', 'Твёрдые тела для CAD · мм'],
              ['glb', 'GLB', '3D-модель с группами и цветами · м'],
              ['stl', 'STL', 'Треугольная сетка · мм'],
              ['json', 'JSON', 'Весь проект для KartLab'],
            ].map(([key, title, desc]) => (
              <button
                key={key}
                className="btn"
                disabled={
                  !!busy ||
                  ((!(visible.length + visibleObjects.length) || cad.pending || !!cad.warnings.length) &&
                    key !== 'json')
                }
                onClick={() => {
                  if (key === 'json') {
                    backup(p, customObjects)
                    close()
                  } else exportFile(key)
                }}
              >
                <strong>{title}</strong>
                <span>
                  {busy === key ? 'Построение модели… ' + (key === 'step' ? stepProgress + '%' : '') : desc}
                </span>
                <Download />
              </button>
            ))}
          </div>
        </Modal>
      )}
    </div>
  )
}
