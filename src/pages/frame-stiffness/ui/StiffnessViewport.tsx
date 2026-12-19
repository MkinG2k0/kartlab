import { useId, useMemo, useState } from 'react'
import { Box, Minus, Plus } from 'lucide-react'
import type { FrameBeam, FrameNode, Vec3 } from '@/features/frame-stiffness'

const W = 720
const H = 480
const SQRT2 = Math.sqrt(2)
const SQRT6 = Math.sqrt(6)
const views = {
  '3D': ([x, y, z]: Vec3) => [(x - y) / SQRT2, (x + y - 2 * z) / SQRT6] as const,
  XY: ([x, y]: Vec3) => [x, -y] as const,
  XZ: ([x, , z]: Vec3) => [x, -z] as const,
  YZ: ([, y, z]: Vec3) => [y, -z] as const,
}
type View = keyof typeof views
const viewNames: Record<View, string> = { '3D': 'Изометрия', XY: 'Сверху: XY', XZ: 'Сбоку: XZ', YZ: 'Спереди: YZ' }
const markerColors = ['#93c5fd', '#93c5fd', '#86efac', '#fca5a5']
const roleNames = ['Опора 1', 'Опора 2', 'Нагрузка ↑', 'Нагрузка ↓']

type Props = {
  nodes: readonly FrameNode[]
  beams: readonly FrameBeam[]
  labels: Record<string, string>
  picks: readonly string[]
  active: number | null
  onPick: (id: string) => void
  displacements?: Record<string, Vec3>
  deformationScale: number
}

export function StiffnessViewport({ nodes, beams, labels, picks, active, onPick, displacements, deformationScale }: Props) {
  const patternId = useId()
  const [view, setView] = useState<View>('3D')
  const [zoom, setZoom] = useState(1)
  const project = views[view]
  const original = useMemo(() => nodes.map((node) => project(node.position)), [nodes, project])
  const deformed = useMemo(() => displacements && nodes.map((node) => {
    const d = displacements[node.id]
    if (!d) return project(node.position)
    const p = node.position
    return project([p[0] + d[0] * deformationScale, p[1] + d[1] * deformationScale, p[2] + d[2] * deformationScale])
  }), [nodes, project, displacements, deformationScale])
  const fit = useMemo(() => {
    let lowX = Infinity
    let lowY = Infinity
    let highX = -Infinity
    let highY = -Infinity
    for (const [x, y] of [...original, ...(deformed ?? [])]) {
      lowX = Math.min(lowX, x)
      highX = Math.max(highX, x)
      lowY = Math.min(lowY, y)
      highY = Math.max(highY, y)
    }
    const scale = Math.min((W - 144) / Math.max(highX - lowX, 1), (H - 144) / Math.max(highY - lowY, 1)) * zoom
    return ([x, y]: readonly [number, number]) => [
      W / 2 + (x - (lowX + highX) / 2) * scale,
      H / 2 + (y - (lowY + highY) / 2) * scale,
    ] as const
  }, [original, deformed, zoom])
  const positions = original.map(fit)
  const deformedPositions = deformed?.map(fit)
  const byId = useMemo(() => new Map(nodes.map((node, i) => [node.id, i])), [nodes])
  const [zx, zy] = project([0, 0, 1])
  const zLength = Math.hypot(zx, zy)

  function drawBeams(points: typeof positions, color: string, width: number, muted?: boolean) {
    return beams.map((beam) => {
      const a = points[byId.get(beam.from) ?? -1]
      const b = points[byId.get(beam.to) ?? -1]
      if (!a || !b) return null
      return <line key={beam.id} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={color} strokeWidth={width}
        strokeDasharray={muted ? '5 5' : undefined} strokeLinecap="round" />
    })
  }

  return (
    <section className="min-w-0 overflow-hidden rounded-xl border border-neutral-700 bg-neutral-900/80" aria-label="Схема рамы">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-800 p-3">
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Вид модели">
          {(Object.keys(views) as View[]).map((value) => (
            <button type="button" className={view === value ? 'btn !border-yellow-300/50 !text-yellow-300' : 'btn'} aria-label={viewNames[value]} title={viewNames[value]}
              aria-pressed={view === value} onClick={() => { setView(value); setZoom(1) }} key={value}>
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
        <svg className="block h-auto w-full bg-neutral-950" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
          <defs>
            <pattern id={patternId} width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M24 0H0V24" fill="none" stroke="#262626" />
            </pattern>
          </defs>
          <rect width={W} height={H} fill={`url(#${patternId})`} />
          {drawBeams(positions, deformedPositions ? '#737373' : '#a3a3a3', deformedPositions ? 2 : 3, Boolean(deformedPositions))}
          {deformedPositions && drawBeams(deformedPositions, '#facc15', 3)}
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
          {nodes.map(({ id }, index) => {
            const role = picks.indexOf(id)
            const [x, y] = positions[index]
            return <g key={id} onClick={() => onPick(id)} className={active === null ? '' : 'cursor-crosshair'}>
              <title>{labels[id] ?? id}{role < 0 ? '' : ` · ${roleNames[role]}`}</title>
              <circle cx={x} cy={y} r={11} fill="transparent" />
              <circle cx={x} cy={y} r={role < 0 ? 3.75 : 6} fill={role < 0 ? '#404040' : markerColors[role]}
                stroke={role === active ? '#fafafa' : '#171717'} strokeWidth={role === active ? 2.5 : 1.5} />
            </g>
          })}
        </svg>
      ) : <div className="grid min-h-64 place-items-center px-6 text-sm text-neutral-300">Нет расчётной схемы</div>}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-xs text-neutral-300">
        <span><span className="text-neutral-400">━</span> Исходная рама</span>
        {deformedPositions && <span><span className="text-yellow-300">━</span> Деформация ×{deformationScale}</span>}
        <span><span className="text-blue-300">△</span> Опора</span>
        <span><span className="text-green-300">↑</span>/<span className="text-red-300">↓</span> Нагрузка</span>
      </div>
    </section>
  )
}
