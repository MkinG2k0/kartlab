import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import {
  ArrowLeft,
  Box,
  Check,
  ChevronDown,
  ChevronRight,
  Circle,
  CircleHelp,
  Copy,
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
  Magnet,
  Waypoints,
  MousePointer2,
  Move,
  PanelLeft,
  PanelRight,
  Pencil,
  Redo2,
  Rotate3d,
  Ruler,
  PenTool,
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
  type Part,
  type Profile,
  type Project,
} from './model'
import {
  getCatalogEntry,
  mirrorSceneObject,
  normalizeObjectParams,
  objectSize,
  sliderBounds,
  syncObjectMirrors,
  transformSceneObjects,
  validateObjectParams,
} from './sceneObjects'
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
  closePath,
  insertKnot,
  joinParts,
  near,
  openPathAt,
  reversePath,
  simplifyCollinearPath,
  smoothKnot,
  splitPathAt,
} from './pen'
import { Help, Modal, NameForm } from './ui'
import { JointDialog } from './JointDialog'
import { ReportDialog } from './ReportDialog'
import type { McpEditorApi, McpStatusInfo } from './mcpBridge'
import { useJoints } from './useJoints'
import { MAX_HISTORY, loadHistory, saveHistory, type History } from './storage'
import './editor.css'

function Num({
  value,
  set,
  label,
  unit = '',
  readonly = false,
}: {
  value: number
  set: (n: number) => void
  label: string
  unit?: string
  readonly?: boolean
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
        value={raw ?? fmt(value, 6)}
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
function Tools({ children }: { children: ReactNode }) {
  return <div className="tools flex items-center">{children}</div>
}
type Props = {
  project: Project
  save: (p: Project) => void
  failed: boolean
  back: () => void
  mcpStatus?: McpStatusInfo
  mcpLogCount?: number
  onOpenMcp?: () => void
  registerMcpEditor?: (api: McpEditorApi | null) => void
}
const toolNames = ['Выбор', 'Линия', 'Перо', 'Безье', 'Замер']
const toolKeys: Tool[] = ['select', 'line', 'pen', 'curve', 'measure']
const emptySets = () => new Set<string>()
const EMPTY_OBJECTS: SceneObject[] = []
const EMPTY_PINS: PinGroup[] = []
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
  mcpStatus,
  mcpLogCount = 0,
  onOpenMcp,
  registerMcpEditor,
}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const viewport = useRef<View | null>(null)
  const [rotation, setRotation] = useState<Rotation>()
  const [tool, setTool] = useState<Tool>('select'),
    [sel, select] = useState(emptySets)
  const [fold, collapse] = useState(emptySets)
  const [left, toggleLeft] = useState(window.innerWidth > 1000),
    [right, toggleRight] = useState(window.innerWidth > 760)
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
  const [hist, setHist] = useState<History>(() => loadHistory(p.id))
  const loadedId = useRef(p.id)
  useEffect(() => {
    if (loadedId.current !== p.id) {
      loadedId.current = p.id
      sliderUndoRef.current = null
      setHist(loadHistory(p.id))
    }
  }, [p.id])
  const [noGL, setNoGL] = useState(false)
  const cad = useJoints(p)
  const [stepProgress, setStepProgress] = useState(0)
  const [penCount, count] = useState(0),
    [node, setNode] = useState(0)
  const [continuing, extend] = useState<Part>()
  const [continueFromStart, setContinueFromStart] = useState(false)
  const [symmetry, setSymmetry] = useState<Symmetry>({ enabled: false, axis: 1, origin: [0, 0, 0] })
  const [pickMode, setPickMode] = useState<'' | 'symmetry' | 'refEdge'>('')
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
  const [pendingRoute, setPendingRoute] = useState<RouteDraft | null>(null)
  const [foldSections, setFoldSections] = useState<Set<string>>(() => new Set())
  const objects = p.objects ?? EMPTY_OBJECTS
  const hasAutoJoint = !!(p.joints?.some((r) => !r.ids))
  const selected = p.parts.filter((x) => sel.has(x.id)),
    selectedObjs = objects.filter((o) => sel.has(o.id)),
    single = selected.length === 1 && !selectedObjs.length ? selected[0] : undefined,
    singleObj = selectedObjs.length === 1 && !selected.length ? selectedObjs[0] : undefined
  const current: Profile = selected[0] ?? profile
  const active = Math.min(node, (single?.pts.length ?? 1) - 1)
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
        single && moveTarget === 'node' ? n.part === single.id && n.index === active : sel.has(n.part),
      ),
    ),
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
  function commit(change: Partial<Project>) {
    sliderUndoRef.current = null
    const next = { ...p, ...change, date: Date.now() }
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
    if (!next.parts.every(validPart) || !(next.objects ?? []).every(validSceneObject)) {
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
    const nextHist: History = { undo: [...hist.undo, p].slice(-MAX_HISTORY), redo: [] }
    setHist(nextHist)
    saveHistory(p.id, nextHist)
    save(next)
  }
  function history(forward = false) {
    if (!forward && sliderUndoRef.current) {
      const start = sliderUndoRef.current
      sliderUndoRef.current = null
      const nextHist: History = { undo: hist.undo, redo: [...hist.redo, p].slice(-MAX_HISTORY) }
      setHist(nextHist)
      saveHistory(p.id, nextHist)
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
    saveHistory(p.id, nextHist)
    reset()
    save({ ...target, date: Date.now() })
  }
  function selectNode(i: number, focus = true) {
    setNode(i)
    if (focus) setMoveTarget('node')
  }
  function reset() {
    viewport.current?.clear()
    setNode(0)
    setMoveTarget('part')
    extend(undefined)
    setPlacing(undefined)
    setPendingRoute(null)
    setContinueFromStart(false)
    select(emptySets())
    setTool('select')
  }
  function switchTool(t: Tool) {
    if (tool === 'pen' && t === 'pen') return
    viewport.current?.clear()
    setNode(0)
    setMoveTarget('part')
    extend(undefined)
    if (t !== 'place') setPlacing(undefined)
    if (t !== 'pen') setPendingRoute(null)
    setContinueFromStart(false)
    setTool(t)
    if (t !== 'select') select(emptySets())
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
  function addSceneObject(draft: Omit<SceneObject, 'id' | 'pos'>, pos: Coord) {
    const obj: SceneObject = { ...draft, id: uid(), pos: [...pos] }
    const twin = symmetry.enabled ? mirrorSceneObject(obj, symmetry.axis, symmetry.origin) : null
    if (twin) {
      const origin: Coord = [...symmetry.origin]
      obj.mirror = { peer: twin.id, axis: symmetry.axis, origin }
      twin.mirror = { peer: obj.id, axis: symmetry.axis, origin }
    }
    commit({ objects: twin ? [...objects, obj, twin] : [...objects, obj] })
    setPlacing(undefined)
    setNode(0)
    setMoveTarget('part')
    select(new Set([obj.id]))
    setTool('select')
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
    const twins: Part[] = []
    const linkUpdates = new Map<string, Part>()
    for (const x of selected) {
      const twin = mirrorPart(x, symmetry.axis, symmetry.origin)
      if (!twin) continue
      if (!x.mirror) {
        const origin: Coord = [...symmetry.origin]
        linkUpdates.set(x.id, { ...x, mirror: { peer: twin.id, axis: symmetry.axis, origin } })
        twin.mirror = { peer: x.id, axis: symmetry.axis, origin }
      }
      twins.push(twin)
    }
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
    if (!twins.length && !objTwins.length) {
      message('Выбранные элементы уже лежат на плоскости симметрии')
      return
    }
    commit({
      parts: [...p.parts.map((x) => linkUpdates.get(x.id) ?? x), ...twins],
      objects: [...objects.map((o) => objUpdates.get(o.id) ?? o), ...objTwins],
    })
    select(new Set([...twins.map((x) => x.id), ...objTwins.map((o) => o.id)]))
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
  const canSnapToSymmetry = Boolean(
    single?.mirror &&
      !single.closed &&
      moveTarget === 'node' &&
      (active === 0 || active === single.pts.length - 1) &&
      Math.abs(single.pts[active][single.mirror.axis] - single.mirror.origin[single.mirror.axis]) > 1e-4,
  )
  const canMergeMirror = Boolean(
    single?.mirror &&
      mirrorPeer &&
      !single.closed &&
      !mirrorPeer.closed &&
      (near(single.pts[0], mirrorPeer.pts[0]) ||
        near(single.pts.at(-1)!, mirrorPeer.pts.at(-1)!)),
  )
  function snapNodeToSymmetry() {
    if (!single?.mirror) return
    const { axis, origin } = single.mirror
    const nextPt: Coord = [...single.pts[active]]
    nextPt[axis] = origin[axis]
    patch({ pts: single.pts.map((pt, i) => (i === active ? nextPt : pt)) })
    message('Узел привязан к плоскости симметрии')
  }
  function mergeWithMirror() {
    if (!single || !mirrorPeer) return
    try {
      const merged = simplifyCollinearPath(joinParts([single, mirrorPeer]))
      const cleanName = single.name.replace(/^(Контур · )+/, '')
      const combined: Part = { ...single, ...merged, name: cleanName, mirror: undefined }
      commit({
        parts: p.parts
          .filter((x) => x.id !== mirrorPeer.id)
          .map((x) => (x.id === single.id ? combined : x)),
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
    if (!p.pins?.length) return
    const singleNode =
      single && moveTarget === 'node' && pinAt(p.pins, single.id, active)
        ? { part: single.id, index: active }
        : undefined
    const nextPins = unbindPins(p.pins, sel, singleNode)
    commit({ pins: nextPins.length ? nextPins : undefined })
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
      commit({
        parts: p.parts.filter((x) => !sel.has(x.id) || x === first).map((x) => (x === first ? combined : x)),
      })
      setSelection(new Set([first.id]))
    } catch (err) {
      message((err as Error).message)
    }
  }
  function setKnot(k: Knot) {
    if (single?.knots) patch({ knots: single.knots.map((item, i) => (i === active ? k : item)) })
  }
  function patch(changes: Partial<Part>, nextPins?: PinGroup[]) {
    const mapped = p.parts.map((x) => (sel.has(x.id) ? { ...x, ...changes } : x))
    commit({
      parts: syncAll(mapped, p.parts, nextPins ?? p.pins, sel),
      ...(nextPins !== undefined ? { pins: nextPins } : {}),
    })
  }
  function patchObjects(changes: Partial<SceneObject>) {
    const mapped = objects.map((o) => (sel.has(o.id) ? { ...o, ...changes } : o))
    commit({ objects: syncObjectMirrors(mapped, sel) })
  }
  function previewRouteDiameter(diameter: number) {
    if (!single?.route) return
    if (!sliderUndoRef.current) sliderUndoRef.current = p
    const prof = routeProfile(single.route, diameter, single.color)
    const mapped = p.parts.map((x) => (sel.has(x.id) ? { ...x, ...prof } : x))
    const synced = syncAll(mapped, p.parts, p.pins, sel)
    if (!synced.every(validPart)) return
    save({ ...p, parts: synced, date: Date.now() })
  }
  function previewObjectParams(nextParams: Record<string, number>) {
    if (!singleObj) return
    if (!sliderUndoRef.current) sliderUndoRef.current = p
    const mapped = objects.map((o) => (sel.has(o.id) ? { ...o, params: nextParams } : o))
    const synced = syncObjectMirrors(mapped, sel)
    if (!synced.every(validSceneObject)) return
    save({ ...p, objects: synced.length ? synced : undefined, date: Date.now() })
  }
  function commitSliderUndo() {
    const start = sliderUndoRef.current
    sliderUndoRef.current = null
    if (!start) return
    const nextHist: History = { undo: [...hist.undo, start].slice(-MAX_HISTORY), redo: [] }
    setHist(nextHist)
    saveHistory(p.id, nextHist)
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
    if (single.pts.length <= minPts) {
      message(
        single.closed
          ? 'В замкнутом контуре должно быть минимум три узла'
          : 'В контуре должно быть минимум два узла',
      )
      return true
    }
    const peerId = single.mirror?.peer
    const nextPins = (p.pins ?? []).map((g) => ({
      ...g,
      nodes: g.nodes
        .filter((n) => !((n.part === single.id || n.part === peerId) && n.index === active))
        .map((n) =>
          (n.part === single.id || n.part === peerId) && n.index > active ? { ...n, index: n.index - 1 } : n,
        ),
    }))
    patch(
      {
        pts: single.pts.filter((_, i) => i !== active),
        knots: single.knots.filter((_, i) => i !== active),
      },
      nextPins,
    )
    setNode(Math.max(0, active - 1))
    return true
  }
  function remove() {
    if (!sel.size) return
    const toDelete = new Set(sel)
    for (const x of selected) if (x.mirror) toDelete.add(x.mirror.peer)
    for (const o of selectedObjs) if (o.mirror) toDelete.add(o.mirror.peer)
    commit({
      parts: p.parts.filter((x) => !toDelete.has(x.id)),
      objects: objects.filter((o) => !toDelete.has(o.id)),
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
      return { ...o, id: idMap.get(o.id)!, group, name: o.name + ' · копия', mirror }
    })
    commit({ parts: [...p.parts, ...items], objects: [...objects, ...objItems], groups })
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
  function setSelection(ids: Set<string>) {
    switchTool('select')
    setMoveTarget('part')
    select(ids)
    if (window.innerWidth <= 1000) toggleLeft(false)
  }
  function pick(e: React.MouseEvent, list: Part[], objList: SceneObject[] = []) {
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
  const effectiveProfile =
    tool === 'pen' && pendingRoute
      ? routeProfile(pendingRoute.kind, pendingRoute.diameter, pendingRoute.color)
      : profile
  const state = {
    ...settings,
    cuts: cad.cuts,
    parts: p.parts,
    objects,
    selected: sel,
    tool,
    profile: effectiveProfile,
    placing,
    symmetry,
    pickMode,
    gizmoSpace,
    moveTarget,
    pins: p.pins ?? EMPTY_PINS,
    count,
    continuing,
    continueFromStart,
    node: selectNode,
    active,
    select: setSelection,
    add,
    addObject: (pos: Coord) => {
      if (placing) addSceneObject(placing, pos)
    },
    edit: (parts: Part[], nextObjects?: SceneObject[]) =>
      commit({ parts, ...(nextObjects !== undefined ? { objects: nextObjects } : {}) }),
    message,
    status: setStatus,
    rotation: setRotation,
    coords: setCoords,
    cancel: reset,
    onPlane: (plane: Plane) => configure((prev) => ({ ...prev, plane, height: 0 })),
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
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (modal || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
      const cmd = e.ctrlKey || e.metaKey,
        k = e.code
      if (k === 'Escape' && pickMode) {
        setPickMode('')
        e.preventDefault()
        return
      }
      if (!cmd && k === 'KeyJ') {
        if (!e.repeat) axisSettings({ lines: !settings.lines })
        e.preventDefault()
        return
      }
      if (!cmd && k === 'KeyH') {
        if (!e.repeat) axisSettings({ grid: !settings.grid })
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
    const entry = getCatalogEntry(o.type)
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
    commit,
    select: setSelection,
    orient: (view) => viewport.current?.orient(view),
    frame: (focusSelected = true) => viewport.current?.frame(focusSelected),
    screenshot: () => viewport.current?.screenshot() ?? null,
    notify: message,
    undo: () => history(false),
    redo: () => history(true),
    getHistoryState: () => ({ undoCount: hist.undo.length, redoCount: hist.redo.length }),
  }
  useEffect(() => {
    registerMcpEditor?.({
      getProject: () => mcpApiRef.current!.getProject(),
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
    })
    return () => registerMcpEditor?.(null)
  }, [registerMcpEditor])
  const Drawing = tool === 'pen' ? PenTool : tool === 'curve' ? Spline : Slash
  return (
    <div className="editor">
      <header className="ed-head flex items-center">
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
          <button title="Горячие клавиши" className="icon shortcuts" onClick={() => open('keys')}>
            <Keyboard />
          </button>
          <button title="Справка" className="icon" onClick={() => open('help')}>
            <CircleHelp />
          </button>
          <button className="btn" onClick={() => open('report')} title="Отчёт по материалу и резке">
            <FileText />
            Отчёт
          </button>
          <button className="btn primary" onClick={() => open('export')}>
            <Download />
            Экспорт
          </button>
        </div>
      </header>
      <div className="toolbar flex items-center">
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
              title={settings.grid ? 'Скрыть сетку · H' : 'Показать сетку · H'}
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
      <main className="work">
        {left && (
          <aside className="tree">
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
                        const [sx, sy, sz] = objectSize(singleObj)
                        return `${fmt(sx, 1)} × ${fmt(sy, 1)} × ${fmt(sz, 1)} мм`
                      })()
                    : selectedObjs.length + ' элем.'}
                </b>
              ) : (
                <b>
                  {fmt(
                    total.reduce((n, x) => n + partLength(x), 0),
                    2,
                  )}{' '}
                  мм
                </b>
              )}
            </div>
          </aside>
        )}
        <div className="stage">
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
                title={settings.grid ? 'Скрыть сетку · H' : 'Показать сетку · H'}
                aria-pressed={settings.grid}
                onClick={() => axisSettings({ grid: !settings.grid })}
              >
                <Grid2X2 />
              </button>
            </div>
            <Num
              label={axes[normal(settings.plane)]}
              value={settings.height}
              set={(height) => axisSettings({ height })}
              unit="мм"
            />
          </div>
          {symmetry.enabled && (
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
          {!!p.joints?.length && (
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
              {sel.size > 0 && tool === 'select' && !pickMode && (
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
              <div className="hint">
                {pickMode === 'symmetry'
                  ? 'Щёлкните точку относительности симметрии · Esc — отмена'
                  : pickMode === 'refEdge'
                    ? 'Щёлкните по трубе для выбора грани перемещения · Esc — отмена'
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
            </>
          )}
        </div>
        {right && (
          <aside className="inspector">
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
                    <span className={'cat-badge' + (placing.category === 'object' ? ' is-object' : '')}>
                      {placing.category === 'primitive' ? 'Примитив' : 'Объект'}
                    </span>
                    <strong>{placing.name}</strong>
                  </div>
                  <p>{getCatalogEntry(placing.type).label}</p>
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
                const entry = getCatalogEntry(singleObj.type)
                const normParams = normalizeObjectParams(singleObj.type, singleObj.params)
                const [sx, sy, sz] = objectSize(singleObj)
                const curOpacity = singleObj.opacity ?? 1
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
                        <span className={'cat-badge' + (singleObj.category === 'object' ? ' is-object' : '')}>
                          {singleObj.category === 'primitive' ? 'Примитив' : 'Объект'}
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
                    <section>
                      <h3>Параметры</h3>
                      <div className="section-fields">
                        {entry.fields.map((f) => {
                          const cur = normParams[f.key] ?? entry.defaults[f.key]
                          const b = sliderBounds(singleObj.type, f, normParams)
                          const clamped = Math.min(b.max, Math.max(b.min, cur))
                          const pct = b.max > b.min ? ((clamped - b.min) / (b.max - b.min)) * 100 : 0
                          return (
                            <div key={singleObj.id + ':' + f.key} className="param-field">
                              <Num
                                label={f.label}
                                unit={f.unit}
                                value={cur}
                                set={(v) => {
                                  const val = f.integer ? Math.round(v) : v
                                  const nextParams = { ...normParams, [f.key]: val }
                                  const err = validateObjectParams(singleObj.type, nextParams)
                                  if (err) {
                                    message(err)
                                    return
                                  }
                                  patchObjects({ params: nextParams })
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
                                  if (validateObjectParams(singleObj.type, nextParams)) return
                                  previewObjectParams(nextParams)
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
                          <div className="param-field">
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
                                ? `Прямая линия · Мин. радиус ≥ ${limitR} мм`
                                : `Мин. радиус гиба: R${fmt(minR, 1)} мм (норма ≥ ${limitR} мм)`}
                            </small>
                          </div>
                          {minR !== null && minR < limitR && (
                            <p className="route-warn">
                              Слишком крутой изгиб: R{fmt(minR, 1)} &lt; {limitR} мм (возможен залом)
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
                    {selected.some((x) => spec(x) !== spec(current)) && (
                      <p>Показано сечение первой детали. Изменения применятся ко всем выбранным.</p>
                    )}
                    <div className="section-fields">
                      <Num
                        label={current.round ? 'Диаметр' : 'Длина стороны'}
                        unit="мм"
                        value={current.w}
                        set={(w) => applyProfile({ w })}
                      />
                      {!current.round && (
                        <Num label="Высота" unit="мм" value={current.h} set={(h) => applyProfile({ h })} />
                      )}
                      <Num label="Стенка" unit="мм" value={current.t} set={(t) => applyProfile({ t })} />
                      {single && !single.round && (
                        <Num
                          label="Поворот профиля"
                          unit="°"
                          value={rotation?.roll ?? profileAngle(single)}
                          readonly={!!rotation}
                          set={(degrees) => patch({ up: rolledUp({ ...single, up: undefined }, degrees) })}
                        />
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
                    <Points
                      a={single.pts[active]}
                      set={(v) => patch({ pts: single.pts.map((a, i) => (i === active ? v : a)) })}
                    />
                    <div className="switch wide mt-3">
                      <button className={!knot.in && !knot.out ? 'on' : ''} onClick={() => setKnot({})}>
                        Угол
                      </button>
                      <button
                        className={(knot.in || knot.out) && !knot.split ? 'on' : ''}
                        onClick={() => setKnot(smoothKnot(single, active))}
                      >
                        Плавный
                      </button>
                    </div>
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
                        patch(insertKnot(single, i), nextPins)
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
                          patch(openPathAt(single, active), nextPins)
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
                              const firstPart: Part = { ...single, ...left, mirror: undefined }
                              const secondPart: Part = {
                                ...single,
                                ...right,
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
                              patch(closedPath, nextPins)
                            }}
                          >
                            Замкнуть контур
                          </button>
                        )}
                      </>
                    )}
                  </section>
                )}
                {single && !single.knots && (
                  <section>
                    <h3>{single.pts.length === 2 ? 'Линия' : 'Кривая Безье'}</h3>
                    {single.pts.map((a, i) => (
                      <div className="point-row" key={single.id + i}>
                        <p>{!i ? 'Начало' : i === single.pts.length - 1 ? 'Конец' : 'Точка изгиба ' + i}</p>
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
                  </section>
                )}
              </>
            )}
          </aside>
        )}
      </main>
      <footer className="ed-foot">
        <span>Плоскость {settings.plane}</span>
        <span>{settings.snap ? 'Привязка ' + fmt(settings.step) + ' мм' : 'Без привязки'}</span>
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
          onTabChange={changeAddTab}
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
            setPlacing(draft)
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
            setPendingRoute(draft)
            switchTool('pen')
          }}
        />
      )}
      {modal === 'report' && (
        <ReportDialog
          project={p}
          cuts={cad.cuts}
          close={close}
          onRenamePart={(id, name) =>
            commit({ parts: p.parts.map((x) => (x.id === id ? { ...x, name } : x)) })
          }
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
                    backup(p)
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
