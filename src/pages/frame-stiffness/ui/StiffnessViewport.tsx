import { useId, useMemo, useRef, useState, type PointerEvent } from 'react'
import { Box, Minus, Plus } from 'lucide-react'
import type { DisconnectedPart, FrameBeam, FrameNode, Vec3 } from '@/features/frame-stiffness'
import type { SuspensionGuideSpan } from '../model/rearSuspensionContext'
import { beamPositions } from '../model/beamPositions'
import { endpointAt, type Point2, type ProjectedBeam } from '../model/viewportPicking'

const W = 720
const H = 480
const DEFAULT_ORBIT = { yaw: Math.PI / 4, pitch: Math.atan(Math.SQRT1_2) }
const ORBIT_LIMIT = Math.PI / 2 - 0.015
const projectedViews = {
  XY: { screen: ([x, y]: Vec3) => [x, -y] as const, depth: ([, , z]: Vec3) => z },
  XZ: { screen: ([x, , z]: Vec3) => [x, -z] as const, depth: ([, y]: Vec3) => -y },
  YZ: { screen: ([, y, z]: Vec3) => [y, -z] as const, depth: ([x]: Vec3) => x },
}
const viewNames = { '3D': 'Свободный 3D-вид', XY: 'Сверху: XY', XZ: 'Сбоку: XZ', YZ: 'Спереди: YZ' }
type View = keyof typeof viewNames
type Drag = { id: number; x: number; y: number; yaw: number; pitch: number; moved: boolean }
const markerColors = ['#93c5fd', '#93c5fd', '#86efac', '#fca5a5']
const fmtSection = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 })
function sectionLabel(section: FrameBeam['section']) {
  const fmt = (n: number) => fmtSection.format(n)
  const size = section.kind === 'round'
    ? `Ø${fmt(section.diameter)} мм` : `${fmt(section.width)} × ${fmt(section.height)} мм`
  return section.wall === 0 ? `${size} · сплошной профиль` : `${size} · стенка ${fmt(section.wall)} мм`
}
const roleNames = ['Опора 1', 'Опора 2', 'Нагрузка ↑', 'Нагрузка ↓']

type Props = {
  nodes: readonly FrameNode[]
  beams: readonly FrameBeam[]
  labels: Record<string, string>
  picks: readonly string[]
  pickable?: ReadonlySet<string>
  active: number | null
  onPick: (id: string) => void
  displacements?: Record<string, Vec3>
  rotations?: Record<string, Vec3>
  deformationScale: number
  disconnectedParts: readonly DisconnectedPart[]
  selectedProblem?: DisconnectedPart
  suspensionGuide?: readonly SuspensionGuideSpan[]
}

export function StiffnessViewport({ nodes, beams, labels, picks, pickable, active, onPick, displacements, rotations, deformationScale, disconnectedParts, selectedProblem, suspensionGuide }: Props) {
  const patternId = useId()
  const [view, setView] = useState<View>('3D')
  const [zoom, setZoom] = useState(1)
  const [orbit, setOrbit] = useState(DEFAULT_ORBIT)
  const [dragging, setDragging] = useState(false)
  const [hover, setHover] = useState<{ beamId: string; nodeId: string }>()
  const drag = useRef<Drag | null>(null)
  const camera = useMemo(() => {
    if (view !== '3D') return projectedViews[view]
    const cy = Math.cos(orbit.yaw), sy = Math.sin(orbit.yaw)
    const cp = Math.cos(orbit.pitch), sp = Math.sin(orbit.pitch)
    return {
      screen: ([x, y, z]: Vec3) => [x * cy - y * sy, (x * sy + y * cy) * sp - z * cp] as const,
      depth: ([x, y, z]: Vec3) => -(x * sy + y * cy) * cp + z * sp,
    }
  }, [view, orbit])
  const project = camera.screen
  const original = useMemo(() => nodes.map((node) => project(node.position)), [nodes, project])
  const byId = useMemo(() => new Map(nodes.map((node, i) => [node.id, i])), [nodes])
  const marked = useMemo(() => new Set(disconnectedParts.flatMap((part) => part.beamIds)), [disconnectedParts])
  const highlighted = useMemo(() => new Set(selectedProblem?.beamIds), [selectedProblem])
  const projectedBeams = useMemo(() => beams.flatMap((beam) => {
    const i = byId.get(beam.from), j = byId.get(beam.to)
    if (i === undefined || j === undefined) return []
    const [a, b] = beamPositions(beam, nodes, i, j)
    const deformation = displacements
      ? beamPositions(beam, nodes, i, j, displacements, rotations, deformationScale).map(project)
      : undefined
    return [{ ...beam, a: project(a), b: project(b), depths: [camera.depth(a), camera.depth(b)] as const, deformation }]
  }), [beams, byId, nodes, camera, project, displacements, rotations, deformationScale])
  const guide = useMemo(() => (suspensionGuide ?? []).map(({ id, from, to, kind }) =>
    ({ id, kind, a: project(from), b: project(to) })), [suspensionGuide, project])
  const focusPoints = projectedBeams.filter(({ id }) => highlighted.has(id)).flatMap(({ a, b }) => [a, b])
  const fit = useMemo(() => {
    let lowX = Infinity
    let lowY = Infinity
    let highX = -Infinity
    let highY = -Infinity
    for (const [x, y] of focusPoints.length ? focusPoints : [...original, ...projectedBeams.flatMap(({ a, b }) => [a, b]), ...guide.flatMap(({ a, b }) => [a, b])]) {
      lowX = Math.min(lowX, x)
      highX = Math.max(highX, x)
      lowY = Math.min(lowY, y)
      highY = Math.max(highY, y)
    }
    const minSpan = focusPoints.length ? 100 : 1
    const scale = Math.min((W - 144) / Math.max(highX - lowX, minSpan), (H - 144) / Math.max(highY - lowY, minSpan)) * zoom
    return ([x, y]: readonly [number, number]) => [
      W / 2 + (x - (lowX + highX) / 2) * scale,
      H / 2 + (y - (lowY + highY) / 2) * scale,
    ] as const
  }, [original, projectedBeams, focusPoints, guide, zoom])
  const positions = original.map(fit)
  const beamCandidates: ProjectedBeam[] = projectedBeams.map((beam) => ({ ...beam, a: fit(beam.a), b: fit(beam.b) }))
  const hoveredBeam = hover ? beamCandidates.find(({ id }) => hover.beamId === id) : undefined
  const hoveredProfile = hoveredBeam && beams.find(({ id }) => id === hoveredBeam.id)
  const hoveredNode = hover ? (byId.get(hover.nodeId) ?? -1) : -1
  const hoverReserved = active !== null && (active >= 2 || !pickable) && hoveredNode >= 0 && picks.some((id, i) => i !== active && id === nodes[hoveredNode].id)
  const hoverColor = hoverReserved ? '#f87171' : '#facc15'

  function hit(event: PointerEvent<SVGSVGElement>) {
    const matrix = event.currentTarget.getScreenCTM()
    if (!matrix) return undefined
    const scale = Math.hypot(matrix.a, matrix.b)
    if (scale === 0) return undefined
    const cursor = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse())
    return endpointAt(pickable ? beamCandidates.filter((b) => pickable.has(b.from) && pickable.has(b.to)) : beamCandidates, [cursor.x, cursor.y] satisfies Point2, (event.pointerType === 'touch' ? 22 : 14) / scale)
  }

  function pointerDown(event: PointerEvent<SVGSVGElement>) {
    if (!event.isPrimary || event.button !== 0 || drag.current) return
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, ...orbit, moved: false }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function pointerMove(event: PointerEvent<SVGSVGElement>) {
    const held = drag.current
    if (held?.id === event.pointerId) {
      const dx = event.clientX - held.x, dy = event.clientY - held.y
      if (held.moved || Math.hypot(dx, dy) >= (event.pointerType === 'touch' ? 8 : 5)) {
        held.moved = true
        setHover(undefined)
        if (view === '3D') {
          setDragging(true)
          setOrbit({
            yaw: held.yaw - dx * 0.008,
            pitch: Math.min(ORBIT_LIMIT, Math.max(-ORBIT_LIMIT, held.pitch + dy * 0.008)),
          })
        }
        return
      }
    }
    if (event.pointerType !== 'touch') {
      const target = hit(event)
      setHover((prev) => prev?.beamId === target?.beamId && prev?.nodeId === target?.nodeId ? prev : target)
    }
  }

  function pointerStop(event: PointerEvent<SVGSVGElement>, cancelled = false) {
    const held = drag.current
    if (!held || held.id !== event.pointerId) return
    drag.current = null
    setDragging(false)
    if (cancelled || held.moved || active === null ||
      Math.hypot(event.clientX - held.x, event.clientY - held.y) >= (event.pointerType === 'touch' ? 8 : 5)) return
    const target = hit(event)
    if (!target || (active >= 2 || !pickable) && picks.some((id, i) => i !== active && id === target.nodeId)) return
    setHover(undefined)
    onPick(target.nodeId)
  }

  const [zx, zy] = project([0, 0, 1])
  const zLength = Math.hypot(zx, zy)

  function drawBeams(deformed: boolean, color: string, width: number, muted?: boolean) {
    return projectedBeams.map((beam) => {
      const pair = deformed ? beam.deformation : [beam.a, beam.b]
      if (!pair) return null
      const [a, b] = pair.map(fit)
      return <line key={beam.id} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} data-stiffness-axle={beam.fixture && !deformed || undefined} stroke={beam.fixture ? '#7dd3fc' : color} strokeWidth={beam.fixture ? 5 : width}
        data-stiffness-deformed={deformed || undefined} strokeDasharray={muted ? '5 5' : undefined} strokeLinecap="round" />
    })
  }

  return (
    <section className="min-w-0 overflow-hidden rounded-xl border border-neutral-700 bg-neutral-900/80" aria-label="Схема рамы">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-800 p-3">
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Вид модели">
          {(Object.keys(viewNames) as View[]).map((value) => (
            <button type="button" className={view === value ? 'btn !border-yellow-300/50 !text-yellow-300' : 'btn'} aria-label={viewNames[value]} title={viewNames[value]}
              aria-pressed={view === value} onClick={() => { setView(value); setZoom(1); setHover(undefined); if (value === '3D') setOrbit(DEFAULT_ORBIT) }} key={value}>
              {value === '3D' && <Box size={15} />}{value}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1" role="group" aria-label="Масштаб вида">
          <button type="button" className="btn" aria-label="Уменьшить" disabled={zoom <= 0.6}
            onClick={() => setZoom((z) => Math.max(0.6, z / 1.25))}><Minus size={15} /></button>
          <button type="button" className="btn tabular-nums" aria-label="Сбросить масштаб"
            onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button>
          <button type="button" className="btn" aria-label="Увеличить" disabled={zoom >= 3}
            onClick={() => setZoom((z) => Math.min(3, z * 1.25))}><Plus size={15} /></button>
        </div>
      </div>
      {nodes.length > 0 ? (
        <svg
          className={`block touch-none bg-neutral-950 ${dragging ? 'cursor-grabbing' :
            active !== null ? 'cursor-crosshair' : view === '3D' ? 'cursor-grab' : ''}`}
          style={{ width: '100%', height: 'clamp(280px, 52vh, 620px)' }}
          viewBox={`0 0 ${W} ${H}`}
          aria-hidden="true"
          onPointerDown={pointerDown}
          onPointerMove={pointerMove}
          onPointerUp={pointerStop}
          onPointerCancel={(event) => pointerStop(event, true)}
          onLostPointerCapture={(event) => pointerStop(event, true)}
          onPointerLeave={() => setHover(undefined)}
        >
          <defs>
            <pattern id={patternId} width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M24 0H0V24" fill="none" stroke="#262626" />
            </pattern>
          </defs>
          <rect width={W} height={H} fill={`url(#${patternId})`} />
          {drawBeams(false, displacements ? '#737373' : '#a3a3a3', displacements ? 2 : 3, Boolean(displacements))}
          {guide.map(({ id, a, b, kind }) => {
            const [x1, y1] = fit(a), [x2, y2] = fit(b)
            return <line key={id} pointerEvents="none" data-swingarm-reference={kind}
              x1={x1} y1={y1} x2={x2} y2={y2} stroke={kind === 'spring' ? '#c4b5fd' : '#7dd3fc'} strokeWidth={kind === 'tube' ? 3 : 4}
              strokeDasharray={kind === 'shock' ? '2 4' : '7 4'} strokeLinecap="round" />
          })}
          {beamCandidates.filter(({ id }) => marked.has(id))
            .sort((a, b) => Number(highlighted.has(a.id)) - Number(highlighted.has(b.id))).map(({ id, a, b }) => {
            const focused = highlighted.has(id)
            const color = focused ? '#fecaca' : '#f87171'
            return <g key={id} data-stiffness-problem-beam={id} data-focused={focused || undefined}>
              <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={color} strokeWidth={focused ? 8 : 5}
                strokeLinecap="round" opacity={highlighted.size && !focused ? 0.55 : 1} />
              <circle cx={a[0]} cy={a[1]} r="6" fill="none" stroke={color} strokeWidth="2" />
              <circle cx={b[0]} cy={b[1]} r="6" fill="none" stroke={color} strokeWidth="2" />
            </g>
          })}
          {displacements && drawBeams(true, '#facc15', 3)}
          {picks.map((id, idx) => {
            const point = positions[byId.get(id) ?? -1]
            if (!point) return null
            const [x, y] = point
            const color = markerColors[idx]
            if (idx < 2) {
              return <path key={idx} d={`M${x} ${y + 3}l-9 13h18z`} fill="#172554" stroke={color} strokeWidth="2" />
            }
            if (zLength === 0) {
              return <text key={idx} x={x + 9} y={y - 9} fill={color} fontSize="16">{idx === 2 ? '⊙' : '⊗'}</text>
            }
            const dir = idx === 2 ? 1 : -1
            const ux = zx * dir / zLength
            const uy = zy * dir / zLength
            const tx = x + ux * 48
            const ty = y + uy * 48
            return <path key={idx} fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
              d={`M${x + 9 * ux} ${y + 9 * uy}L${tx} ${ty}l${-9 * ux - 5 * uy} ${-9 * uy + 5 * ux}M${tx} ${ty}l${-9 * ux + 5 * uy} ${-9 * uy - 5 * ux}`} />
          })}
          {hoveredBeam && <line x1={hoveredBeam.a[0]} y1={hoveredBeam.a[1]} x2={hoveredBeam.b[0]} y2={hoveredBeam.b[1]}
            stroke={hoverColor} strokeWidth="5" strokeLinecap="round" opacity="0.8" />}
          {nodes.map(({ id }, index) => {
            const role = picks.indexOf(id)
            const [x, y] = positions[index]
            return <g key={id}>
              <title>{labels[id] ?? id}{role < 0 ? '' : ` · ${roleNames[role]}`}</title>
              <circle cx={x} cy={y} r={role < 0 ? 3.75 : 6} fill={role < 0 ? '#737373' : markerColors[role]}
                stroke={role === active ? '#fafafa' : '#171717'} strokeWidth={role === active ? 2.5 : 1.5} />
            </g>
          })}
          {active !== null && hoveredNode >= 0 && <circle fill="none" cx={positions[hoveredNode][0]} cy={positions[hoveredNode][1]}
            r="9" stroke={hoverColor} strokeWidth="2.5" />}
        </svg>
      ) : <div className="grid min-h-64 place-items-center px-6 text-sm text-neutral-300">Нет расчётной схемы</div>}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-xs text-neutral-300">
        {nodes.length > 0 && <p className="w-full font-medium text-neutral-100">
          {active !== null ? `Выбери: ${roleNames[active].toLowerCase()}. Нажми на балку ближе к нужному концу.`
            : 'Чтобы изменить точку, выбери её на панели.'}
          {view === '3D' && <span className="ml-1 font-normal text-neutral-400">Перетаскивание вращает раму.</span>}
        </p>}
        {hoveredProfile && hoveredNode >= 0 && <p className="w-full text-neutral-300">
          {hoveredProfile.fixture ? 'Задний вал' : sectionLabel(hoveredProfile.section)} · {labels[nodes[hoveredNode].id] ?? 'узел'}
          {hoverReserved && <span className="text-red-300"> · уже назначен</span>}
        </p>}
        <span><span className="text-neutral-400">━</span> Исходная рама</span>
        {beams.some((beam) => beam.fixture) && <span><span className="text-sky-300">━</span> Задний вал (опоры стенда)</span>}
        {guide.some(({kind}) => kind === 'spring') && <span><span className="text-violet-300">┄</span> Пружины</span>}
        {guide.some(({kind}) => kind !== 'spring') && <span><span className="text-sky-300">┄</span> Маятник <span className="text-neutral-400">(справочно)</span></span>}
        {marked.size > 0 && <span><span className="text-red-300">━</span> Несоединённые участки</span>}
        {displacements && <span><span className="text-yellow-300">━</span> Деформация ×{deformationScale}</span>}
        <span><span className="text-blue-300">△</span> Опора</span>
        <span><span className="text-green-300">↑</span>/<span className="text-red-300">↓</span> Нагрузка</span>
      </div>
    </section>
  )
}
