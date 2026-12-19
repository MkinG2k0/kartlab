import {
  alignPartNode,
  nodeAlignmentAnchors,
  changeVisibility,
  closePathNodes,
  createDrawnPart,
  createRoutePart,
  detachedMirrors,
  duplicateSelection,
  findCornerTarget,
  groupSelection,
  insertPathNode,
  linkScenePick,
  openPathNode,
  placeByEndpoints,
  placeSceneObject,
  reflectedSelection,
  revealAll,
  splitPathNode,
  toggleSkidPlateBoundary,
  useProjectTransactions,
  withoutSelection,
  type FilletTarget,
  type ObjectPlacement,
  type PlacementSnapLink,
  type SceneObjectDraft,
} from '@/features/edit-project'
import { RouteInspector } from './inspector/RouteInspector'
import { ProfileInspector } from './inspector/ProfileInspector'
import { AppearanceInspector } from './inspector/AppearanceInspector'
import { CornerDraftInspector } from './inspector/CornerDraftInspector'
import { DriveInspector } from './inspector/DriveInspector'
import { ObjectParameterFields } from './inspector/ObjectParameterFields'
import { PlateBoundaryInspector } from './inspector/PlateBoundaryInspector'
import { ShockInspector } from './inspector/ShockInspector'
import { ObjectTransformInspector } from './inspector/ObjectTransformInspector'
import { ObjectLinksInspector } from './inspector/ObjectLinksInspector'
import { ConstructionInspector } from './inspector/ConstructionInspector'
import { PlacementInspector } from './inspector/PlacementInspector'
import { ObjectIdentityInspector } from './inspector/ObjectIdentityInspector'
import { PathTopologyInspector } from './inspector/PathTopologyInspector'
import { PinInspectorActions } from './inspector/PinInspectorActions'
import { SelectedKnotsInspector } from './inspector/SelectedKnotsInspector'
import { CurvePointsInspector } from './inspector/CurvePointsInspector'
import { ActiveKnotInspector } from './inspector/ActiveKnotInspector'
import { NodeAlignmentControl } from './inspector/NodeAlignmentControl'
import { FrameNodeDiagnostics } from './inspector/FrameNodeDiagnostics'
import { PartLengthField } from './inspector/PartLengthField'
import { PenGuide } from './inspector/PenGuide'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import {
  Blocks,
  FlipHorizontal2,
  Group,
  Magnet,
  Pencil,
  PenTool,
  Radius,
  Link2,
  Slash,
  Spline,
  Scissors,
  Ungroup,
  Unlink,
  X,
} from 'lucide-react'
import {
  base,
  bindNodesAt,
  coincidentNodes,
  driveTarget,
  fmt,
  pinAt,
  spec,
  syncAll,
  syncLinkedEndpoints,
  syncObjectLinks,
  twoPoint,
  unbindObjectLinks,
  unbindPins,
  validPart,
  validProfile,
  validSceneObject,
  type Coord,
  type CustomObjectDef,
  type Knot,
  type ObjectLink,
  type ObjectLinkNode,
  type Part,
  type PinGroup,
  type PinRef,
  type Profile,
  type Project,
  type SceneObject,
  type Symmetry,
} from '@/entities/project'
import {
  centers,
  createCustomObjectFromSelection,
  normalizeObjectParams,
  routeProfile,
  syncObjectMirrors,
  validateObjectParams,
} from '@/entities/project/catalog'
import {
  joinParts,
  projectContinuousMirrors,
  near,
  objectHasNodeHandles,
  objectNodeHandles,
  resolveSkidPlateFrame,
  sanitizeObjectSourceParts,
  shiftCornersOnRemove,
  simplifyCollinearPath,
  smoothKnot,
} from '@/entities/project/geometry'
import {
  useInspectionTimeline,
  computeSectionPlane,
  defaultKinematicsConfig,
  defaultSectionConfig,
  KINEMATICS_DURATION_S,
  SECTION_DURATION_S,
  type KinematicsConfig,
} from '@/features/inspect-project'
import { InspectTimeline } from './InspectTimeline'
import { AssemblyPanel } from './AssemblyPanel'
import { MeasurementsPanel } from './MeasurementsPanel'
import { useMeasurementWorkflow } from '../model/useMeasurementWorkflow'
import {
  OBJECT_GROUP_KEY,
  PRIMITIVE_GROUP_KEY,
  ROUTE_GROUP_KEY,
  UNGROUPED_KEY,
} from '@/features/assemble-project'
import { useAssemblyWalkthrough } from '../model/useAssemblyWalkthrough'
import { AddObjectModal, type AddModalTab, type RouteDraft } from './AddObjectModal'
import {
  type View,
  type GizmoSpace,
  type MoveTarget,
  type Rotation,
  type Tool,
  type Settings,
} from '../lib/view'
import { axes, normal, type CameraView, type Plane, type Projection3d } from '@/shared/lib/viewport'
import { backup } from '@/entities/project/repository'
import {
  export3d,
  assertExportReady,
  useJoints,
} from '@/features/manufacturing'
import { Help } from '@/features/project-help'
import type { PartHoverParam } from '@/entities/project/ui'
import { JointDialog } from './JointDialog'
import type { McpEditorApi } from '../model/mcpEditorApi'
import {
  defaultLeftWidth, defaultRightWidth, LEFT_PANEL_MAX, LEFT_PANEL_MIN, RIGHT_PANEL_MAX, RIGHT_PANEL_MIN, useEditorPanels,
} from '../model/useEditorPanels'
import { useEditorShortcuts } from '../model/useEditorShortcuts'
import { useMcpEditorPort } from '../model/useMcpEditorPort'
import { createCornerPreviewCommands, type FilletDraft } from '../model/cornerPreviewCommands'
import { createMcpCornerCommand } from '../model/mcpCornerCommand'
import { useEditorViewport } from '../lib/useEditorViewport'
import {
  changeCameraView,
  patchEditorViewSettings,
  visibleViewSettings,
  type EditorViewSettings,
} from '../model/editorViewSettings'
import type { McpStatusInfo } from '@/shared/api/mcp/mcpStatus'
import { flushSync } from 'react-dom'
import './editor.css'

import { Points } from './EditorFields'
import { EditorHeader } from './EditorHeader'
import { EditorStatusBar } from './EditorStatusBar'
import { EditorToolbar } from './EditorToolbar'
import { EditorViewportControls } from './EditorViewportControls'
import { EditorViewport, EditorNoWebGLNotice } from './EditorViewport'
import { EditorRotationPanel } from './EditorRotationPanel'
import { EditorMoveControls } from './EditorMoveControls'
import { EditorStageHint, type EditorPickMode } from './EditorStageHint'
import { EditorInspectionPanel } from './EditorInspectionPanel'
import { EditorKinematicsPanel } from './EditorKinematicsPanel'
import { EditorSectionPanel } from './EditorSectionPanel'
import { EditorScenePickNotice, EditorSymmetryControls } from './EditorSceneOptions'
import { EditorAssemblyTree } from './EditorAssemblyTree'
import { EditorMeasurementsTree } from './EditorMeasurementsTree'
import { EditorPartsTree } from './EditorPartsTree'
import { EditorTreeTabs } from './EditorTreeTabs'
import { EditorExportDialog } from './EditorExportDialog'
import { EditorNameDialog, isEditorNameTarget, type EditorNameTarget } from './EditorNameDialog'

type Props = {
  project: Project
  save: (p: Project) => void | Promise<void>
  failed: boolean
  back: () => void
  openReport?: () => void
  openPhoto?: () => void
  openInspectionWorkspace?: () => void
  inspectionWorkspace?: { mode: 'section' | 'kinematics'; active: boolean }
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
const emptySets = () => new Set<string>()
const EMPTY_OBJECTS: SceneObject[] = []
const EMPTY_PINS: PinGroup[] = []
const EMPTY_LINKS: ObjectLink[] = []
const EMPTY_SCENE_CUT_PARTS: Part[] = []
const validGridStep = (step: number) => Number.isFinite(step) && step >= 0.001 && step <= 1e5
function initialSettings(): Settings {
  let lines = false
  let step = 10
  try {
    lines = localStorage.getItem('kartlab.showLines') === '1'
    const savedStep = Number(localStorage.getItem('kartlab.gridStep'))
    if (validGridStep(savedStep)) step = savedStep
  } catch {
    /* Keep the defaults for this session. */
  }
  return { plane: 'XY', height: 0, step, grid: true, snap: true, lines }
}
function initialToolbarIconsOnly() {
  try {
    return localStorage.getItem('kartlab.toolbarIconsOnly') === '1'
  } catch {
    return false
  }
}
const PROJECTION_3D_PREF = 'kartlab.projection3d'
function initialProjection3d(): Projection3d {
  try {
    if (localStorage.getItem(PROJECTION_3D_PREF) === 'perspective') return 'perspective'
  } catch {
    /* Keep the default for this session. */
  }
  return 'orthographic'
}
const defaultEditorProfile: Profile = { ...base, color: '#c7d0de' }

export default function Editor({
  project: committedProject,
  save,
  failed,
  back,
  openReport,
  openPhoto,
  openInspectionWorkspace,
  inspectionWorkspace,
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
  const {
    left, toggleLeft, right, toggleRight, leftWidth, setLeftWidth, rightWidth, setRightWidth,
    resizingPanel, workRef, startPanelResize, handleResizerKey,
  } = useEditorPanels(template?.showInspector)
  const [viewSettings, setViewSettings] = useState<EditorViewSettings>(() => ({
    working: initialSettings(),
    view: '3D',
  }))
  const settings = visibleViewSettings(viewSettings)
  const [projection3d, setProjection3d] = useState(initialProjection3d)
  function changeProjection3d(value: Projection3d) {
    setProjection3d(value)
    try {
      localStorage.setItem(PROJECTION_3D_PREF, value)
    } catch {
      /* The preference remains usable without storage. */
    }
  }
  const [hideSceneObjects, setHideSceneObjects] = useState(false)
  const [toolbarIconsOnly, setToolbarIconsOnly] = useState(initialToolbarIconsOnly)
  useEffect(() => {
    try {
      localStorage.setItem('kartlab.showLines', settings.lines ? '1' : '0')
    } catch {
      /* The view works without storage. */
    }
  }, [settings.lines])
  useEffect(() => {
    if (!validGridStep(viewSettings.working.step)) return
    try {
      localStorage.setItem('kartlab.gridStep', String(viewSettings.working.step))
    } catch {
      /* Grid step stays set for this session. */
    }
  }, [viewSettings.working.step])
  useEffect(() => {
    try {
      localStorage.setItem('kartlab.toolbarIconsOnly', toolbarIconsOnly ? '1' : '0')
    } catch {
      /* The toolbar works even without storage. */
    }
  }, [toolbarIconsOnly])
  const [profile, setProfile] = useState<Profile>(defaultEditorProfile)
  const presets = useRef([{ ...defaultEditorProfile }, { ...defaultEditorProfile, round: true }])
  const [custom, setCustom] = useState<Coord>([0, 0, 0])
  useLayoutEffect(() => {
    const axis = normal(settings.plane)
    setCustom((current) => {
      if (current[axis] === settings.height) return current
      const next: Coord = [...current]
      next[axis] = settings.height
      return next
    })
  }, [settings.plane, settings.height])
  const [modal, open] = useState(''),
    [status, setStatus] = useState(''),
    [note, warn] = useState(''),
    [busy, setBusy] = useState('')
  const [coords, setCoords] = useState<Coord>([0, 0, 0])
  const timeout = useRef<number>(0)
  const tx = useProjectTransactions(committedProject, save, !template)
  const p = tx.visible
  const hist = tx.history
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
  const [pickMode, setPickMode] = useState<EditorPickMode>('')
  const [nodeAlignment, setNodeAlignment] = useState<{ plane: Plane; source: PinRef; revision: number }>()
  const [diagnosticPoints, setDiagnosticPoints] = useState<[Coord, Coord] | null>(null)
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
  const [cornerControls, setFilletDraft] = useState<FilletDraft | null>(null)
  const filletDraft = tx.kind === 'corner' ? cornerControls : null
  const [foldSections, setFoldSections] = useState<Set<string>>(() => new Set())
  const [leftTab, setLeftTab] = useState<'parts' | 'measurements'>('parts')
  const treeListRef = useRef<HTMLDivElement>(null)
  const wheelDragBaseRef = useRef(0)
  const objects = useMemo(() => {
    const list = p.objects ?? EMPTY_OBJECTS
    return list.some((o) => o.type === 'custom') ? [...list] : list
  }, [p.objects, customObjects])
  const {
    inspectOpen, setInspectOpen, inspectTab, setInspectTab,
    section, setSection, kinematics, setKinematics, kinematicsRef,
    timelinePlaying, setTimelinePlaying, timelineSpeed, setTimelineSpeed,
    kinTrack, setKinTrack, kinT, setKinT, kinTRef, setSecT, secTRef,
    kinBookmarks, secBookmarks, setKinBookmarks, setSecBookmarks,
    modelBounds, secMin, secMax, activeSecT, suspSummary, kinResult, kinMarkers,
    inspectParts, inspectObjects, kinematicsVisible, applySectionT, applyKinematicsT,
    toggleTimelinePlay, stepTimeline, scrubTimeline, resetTimelineStart,
    toggleTimelineBookmark, removeTimelineBookmark, closeInspect, startInspect,
  } = useInspectionTimeline(p, objects, inspectionWorkspace)
  const startedWorkspaceModes = useRef(new Set<'section' | 'kinematics'>())
  useLayoutEffect(() => {
    if (!inspectionWorkspace) return
    setTimelinePlaying(false)
    if (!inspectionWorkspace.active || startedWorkspaceModes.current.has(inspectionWorkspace.mode)) return
    startedWorkspaceModes.current.add(inspectionWorkspace.mode)
    if (inspectionWorkspace.mode === 'section') {
      setSection((prev) => ({ ...prev, enabled: true, offset: Math.round(modelBounds.center[0]) }))
    } else {
      setKinematics((prev) => ({ ...prev, enabled: true }))
    }
  }, [inspectionWorkspace?.mode, inspectionWorkspace?.active, modelBounds.center[0]])
  const {
    assemblyOpen, assemblyProgress, setAssemblyProgress,
    assemblyPlan, assemblyDoneSet, currentAssemblyStep, assemblySummary,
    assemblyReportById, assemblyVisual,
    startAssembly, closeAssembly, jumpToAssemblyStep, stepAssemblyBy, jumpToNextAssemblyGroup,
    completeAndAdvanceAssembly, toggleAssemblyStepDone, toggleAssemblyGroupDone, resetAssemblyProgress,
  } = useAssemblyWalkthrough({
    project: p,
    objects,
    showTree: () => { if (!left && window.innerWidth > 1000) toggleLeft(true) },
    revealStep: (step, options) => {
      unfoldGroupForStep(step.groupKey)
      if (options?.activateSelectionTool) {
        switchTool('select')
        setMoveTarget('part')
      }
      select(new Set([step.id]))
      if (options?.focus) requestAnimationFrame(() => viewport.current?.frame(true))
    },
    message,
  })
  const physicalMirrors = useMemo(
    () => projectContinuousMirrors(p),
    [p.parts, p.joints, p.objects],
  )
  const showPhysicalMirrors = !assemblyOpen && !kinematicsVisible && physicalMirrors.byPhysicalId.size > 0
  const sceneCutProject = useMemo(() => showPhysicalMirrors
    ? { ...p, parts: physicalMirrors.parts, joints: physicalMirrors.joints }
    : { ...p, parts: EMPTY_SCENE_CUT_PARTS, joints: undefined },
    [p, physicalMirrors, showPhysicalMirrors],
  )
  const physicalCad = useJoints(sceneCutProject)
  useEffect(() => {
    if (!assemblyOpen || !currentAssemblyStep) return
    const el = treeListRef.current?.querySelector('.tree-row.asm-current')
    if (el instanceof HTMLElement) el.scrollIntoView({ block: 'nearest' })
  }, [assemblyOpen, currentAssemblyStep?.id])
  function unfoldGroupForStep(groupKey: string) {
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
  const {
    measureMode, measurePlane, measureOffset, measureItem, measurePoints, setMeasureItem,
    selectedMeasurementId, setSelectedMeasurementId, measurementPins, activeMeasurement,
    matchingMeasurementPin, currentReading, savedReadings, selectedPin, selectedReading, measurementOverlays,
    closeMeasurements, changeMeasurementMode, pinMeasurement, updateMeasurementPlane, updateMeasurementOffset,
    selectSavedMeasurement, refreshMeasurementBounds, onMeasureItem, onMeasurePoints,
  } = useMeasurementWorkflow({
    project: p,
    objects,
    hideOverlays: assemblyOpen || inspectOpen,
    commitPins: (measurements) => commit({ measurements }),
    viewDirection: () => viewport.current?.viewDirection(),
    clearViewport: () => viewport.current?.clear(),
    activateTool: (mode, clearSelection) => {
      switchTool(mode === 'points' ? 'measure' : 'select')
      if (clearSelection) select(emptySets())
    },
    prepareOpen: () => {
      setHideSceneObjects(false)
      closeAssembly()
      closeInspect()
      setPickMode('')
    },
    revealInspector: () => toggleRight(true),
    onClose: () => {
      setLeftTab('parts')
      reset()
    },
  })
  function openInspect() {
    if (openInspectionWorkspace && !inspectOpen) return openInspectionPage(openInspectionWorkspace)
    if (inspectOpen) return closeInspect()
    setHideSceneObjects(false)
    if (measureMode) closeMeasurements()
    closeAssembly()
    startInspect()
  }
  function openAssembly() {
    if (assemblyOpen) return closeAssembly()
    setHideSceneObjects(false)
    if (measureMode) closeMeasurements()
    closeInspect()
    switchTool('select')
    setPickMode('')
    startAssembly()
  }
  const hasAutoJoint = !!(p.joints?.some((r) => !r.ids))
  const selected = p.parts.filter((x) => sel.has(x.id)),
    selectedObjs = objects.filter((o) => sel.has(o.id)),
    single = selected.length === 1 && !selectedObjs.length ? selected[0] : undefined,
    singleObj = selectedObjs.length === 1 && !selected.length ? selectedObjs[0] : undefined
  const projectSelection = { project: p, ids: sel, selectedParts: selected, selectedObjects: selectedObjs, objects }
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
  const canAlignNode = Boolean(
    single && tool === 'select' && moveTarget === 'node' && activeNodeList.length === 1 &&
      nodeAlignmentAnchors(single).includes(active) && !assemblyOpen && !inspectOpen && !measureMode &&
      !tx.kind && !rotation && !noGL,
  )
  const activeAlignment =
    pickMode === 'alignNode' && canAlignNode && nodeAlignment &&
      nodeAlignment.source.part === single?.id && nodeAlignment.source.index === active &&
      nodeAlignment.revision === p.date
      ? nodeAlignment
      : undefined
  const scenePickMode = pickMode === 'alignNode' && !activeAlignment ? '' : pickMode
  useEffect(() => {
    if (pickMode === 'alignNode' && !activeAlignment) setPickMode('')
  }, [pickMode, activeAlignment])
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
  const sceneParts = useMemo(
    () => hideSceneObjects ? p.parts.filter((part) => !part.route) : p.parts,
    [hideSceneObjects, p.parts],
  )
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
  function startAlignment(plane: Plane) {
    if (!canAlignNode || !single) return
    viewport.current?.clear()
    setNodeAlignment({ plane, source: { part: single.id, index: active }, revision: p.date })
    setPickMode('alignNode')
  }
  function cancelAlignment() {
    setPickMode('')
  }
  function applyAlignment(target: PinRef) {
    if (!activeAlignment) return
    const { source, plane } = activeAlignment
    try {
      const change = alignPartNode(p, objects, source, target, plane)
      if (change) tx.commit(change)
      cancelAlignment()
      message(change ? 'Узел выровнен · ' + plane : 'Узлы уже на одной плоскости · ' + plane)
    } catch (error) {
      message(error instanceof Error ? error.message : 'Не удалось выровнять узел')
    }
  }
  const nodeAlignmentControl = canAlignNode && (
    <NodeAlignmentControl plane={activeAlignment?.plane} start={startAlignment} cancel={cancelAlignment} />
  )
  function openInspectionPage(openPage: () => void) {
    if (tx.kind || rotation || pickMode || penCount || tool !== 'select') {
      message('Сначала завершите текущее действие в редакторе')
      return
    }
    openPage()
  }
  function saveSelectionAsObject(name?: string) {
    if (tx.kind) return message('Сначала примените или отмените предварительное изменение')
    if (selectedObjs.some((object) => object.type === 'custom' ||
      object.sourcePartIds?.some((id) => !sel.has(id)))) {
      message('Выберите трубы и встроенные объекты без внешних зависимостей')
      return
    }
    const def = createCustomObjectFromSelection(name || `Свой объект ${customObjects.length + 1}`, selected, selectedObjs, p)
    onOpenCustomBuilder(def.id, def)
  }
  function commit(change: Partial<Project>, fromMcp = false) {
    try {
      tx.commit(change)
    } catch (error) {
      if (fromMcp) throw error
      message(error instanceof Error ? error.message : 'Не удалось сохранить изменение')
    }
  }
  function finishPreview(kind: 'slider' | 'corner', change?: Partial<Project>) {
    try {
      if (tx.apply(kind, change)) setFilletDraft(null)
    } catch (error) {
      message(error instanceof Error ? error.message : 'Не удалось применить изменение')
    }
  }
  function discardPreview() {
    tx.cancel()
    setFilletDraft(null)
  }
  function history(forward = false) {
    if (tx.kind) {
      if (forward) return
      if (filletDraft) cancelFillet()
      else discardPreview()
      return
    }
    if (!tx.travel(forward)) return
    reset()
    if (measureMode === 'points') setTool('measure')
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
    discardPreview()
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
    discardPreview()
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
  function toggleMeasurements() {
    if (measureMode) {
      closeMeasurements()
      return
    }
    setHideSceneObjects(false)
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
    setHideSceneObjects(false)
    const { parts, id } = createRoutePart(p, symmetry, draft, pos)
    commit({ parts })
    setPendingRoute(null)
    setNode(0)
    setMoveTarget('part')
    select(new Set([id]))
    setTool('select')
  }
  function finishObjectPlacement(result: ObjectPlacement) {
    setHideSceneObjects(false)
    if (result.noticeBeforeCommit) message(result.noticeBeforeCommit)
    commit(result.change)
    setPlacing(undefined)
    setPlacingTwoPoint(false)
    setRepositionId(null)
    if (result.resetNode) setNode(0)
    setMoveTarget('part')
    select(new Set([result.id]))
    setTool('select')
    if (result.notice) message(result.notice)
  }
  function addSceneObject(draft: SceneObjectDraft, pos: Coord, snapLink?: PlacementSnapLink) {
    finishObjectPlacement(placeSceneObject({ project: p, objects, symmetry }, draft, pos, snapLink))
  }
  function addByEndpoints(bot: Coord, top: Coord, botLink?: PlacementSnapLink, topLink?: PlacementSnapLink) {
    const result = placeByEndpoints({ project: p, objects, symmetry, placing, repositionId }, bot, top, botLink, topLink)
    if (!result) return
    if ('error' in result) message(result.error)
    else finishObjectPlacement(result)
  }
  function add(pts: Coord[], knots?: Knot[], closed?: boolean) {
    const { change, id, nodeIndex } = createDrawnPart(
      { project: p, symmetry, continuing, continueFromStart, pendingRoute, profile }, pts, knots, closed,
    )
    commit(change)
    extend(undefined)
    setPendingRoute(null)
    setContinueFromStart(false)
    setNode(nodeIndex)
    setMoveTarget('part')
    select(new Set([id]))
    setTool('select')
  }
  function mirrorSelection() {
    if (!sel.size) return
    const next = reflectedSelection(projectSelection, symmetry)
    if (!next) return message('Выбранные элементы уже лежат на плоскости симметрии')
    commit(next.change)
    select(next.ids)
    if (next.split) {
      setNode(0)
      message('Контур разделён по плоскости симметрии и связан зеркально')
    }
  }
  function unlinkSymmetry() {
    const change = detachedMirrors(projectSelection)
    if (!change) return
    commit(change)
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
    const prof = routeProfile(single.route, diameter, single.color)
    const mapped = p.parts.map((x) => (sel.has(x.id) ? { ...x, ...prof } : x))
    const synced = syncAll(mapped, p.parts, p.pins, sel)
    if (!synced.every(validPart)) return
    const nextObjects = p.links?.length
      ? syncObjectLinks(objects, objects, synced, p.parts, p.links, new Set(), sel)
      : objects
    tx.preview('slider', { ...p, parts: synced, objects: nextObjects !== objects ? nextObjects : p.objects })
  }
  function previewObjectParams(nextParams: Record<string, number>) {
    if (!singleObj) return
    const mapped = objects.map((o) => (sel.has(o.id) ? { ...o, params: nextParams } : o))
    const mirrored = syncObjectMirrors(mapped, sel)
    const synced = syncObjectLinks(mirrored, objects, p.parts, p.parts, p.links, sel, new Set())
    if (!synced.every(validSceneObject) || synced.some(o=>o.type==='chain' && validateObjectParams(o.type,o.params))) return
    tx.preview('slider', { ...p, parts: syncLinkedEndpoints(p.parts, synced, p.links), objects: synced.length ? synced : undefined })
  }
  function commitSliderUndo() {
    finishPreview('slider')
  }
  const sliderEvents = { onPointerCancel: discardPreview, onPointerUp: commitSliderUndo, onBlur: commitSliderUndo, onKeyUp: finishSliderKey }
  function finishSliderKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(e.key)) {
      commitSliderUndo()
    }
  }
  function ungroupSelection() {
    commit(groupSelection(projectSelection))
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
    commit(withoutSelection(projectSelection))
    reset()
  }
  function copy() {
    if (!sel.size) return
    const next = duplicateSelection(projectSelection, settings.plane === 'YZ')
    commit(next.change)
    select(next.ids)
  }
  function makeGroup(name: string) {
    commit(groupSelection(projectSelection, name))
  }
  function setElementsHidden(ids: Set<string>, hidden: boolean) {
    commit(changeVisibility(projectSelection, ids, hidden))
    select(new Set([...sel].filter((id) => !ids.has(id))))
  }
  function visibility(list: Part[], objList: SceneObject[] = []) {
    const ids = new Set([...list.map((x) => x.id), ...objList.map((o) => o.id)])
    setElementsHidden(ids, list.some((x) => !x.hidden) || objList.some((o) => !o.hidden))
  }
  function hideSelected() {
    if (!selected.length && !selectedObjs.length) return message('Выберите деталь или объект')
    setElementsHidden(new Set([...selected.map((x) => x.id), ...selectedObjs.map((o) => o.id)]), true)
  }
  function showAllElements() {
    setHideSceneObjects(false)
    const change = revealAll(projectSelection)
    if (change) commit(change)
  }
  const {
    startFillet, editExistingCorner, restoreExistingCorner, updateCornerDraft, clearCornerCut, applyFillet, cancelFillet,
  } = createCornerPreviewCommands({
    p, committedProject, sel, active, filletDraft, setFilletDraft, commit, select, setNode, message, discardPreview,
    preview: (next) => tx.preview('corner', next),
    applyPreview: (change) => finishPreview('corner', change),
    selectNodeTarget: () => setMoveTarget('node'),
  })
  const filletTarget = filletDraft ? null : findCornerTarget({
    parts: p.parts, single, selected, hasSelectedObjects: selectedObjs.length > 0, active, nodeMode: moveTarget === 'node',
  })
  const sceneVisibilityDisabled =
    (!objects.length && !p.parts.some((part) => part.route) && !hideSceneObjects) ||
    Boolean(tx.kind || rotation || pickMode || pendingRoute) || tool === 'place'
  function setSceneObjectsHidden(hidden: boolean) {
    if (hideSceneObjects === hidden) return
    if (hidden) {
      // Keep the frame selected, but deselect anything hidden by this view.
      if (selectedObjs.length || selected.some((part) => part.route)) {
        select(new Set(selected.filter((part) => !part.route).map((part) => part.id)))
        setNode(0)
        setMoveTarget('part')
      }
      setHoveredParam(null)
    }
    setHideSceneObjects(hidden)
  }
  function setSelection(ids: Set<string>) {
    if (hideSceneObjects && (objects.some((object) => ids.has(object.id)) ||
      p.parts.some((part) => part.route && ids.has(part.id)))) setHideSceneObjects(false)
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
  function axisSettings(next: Partial<Settings>, durable = false) {
    const s = { ...(durable ? viewSettings.working : settings), ...next }
    if (!(validGridStep(s.step) && Math.abs(s.height) <= 1e7)) {
      message('Проверьте шаг и высоту сетки')
      return
    }
    setViewSettings((prev) => patchEditorViewSettings(prev, next, durable))
  }
  const effectiveProfile = useMemo(
    () =>
      tool === 'pen' && pendingRoute
        ? routeProfile(pendingRoute.kind, pendingRoute.diameter, pendingRoute.color)
        : profile,
    [tool, pendingRoute, profile],
  )
  const inspectCuts = useMemo(() => {
    if (!kinematicsVisible || !cad.cuts.size) return cad.cuts
    const cuts = new Map(cad.cuts)
    inspectParts.forEach((part, i) => {
      if (part !== p.parts[i]) cuts.delete(part.id)
    })
    return cuts
  }, [kinematicsVisible, cad.cuts, inspectParts, p.parts])
  const state = {
    ...settings,
    projection3d,
    cuts: inspectCuts,
    physicalMirrors: showPhysicalMirrors ? physicalMirrors : undefined,
    physicalCuts: showPhysicalMirrors ? physicalCad.cuts : undefined,
    mirrorRules: showPhysicalMirrors ? p.joints : undefined,
    parts: inspectParts,
    objects: inspectObjects,
    hideSceneObjects,
    selected: sel,
    tool,
    profile: effectiveProfile,
    placing,
    placingTwoPoint,
    symmetry,
    pickMode: scenePickMode,
    gizmoSpace,
    moveTarget,
    pins: p.pins ?? EMPTY_PINS,
    links: p.links ?? EMPTY_LINKS,
    constructionPoints: template?.points,
    section: inspectionWorkspace && (!inspectOpen || inspectTab !== 'section') ? undefined : section,
    assembly: assemblyVisual,
    measurementOverlays,
    measurePlane,
    measureNavigate: Boolean(inspectionWorkspace) || measureMode === 'navigate',
    selectedMeasurementId,
    onMeasureItem,
    onMeasurePoints,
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
    diagnosticPoints,
    onCornerEdit: (partId: string, cornerId: string) => editExistingCorner(partId, cornerId),
    select: setSelection,
    add,
    addObject: (
      pos: Coord,
      snapLink?: { fromNode: string; fromSnapId?: string; to: ObjectLinkNode; toLabel: string; toName: string },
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
    onCameraView: (view: CameraView) => setViewSettings((prev) => changeCameraView(prev, view)),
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
      const keepPosition = pickMode === 'linkObjectKeepPos'
      setPickMode('')
      if (!target) return
      const result = linkScenePick(p, objects, target, { kind, id: targetId }, {
        keepPosition,
        activeNode: moveTarget === 'node' ? active : undefined,
      })
      if (result.change) commit(result.change)
      if (result.notice) message(result.notice)
    },
    onTogglePlatePart: (partId: string) => {
      const target = objects.find((o) => sel.has(o.id) && o.type === 'skid_plate')
      if (!target) return
      const result = toggleSkidPlateBoundary(target, partId, p.parts, objects)
      commit(result.change)
      message(result.notice)
    },
    onAlignmentPick: applyAlignment,
    onPickCancel: () => setPickMode(''),
  }
  useEditorViewport(canvas, viewport, state, () => setNoGL(true), () => clearTimeout(timeout.current))
  // Read geometry after updating the viewport, including temporary inspection geometry.
  useLayoutEffect(() => {
    const all = viewport.current?.allMeasurementBounds()
    if (all) refreshMeasurementBounds(all)
  }, [measurementPins, measureMode, measureItem, measurePoints, inspectParts, inspectObjects, inspectCuts, physicalCad.cuts, physicalMirrors, showPhysicalMirrors, refreshMeasurementBounds])
  useEditorShortcuts({
    modalOpen: Boolean(modal),
    draftKind: tx.kind,
    measureMode,
    hasPickMode: Boolean(scenePickMode),
    hasFilletDraft: Boolean(filletDraft),
    inspectOpen,
    rotating: Boolean(rotation),
    assemblyOpen,
    hasSelection: sel.size > 0,
    renameTarget: wholeGroup ? 'groupName' : single ? 'partName' : singleObj ? 'objectName' : undefined,
    canRemoveNode: Boolean(single && moveTarget === 'node'),
  }, {
    history,
    cancelPreview: () => { if (filletDraft) cancelFillet(); else discardPreview() },
    closeMeasurements,
    frameSelection: () => viewport.current?.frame(true),
    showAll: showAllElements,
    hideSelection: hideSelected,
    toggleLines: () => axisSettings({ lines: !settings.lines }),
    toggleSnap: () => axisSettings({ snap: !settings.snap }),
    handleViewportKey: (event) => viewport.current?.key(event) ?? false,
    cancelPick: () => setPickMode(''),
    applyFillet,
    toggleTimeline: toggleTimelinePlay,
    stepTimeline,
    completeAssemblyStep: completeAndAdvanceAssembly,
    stepAssembly: stepAssemblyBy,
    selectVisible: () => setSelection(new Set([
      ...sceneParts.filter((part) => !part.hidden).map((part) => part.id),
      ...(hideSceneObjects ? [] : visibleObjects.map((object) => object.id)),
    ])),
    ungroup: ungroupSelection,
    openModal: open,
    switchTool,
    beginTransform: (rotate) => {
      if (sel.size) viewport.current?.begin(rotate)
      else message('Выберите деталь или группу')
    },
    copy,
    removeNode,
    remove,
  }, inspectionWorkspace)
  async function exportFile(format: string) {
    try {
      assertExportReady(committedProject, format, { ...cad, hasPreview: Boolean(tx.kind), busy: Boolean(busy) })
    } catch (error) {
      message(error instanceof Error ? error.message : 'Экспорт недоступен')
      return
    }
    setBusy(format)
    setStepProgress(0)
    try {
      await export3d(committedProject, format, cad.cuts, setStepProgress, cad)
      open('')
    } catch (e) {
      message(e instanceof Error ? e.message : 'Ошибка экспорта')
      open('')
    } finally {
      setBusy('')
    }
  }
  const close = () => open('')
  function initialName(target: EditorNameTarget) {
    switch (target) {
      case 'name':
        return p.name
      case 'groupName':
        return p.groups[wholeGroup!]
      case 'partName':
        return single!.name
      case 'objectName':
        return singleObj!.name
      case 'group':
        return 'Группа ' + (Object.keys(p.groups).length + 1)
    }
  }
  function saveName(target: EditorNameTarget, name: string) {
    switch (target) {
      case 'name':
        commit({ name })
        break
      case 'groupName':
        commit({ groups: { ...p.groups, [wholeGroup!]: name } })
        break
      case 'partName':
        patch({ name })
        break
      case 'objectName':
        patchObjects({ name })
        break
      case 'group':
        makeGroup(name)
        break
    }
    close()
  }
  function orientView(view: CameraView) {
    if (viewport.current) viewport.current.orient(view)
    else setViewSettings((prev) => changeCameraView(prev, view))
  }
  function positionOnPlane(): Coord {
    const pos: Coord = [0, 0, 0]
    pos[normal(settings.plane)] = settings.height
    return pos
  }
  function startCatalogPlacement(draft: Omit<SceneObject, 'id' | 'pos'>, twoPoint: boolean) {
    setHideSceneObjects(false)
    close()
    switchTool('place')
    setRepositionId(null)
    if (!twoPoint) setPlacingTwoPoint(false)
    setPlacing(draft)
    if (twoPoint) setPlacingTwoPoint(true)
  }
  function startCatalogRoute(draft: RouteDraft) {
    setHideSceneObjects(false)
    close()
    if (tool === 'pen') {
      viewport.current?.clear()
      extend(undefined)
      setContinueFromStart(false)
    }
    setPendingRoute(draft)
    switchTool('pen')
  }
  const cadSummary = {
    warnings: cad.warnings,
    pending: cad.pending,
    progress: cad.progress,
    planCount: cad.plan.count,
    mitres: cad.plan.mitres,
    notches: cad.plan.notches,
    caps: cad.plan.caps,
  }
  const lastCommittedCad = useRef(cadSummary)
  useLayoutEffect(() => {
    if (!tx.kind) lastCommittedCad.current = cadSummary
  })
  useMcpEditorPort(registerMcpEditor, {
    assertNoPreview: tx.assertIdle,
    getProject: () => committedProject,
    getCadState: () => tx.kind ? lastCommittedCad.current : cadSummary,
    commit: change => flushSync(() => commit(change,true)),
    workspace: (params) => {
      if (Object.keys(params).length) tx.assertIdle()
      const { selection, symmetry: enabled, mirrorAxis, mirrorOrigin, ...patch } = params
      // A height-only command refers to the plane reported by the workspace getter.
      const workingPatch = patch.height !== undefined && patch.plane === undefined
        ? { ...patch, plane: settings.plane }
        : patch
      const changesWorkingPlane = workingPatch.plane !== undefined
      const next = { ...(changesWorkingPlane ? viewSettings.working : settings), ...workingPatch }
      if (Math.abs(next.height)>1e7 || next.step<0.001 || next.step>1e5) throw Error('Проверьте высоту и шаг сетки')
      if (selection?.some(id=>!p.parts.some(t=>t.id===id)&&!objects.some(o=>o.id===id))) throw Error('Деталь не найдена')
      const sym = {enabled:enabled??symmetry.enabled,axis:mirrorAxis??symmetry.axis,origin:mirrorOrigin??symmetry.origin}
      if(Object.keys(params).length)flushSync(()=>{
        if(Object.keys(workingPatch).length)axisSettings(workingPatch, changesWorkingPlane)
        setSymmetry(sym)
        if(selection)setSelection(new Set(selection))
      })
      return {...next,symmetry:sym,selection:selection??[...sel]}
    },
    exportModel: async format => {
      assertExportReady(committedProject, format, { ...cad, hasPreview: Boolean(tx.kind), busy: Boolean(busy) })
      setBusy(format)
      setStepProgress(0)
      try { await export3d(committedProject,format,cad.cuts,setStepProgress,cad) }
      finally { setBusy('') }
    },
    fillet: createMcpCornerCommand(committedProject, tx.assertIdle, (change) => flushSync(() => commit(change, true))),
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
      tx.assertIdle()
      const next={...(reset?defaultSectionConfig():section),...patch,enabled:patch.enabled??!reset}
      flushSync(()=>{
        setTimelinePlaying(false)
        setInspectOpen(true)
        setInspectTab('section')
        setSection(next)
      })
    },
    timeline: (args) => {
      tx.assertIdle()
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
    select: ids => { tx.assertIdle(); setSelection(ids) },
    orient: (view) => { tx.assertIdle(); flushSync(() => orientView(view)) },
    frame: (focusSelected = true) => { tx.assertIdle(); viewport.current?.frame(focusSelected) },
    screenshot: () => viewport.current?.screenshot() ?? null,
    notify: message,
    undo: () => { tx.assertIdle(); history(false) },
    redo: () => { tx.assertIdle(); history(true) },
    getHistoryState: () => ({ undoCount: hist.undo.length, redoCount: hist.redo.length }),
    getKinematics: () => kinematicsRef.current,
    setKinematics: (patch) => {
      tx.assertIdle()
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
  })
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
  const inspectionControls = inspectTab === 'section' ? (
    <EditorSectionPanel
      section={section}
      bounds={{ min: secMin, max: secMax }}
      onEnabledChange={(checked) => {
        if (!checked) setTimelinePlaying(false)
        setSection((prev) => ({ ...prev, enabled: checked }))
      }}
      onAxisChange={(axis) => {
        setTimelinePlaying(false)
        secTRef.current = 0.5
        setSecT(0.5)
        const idx = axis === 'Y' ? 1 : axis === 'Z' ? 2 : 0
        setSection((prev) => ({ ...prev, enabled: true, axis, offset: Math.round(modelBounds.center[idx]) }))
      }}
      onOffsetChange={(offset) => {
        setTimelinePlaying(false)
        setSection((prev) => ({ ...prev, enabled: true, offset }))
      }}
      onOptionsChange={(options) => setSection((prev) => ({ ...prev, ...options }))}
      reset={() => {
        setTimelinePlaying(false)
        secTRef.current = 0.5
        setSecT(0.5)
        setSection((prev) => ({
          ...defaultSectionConfig(), enabled: prev.enabled, offset: Math.round(modelBounds.center[0]),
        }))
      }}
      close={inspectionWorkspace ? undefined : closeInspect}
    />
  ) : (
    <EditorKinematicsPanel
      kinematics={kinematics}
      suspension={suspSummary}
      telemetry={kinResult.telemetry}
      playing={timelinePlaying && inspectTab === 'kinematics'}
      changeBump={(corner, bump) => {
        setTimelinePlaying(false)
        setKinematics((prev) => {
          if (corner === 'swingarm') return { ...prev, enabled: true, rearLeft: bump, rearRight: bump }
          const next = { ...prev, enabled: true, [corner]: bump }
          if (prev.linkFront && corner === 'frontLeft') next.frontRight = bump
          if (prev.linkFront && corner === 'frontRight') next.frontLeft = bump
          if (prev.linkRear && corner === 'rearLeft') next.rearRight = bump
          if (prev.linkRear && corner === 'rearRight') next.rearLeft = bump
          return next
        })
      }}
      linkAxle={(axle, linked) =>
        setKinematics((prev) =>
          axle === 'front'
            ? { ...prev, linkFront: linked, ...(linked ? { frontRight: prev.frontLeft } : {}) }
            : { ...prev, linkRear: linked, ...(linked ? { rearRight: prev.rearLeft } : {}) },
        )
      }
      applyPreset={(preset) => {
        setTimelinePlaying(false)
        setKinTrack(preset)
        const position = preset === 'roll' ? 0.75 : 0.25
        kinTRef.current = position
        setKinT(position)
        const values =
          preset === 'bump' ? { frontLeft: 80, frontRight: 80, rearLeft: 80, rearRight: 80 }
            : preset === 'diagonal' ? { frontLeft: 85, frontRight: -45, rearLeft: -45, rearRight: 85 }
              : { frontLeft: -60, frontRight: 60, rearLeft: -60, rearRight: 60 }
        setKinematics((prev) => ({ ...prev, enabled: true, ...values }))
      }}
      togglePlay={toggleTimelinePlay}
      reset={() => {
        setTimelinePlaying(false)
        kinTRef.current = 0
        setKinT(0)
        setKinematics((prev) => ({
          ...defaultKinematicsConfig(), enabled: true, linkFront: prev.linkFront, linkRear: prev.linkRear,
        }))
      }}
      close={inspectionWorkspace ? undefined : closeInspect}
    />
  )
  return (
    <div className={inspectionWorkspace ? 'editor editor-inspection-workspace' : 'editor'}>
      {!inspectionWorkspace && <EditorHeader
        projectName={p.name}
        iconsOnly={toolbarIconsOnly && !template}
        template={template ? { show: template.showInspector, toggle: template.toggleInspector } : undefined}
        failed={failed}
        back={back}
        rename={() => open('name')}
        mcpStatus={mcpStatus}
        mcpLogCount={mcpLogCount}
        onOpenMcp={onOpenMcp}
        left={left}
        toggleList={() => toggleLeft(!left)}
        history={{
          pen: tool === 'pen',
          canUndo: tool === 'pen' ? Boolean(penCount) : Boolean(tx.kind || hist.undo.length),
          canRedo: tool === 'pen' ? Boolean(viewport.current?.canRedoPen()) : !tx.kind && !!hist.redo.length,
          undoCount: hist.undo.length,
          redoCount: hist.redo.length,
          undo: () => (tool === 'pen' ? viewport.current?.undoPen() : history()),
          redo: () => (tool === 'pen' ? viewport.current?.redoPen() : history(true)),
        }}
        measureMode={Boolean(measureMode)}
        toggleMeasurements={() => toggleMeasurements()}
        assemblyOpen={assemblyOpen}
        assemblySummary={assemblySummary}
        openAssembly={openAssembly}
        inspectOpen={inspectOpen}
        openInspect={openInspect}
        showKeys={() => open('keys')}
        showHelp={() => open('help')}
        openReport={openReport}
        openPhoto={openPhoto && (() => openInspectionPage(openPhoto))}
        openExport={() => open('export')}
      />}
      {!inspectionWorkspace && <EditorToolbar
        hidden={Boolean(assemblyOpen || measureMode)}
        left={left}
        right={right}
        toggleLeft={() => {
          toggleLeft(!left)
          if (window.innerWidth <= 760) toggleRight(false)
        }}
        toggleRight={() => {
          toggleRight(!right)
          if (window.innerWidth <= 760) toggleLeft(false)
        }}
        tool={tool}
        switchTool={switchTool}
        addingObject={modal === 'addObject' || tool === 'place'}
        addObject={() => open('addObject')}
        hasSelection={sel.size > 0}
        rotating={Boolean(rotation)}
        moveSelection={() => viewport.current?.begin(false)}
        rotateSelection={() =>
          rotation ? viewport.current?.clear() : viewport.current?.begin(true, -1, undefined, true)
        }
        duplicateSelection={copy}
        removeSelection={remove}
        settings={settings}
        axisSettings={axisSettings}
        projection3d={projection3d}
        setProjection3d={changeProjection3d}
        iconsOnly={toolbarIconsOnly}
        setIconsOnly={setToolbarIconsOnly}
        viewPresets={
          !inspectOpen && !template
            ? {
                objectsHidden: hideSceneObjects,
                visibilityDisabled: sceneVisibilityDisabled,
                setObjectsHidden: setSceneObjectsHidden,
                cutsDisabled: Boolean(tx.kind || rotation || pickMode) || tool !== 'select',
                openCutReview: openReport,
              }
            : undefined
        }
        symmetric={symmetry.enabled}
        toggleSymmetry={() => {
          setPickMode('')
          setSymmetry((prev) => ({ ...prev, enabled: !prev.enabled }))
        }}
        hasAutoJoint={hasAutoJoint}
        jointStatus={
          p.joints?.length
            ? {
                warnings: cad.warnings.length,
                pending: cad.pending,
                progress: cad.progress,
                joints: cad.plan.count,
                caps: cad.plan.caps,
              }
            : undefined
        }
        toggleAutoJoint={toggleAutoJoint}
        openJoints={() => open('joints')}
      />}
      <main
        aria-label={inspectionWorkspace ? (inspectTab === 'section' ? 'Сечение' : 'Кинематика') : undefined}
        ref={workRef}
        className={'work' + (resizingPanel ? ' is-resizing' : '')}
        style={
          {
            '--tree-w': `${leftWidth}px`,
            '--inspector-w': `${rightWidth}px`,
          } as CSSProperties
        }
      >
        {!inspectionWorkspace && left && (
          <aside className="tree">
            {assemblyOpen ? (
              <EditorAssemblyTree
                plan={assemblyPlan}
                summary={assemblySummary}
                selected={sel}
                currentStep={currentAssemblyStep}
                doneSet={assemblyDoneSet}
                fold={fold}
                foldSections={foldSections}
                collapse={collapse}
                setFoldSections={setFoldSections}
                listRef={treeListRef}
                toggleGroupDone={toggleAssemblyGroupDone}
                toggleStepDone={toggleAssemblyStepDone}
                jumpToStep={jumpToAssemblyStep}
              />
            ) : (
              <>
                <EditorTreeTabs
                  tab={leftTab}
                  partCount={p.parts.length + objects.length}
                  measurementCount={savedReadings.length}
                  chooseTab={setLeftTab}
                />
                {leftTab === 'measurements' ? (
                  <EditorMeasurementsTree
                    active={Boolean(measureMode)}
                    readings={savedReadings}
                    selectedMeasurementId={selectedMeasurementId}
                    activate={toggleMeasurements}
                    start={(mode) => {
                      if (!measureMode) toggleMeasurements()
                      changeMeasurementMode(mode)
                    }}
                    select={(id) => {
                      const pin = measurementPins.find((item) => item.id === id)
                      if (pin) selectSavedMeasurement(pin)
                    }}
                    remove={(id) => {
                      if (selectedMeasurementId === id) setSelectedMeasurementId(undefined)
                      commit({ measurements: measurementPins.filter((entry) => entry.id !== id) })
                    }}
                    removeAll={() => {
                      setSelectedMeasurementId(undefined)
                      commit({ measurements: [] })
                    }}
                  />
                ) : (
                  <EditorPartsTree
                    parts={sceneParts}
                    groups={p.groups}
                    objects={hideSceneObjects ? EMPTY_OBJECTS : objects}
                    selected={sel}
                    wholeGroup={wholeGroup}
                    fold={fold}
                    foldSections={foldSections}
                    collapse={collapse}
                    setFoldSections={setFoldSections}
                    pick={pick}
                    visibility={visibility}
                    group={() => open('group')}
                    ungroup={ungroupSelection}
                    rename={(id, kind) => {
                      setSelection(new Set([id]))
                      open(kind === 'part' ? 'partName' : 'objectName')
                    }}
                    addLine={() => switchTool('line')}
                    addObject={(tab) => {
                      changeAddTab(tab)
                      open('addObject')
                    }}
                  />
                )}
              </>
            )}
            {template?.leftFooter}
          </aside>
        )}
        {!inspectionWorkspace && left && (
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
        <EditorViewport canvas={canvas} inspecting={inspectOpen} showLines={settings.lines}>
          <EditorViewportControls
            settings={settings}
            cameraView={viewSettings.view}
            axisSettings={axisSettings}
            orient={orientView}
            frameSelection={() => viewport.current?.frame(true)}
            showMeasurementSettings={Boolean(measureMode) && !assemblyOpen}
            objectVisibility={
              !assemblyOpen && !measureMode && !inspectOpen && !template
                ? {
                    hidden: hideSceneObjects,
                    disabled: sceneVisibilityDisabled,
                    toggle: () => setSceneObjectsHidden(!hideSceneObjects),
                  }
                : undefined
            }
          />
          {pickMode === 'plateLines' && (
            <EditorScenePickNotice
              mode={{ kind: 'plate', partCount: singleObj?.sourcePartIds?.length ?? 0 }}
              done={() => setPickMode('')}
            />
          )}
          {(pickMode === 'linkObject' || pickMode === 'linkObjectKeepPos') && singleObj && (
            <EditorScenePickNotice
              mode={{ kind: pickMode === 'linkObjectKeepPos' ? 'fixed-link' : 'link', objectName: singleObj.name }}
              done={() => setPickMode('')}
            />
          )}
          {!inspectionWorkspace && !assemblyOpen && symmetry.enabled && (
            <EditorSymmetryControls
              symmetry={symmetry}
              setAxis={(axis) => setSymmetry((prev) => ({ ...prev, axis }))}
              setOrigin={(origin) => setSymmetry((prev) => ({ ...prev, origin }))}
              pickingOrigin={pickMode === 'symmetry'}
              toggleOriginPicking={() => setPickMode((mode) => (mode === 'symmetry' ? '' : 'symmetry'))}
              mirror={sel.size > 0 ? mirrorSelection : undefined}
            />
          )}
          {noGL && <EditorNoWebGLNotice />}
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
          {inspectOpen && !inspectionWorkspace && (
            <EditorInspectionPanel
              tab={inspectTab}
              chooseTab={(tab) => {
                setTimelinePlaying(false)
                setInspectTab(tab)
                if (tab === 'kinematics') setKinematics((prev) => ({ ...prev, enabled: true }))
              }}
              close={closeInspect}
            >
              {inspectionControls}
            </EditorInspectionPanel>
          )}
          {note && <div className="toast warning">{note}</div>}
          {rotation ? (
            <EditorRotationPanel
              rotation={rotation}
              allRound={selected.length > 0 && selected.every((part) => part.round)}
              chooseAxis={(axis) => viewport.current?.chooseAxis(axis)}
              inputAngle={(angle) => viewport.current?.rotationInput(angle)}
              cancel={() => viewport.current?.clear()}
              finish={() => viewport.current?.finish()}
            />
          ) : (
            <>
              {!assemblyOpen && sel.size > 0 && tool === 'select' && !scenePickMode && (
                <EditorMoveControls
                  gizmoSpace={gizmoSpace}
                  setGizmoSpace={setGizmoSpace}
                  refEdgeName={refEdgeName}
                  chooseReferenceEdge={() => setPickMode('refEdge')}
                  moveTarget={moveTarget}
                  part={single ? {
                    move: setMoveTarget,
                    bind: canBindNode ? { count: coincident.length, apply: bindCurrentNode } : undefined,
                  } : undefined}
                  object={singleObj ? { value: singleObj, parts: p.parts, activeNode: active, selectNode } : undefined}
                  unbind={hasSelectedPin ? unbindSelection : undefined}
                />
              )}
              {!inspectOpen && (
                <EditorStageHint
                  pickMode={scenePickMode}
                  alignmentPlane={activeAlignment?.plane}
                  cancelAlignment={cancelAlignment}
                  status={status}
                  tool={tool}
                  pendingRouteName={pendingRoute?.name}
                  placingName={placing?.name}
                  showLines={settings.lines}
                  snap={settings.snap}
                  selection={sel.size > 0}
                  hasItems={Boolean(p.parts.length || objects.length)}
                  assembly={assemblyOpen && currentAssemblyStep ? {
                    current: currentAssemblyStep.stepIndex + 1,
                    total: assemblySummary.total,
                    name: currentAssemblyStep.name,
                  } : undefined}
                  penCount={penCount}
                  undoPen={() => viewport.current?.undoPen()}
                  finishPen={() => viewport.current?.finishPen()}
                  reset={reset}
                />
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
        </EditorViewport>
        {inspectionWorkspace && (
          <aside className="inspection-workspace-controls" aria-label="Настройки режима">
            <h2>{inspectTab === 'section' ? 'Сечение' : 'Кинематика'}</h2>
            {inspectionControls}
          </aside>
        )}
        {!inspectionWorkspace && (right || measureMode) && !assemblyOpen && (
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
        {!inspectionWorkspace && (right || measureMode) && !assemblyOpen && (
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
            ) : template?.showInspector ? (
              template.inspector
            ) : (
              <>
                {(tool !== 'select' || sel.size > 0) && (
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
                )}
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
                  <PlacementInspector
                    placing={placing}
                    custom={custom}
                    setCustom={setCustom}
                    place={() => viewport.current?.place(custom)}
                    reset={reset}
                  />
                ) : singleObj ? (
                  (() => {
                    const normParams = normalizeObjectParams(singleObj.type, singleObj.params, singleObj.customId)
                    const plateFrame =
                      singleObj.type === 'skid_plate' ? resolveSkidPlateFrame(singleObj, p.parts) : null
                    const isLinkedPlate = singleObj.type === 'skid_plate' && Boolean(singleObj.sourcePartIds?.length)
                    const chainMates = centers.map((label) =>
                      objects.find((o) => o.id === driveTarget(p.links, singleObj.id, label)?.id),
                    )
                    function repositionObject() {
                      const { id, pos: _pos, ...draft } = singleObj!
                      switchTool('place')
                      setRepositionId(id)
                      setPlacing(draft)
                      setPlacingTwoPoint(true)
                    }
                    return (
                      <>
                        <ObjectIdentityInspector
                          singleObj={singleObj}
                          parts={p.parts}
                          mirrorPeerName={objMirrorPeer?.name}
                          rename={() => open('objectName')}
                          onOpenCustomBuilder={onOpenCustomBuilder}
                          unlinkSymmetry={unlinkSymmetry}
                        />
                        {singleObj.type === 'skid_plate' && (
                          <PlateBoundaryInspector
                            singleObj={singleObj}
                            parts={p.parts}
                            normParams={normParams}
                            plateFrame={plateFrame}
                            isPicking={pickMode === 'plateLines'}
                            setPicking={(on) => setPickMode(on ? 'plateLines' : '')}
                            patchObjects={patchObjects}
                          />
                        )}
                        <section>
                          {(singleObj.type === 'sprocket' || singleObj.type === 'chain') && (
                            <DriveInspector
                              singleObj={singleObj}
                              normParams={normParams}
                              objects={objects}
                              links={p.links}
                              chainMates={chainMates}
                              moveTarget={moveTarget}
                              active={active}
                              selectNode={selectNode}
                              patchObjects={patchObjects}
                              onLinks={(links) => commit({ links })}
                              reposition={repositionObject}
                            />
                          )}
                          <ObjectParameterFields
                            singleObj={singleObj}
                            chainMates={chainMates}
                            patchObjects={patchObjects}
                            previewObjectParams={previewObjectParams}
                            setHoveredParam={setHoveredParam}
                            message={message}
                            sliderEvents={sliderEvents}
                          />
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
                            {singleObj.type === 'shock' && (
                              <ShockInspector
                                singleObj={singleObj}
                                active={active}
                                moveTarget={moveTarget}
                                selectNode={selectNode}
                                reposition={repositionObject}
                                onFit={(fitted) =>
                                  commit({
                                    objects: syncObjectMirrors(
                                      objects.map((o) => (o.id === fitted.id ? fitted : o)),
                                      new Set([fitted.id]),
                                    ),
                                  })
                                }
                              />
                            )}
                            <ObjectTransformInspector
                              singleObj={singleObj}
                              parts={p.parts}
                              active={active}
                              moveTarget={moveTarget}
                              selectNode={selectNode}
                              patchObjects={patchObjects}
                            />
                            <ObjectLinksInspector
                              singleObj={singleObj}
                              objects={objects}
                              parts={p.parts}
                              links={p.links}
                              pickMode={pickMode}
                              setPickMode={setPickMode}
                              unbindSelection={unbindSelection}
                              onLinks={(links) => commit({ links })}
                              message={message}
                            />
                          </>
                        )}
                        <AppearanceInspector
                          color={singleObj.color}
                          opacity={singleObj.opacity}
                          onColor={(color) => patchObjects({ color })}
                          onOpacity={(opacity) => patchObjects({ opacity })}
                        />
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
                    <AppearanceInspector
                      color={selectedObjs[0].color}
                      opacity={selectedObjs[0].opacity}
                      onColor={(color) => patchObjects({ color })}
                      onOpacity={(opacity) => patchObjects({ opacity })}
                    />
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
                      {!template && (
                        <button
                          className="btn wide"
                          disabled={!!tx.kind}
                          onClick={() => saveSelectionAsObject(wholeGroup ? p.groups[wholeGroup] : undefined)}
                        >
                          <Blocks size={16} />
                          Сохранить как свой объект
                        </button>
                      )}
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
                        {single && <PartLengthField single={single} patch={patch} message={message} />}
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
                                ? 'Симметрия (' + axes[single.mirror.axis] + '): ' + (mirrorPeer?.name ?? '')
                                : 'Есть связанные по симметрии детали'}
                            </span>
                            {canSnapToSymmetry && (
                              <button className="btn wide" onClick={snapNodeToSymmetry}>
                                <Magnet />
                                Привязать узел к оси симметрии
                              </button>
                            )}
                            {single && physicalMirrors.bySourceId.has(single.id) ? (
                              <small>Цельная деталь на плоскости зеркала. Зеркальное редактирование остаётся.</small>
                            ) : canMergeMirror && (
                              <button className="btn wide" onClick={mergeWithMirror} title="Сливает контуры и снимает зеркальную связь">
                                <Link2 />
                                Слить контуры без симметрии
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
                      <PenGuide
                        continuing={!!continuing}
                        penCount={penCount}
                        finish={(closed) => viewport.current?.finishPen(closed)}
                      />
                    )}
                    {single?.route ? (
                      <RouteInspector
                        single={single}
                        patch={patch}
                        message={message}
                        setHoveredPartParam={setHoveredPartParam}
                        previewRouteDiameter={previewRouteDiameter}
                        sliderEvents={sliderEvents}
                      />
                    ) : (
                      <ProfileInspector
                        current={current}
                        mixed={selected.some((x) => spec(x, 3) !== spec(current, 3))}
                        single={single}
                        rotation={rotation}
                        applyProfile={applyProfile}
                        patch={patch}
                        setHoveredPartParam={setHoveredPartParam}
                      />
                    )}
                    <AppearanceInspector color={current.color} onColor={(color) => applyProfile({ color })} />
                    {single && !single.route && tool === 'select' && moveTarget === 'node' &&
                      activeNodeList.length === 1 && !tx.kind && !inspectOpen && !template && (
                      <FrameNodeDiagnostics
                        key={single.id + ':' + active}
                        part={single}
                        index={active}
                        parts={p.parts}
                        pins={p.pins ?? EMPTY_PINS}
                        plane={settings.plane}
                        onHighlight={setDiagnosticPoints}
                      />
                    )}
                    {single && knot && (
                      <section className="pen-edit">
                        {filletDraft ? (
                          <CornerDraftInspector
                            filletDraft={filletDraft}
                            updateCornerDraft={updateCornerDraft}
                            applyFillet={applyFillet}
                            cancelFillet={cancelFillet}
                            restoreExistingCorner={restoreExistingCorner}
                          />
                        ) : moveTarget === 'node' && activeNodeList.length > 1 ? (
                          <SelectedKnotsInspector
                            single={single}
                            active={active}
                            activeNodeList={activeNodeList}
                            activeNodeSet={activeNodeSet}
                            selectNode={selectNode}
                            patch={patch}
                            begin={(rotate) => viewport.current?.begin(rotate)}
                            setSelectedKnotsSmooth={setSelectedKnotsSmooth}
                            removeNode={removeNode}
                          />
                        ) : (
                          <>
                            <ActiveKnotInspector
                              single={single}
                              active={active}
                              activeNodeSet={activeNodeSet}
                              knot={knot}
                              selectNode={selectNode}
                              patch={patch}
                              setKnot={setKnot}
                              editExistingCorner={editExistingCorner}
                              restoreExistingCorner={restoreExistingCorner}
                            />
                            {nodeAlignmentControl}
                            {filletTarget && renderFilletButton(filletTarget)}
                            {(knot.in || knot.out) && (
                              <p>Потяните жёлтый маркер. С Alt направляющие двигаются независимо.</p>
                            )}
                            <PathTopologyInspector
                              active={active}
                              closed={!!single.closed}
                              pointCount={single.pts.length}
                              removeNode={removeNode}
                              insert={() => {
                                const next = insertPathNode(single, active, p.pins)
                                patch(next.changes, next.pins)
                                setNode(next.index)
                              }}
                              open={() => {
                                const next = openPathNode(single, active, p.pins)
                                patch(next.changes, next.pins)
                                setNode(0)
                                message('Контур разомкнут в узле ' + (active + 1))
                              }}
                              split={() => {
                                const next = splitPathNode(single, active, p)
                                commit(next.changes)
                                select(new Set([next.secondId]))
                                setNode(0)
                              }}
                              close={() => {
                                const next = closePathNodes(single, p.pins)
                                patch(next.changes, next.pins)
                              }}
                            >
                              <PinInspectorActions
                                pinSize={activePin?.nodes.length}
                                canBind={canBindNode}
                                coincidentCount={coincident.length}
                                bindCurrentNode={bindCurrentNode}
                                unbindSelection={unbindSelection}
                              />
                            </PathTopologyInspector>
                          </>
                        )}
                      </section>
                    )}
                    {single && !single.knots && (
                      <section>
                        <CurvePointsInspector
                          single={single}
                          active={active}
                          activeNodeList={activeNodeList}
                          activeNodeSet={activeNodeSet}
                          selectNode={selectNode}
                          patch={patch}
                          begin={(rotate) => viewport.current?.begin(rotate)}
                          moveTarget={moveTarget}
                        />
                        {nodeAlignmentControl}
                        <PinInspectorActions
                          pinSize={activePin?.nodes.length}
                          canBind={canBindNode}
                          coincidentCount={coincident.length}
                          bindCurrentNode={bindCurrentNode}
                          unbindSelection={unbindSelection}
                        />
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
                      <ConstructionInspector
                        switchTool={switchTool}
                        add={(tab) => {
                          changeAddTab(tab)
                          open('addObject')
                        }}
                      />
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
                        {!template && (
                          <button
                            className="btn wide"
                            disabled={!!tx.kind}
                            onClick={() => saveSelectionAsObject(wholeGroup ? p.groups[wholeGroup] : single?.name)}
                          >
                            <Blocks size={16} />
                            Сохранить как свой объект
                          </button>
                        )}
                      </section>
                    )}
                  </>
                )}
              </>
            )}
          </aside>
        )}
      </main>
      {!inspectionWorkspace && <EditorStatusBar settings={settings} zoomSteps={zoomSteps} coords={coords} />}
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
      {isEditorNameTarget(modal) && (
        <EditorNameDialog
          target={modal}
          initial={initialName(modal)}
          close={close}
          save={(name) => saveName(modal, name)}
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
            addSceneObject(draft, positionOnPlane())
            close()
          }}
          onStartPlace={(draft) => startCatalogPlacement(draft, false)}
          onStartPlaceTwoPoint={(draft) => startCatalogPlacement(draft, true)}
          onStartPickPlateLines={(draft) => {
            close()
            addSceneObject(draft, positionOnPlane())
            setPickMode('plateLines')
          }}
          onAddRouteNow={(draft) => {
            addRouteNow(draft, positionOnPlane())
            close()
          }}
          onStartRoute={startCatalogRoute}
        />
      )}
      {modal === 'export' && (
        <EditorExportDialog
          project={committedProject}
          visibleCount={visible.length + visibleObjects.length}
          hasJoints={Boolean(p.joints?.length)}
          hasPreview={Boolean(tx.kind)}
          cuts={cad}
          busy={busy}
          stepProgress={stepProgress}
          close={close}
          onExport={(format) => {
            if (format === 'json') {
              backup(committedProject, customObjects)
              close()
            } else {
              exportFile(format)
            }
          }}
        />
      )}
    </div>
  )
}
