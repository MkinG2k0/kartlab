import { download } from '@/shared/lib/download'
import { useEffect, useRef } from 'react'
import { CircleDot, Download, Eye, Spline, X } from 'lucide-react'
import { fmt } from '@/entities/project'
import { cutEdgeSizes, formatCutAngle, type CutPiece } from '@/features/manufacturing'
import type { CutContour } from '@/features/manufacturing'

function template(contour: CutContour) {
  const perimeter = contour.strips.reduce((sum, strip) => sum + strip.width, 0)
  const width = Math.max(perimeter + 16, 110)
  const height = contour.depth + 56
  const baseline = 22
  const round = contour.strips.length === 1
  let x = 8
  const panels = contour.strips.map(({ width, lines }, i) => {
    const path = lines.map(([[a, b], [c, d]]) =>
      `M${(x + a).toFixed(3)},${(baseline + b).toFixed(3)}L${(x + c).toFixed(3)},${(baseline + d).toFixed(3)}`,
    ).join(' ')
    const marks = `
      <path d="M${x},${baseline - 4}v${contour.depth + 12}" stroke="#777" stroke-dasharray="1.5 1"/>
      <path d="${path}" stroke="#000" stroke-width=".32"/>
      ${round ? '' : `<text x="${x + width / 2}" y="14" text-anchor="middle">Грань ${i + 1}</text>`}
    `
    x += width
    return marks
  }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}">
    <rect width="${width}" height="${height}" fill="white"/>
    <g fill="#111" font-family="sans-serif" font-size="3" stroke-width=".2">
      <text x="8" y="7">${round ? 'Круглая труба · шов по метке верха' : 'Грань 1 — верх · рёбра по порядку от 1 до 4'}</text>
      <path d="M8,${baseline}H${x}" stroke="#777" stroke-dasharray="1.5 1"/>
      <path d="M${x},${baseline - 4}v${contour.depth + 12}" stroke="#777" stroke-dasharray="1.5 1"/>
      ${panels}
      <text x="8" y="${height - 13}">Печать 100 % · сплошная линия — рез</text>
      <path d="M8,${height - 7}h50m-50,-1.5v3m50,-3v3" stroke="#111"/>
      <text x="62" y="${height - 6}">50 мм</text>
    </g>
  </svg>`
}

function EdgeMark({ values }: { values: number[] }) {
  const label = values.map((n) => fmt(n, 1))
  const title = 'От торца заготовки со стороны реза 1. Вид от начала детали. Рёбра 1 и 2 на верхней грани.'
  return (
    <span className="cut-mark" title={title}>
      <svg viewBox="0 0 42 36" width="28" height="24" aria-hidden="true">
        <path d="M10 9h22v18H10z" fill="none" stroke="currentColor" />
        <path d="M10 9h22" stroke="currentColor" strokeWidth="3" />
        <g fill="currentColor" fontSize="7" textAnchor="middle">
          <text x="5" y="8">1</text><text x="37" y="8">2</text>
          <text x="37" y="34">3</text><text x="5" y="34">4</text>
        </g>
      </svg>
      <span aria-label={label.map((size, i) => `Ребро ${i + 1} — ${size} мм`).join(', ')}>
        {label.join(' / ')} мм
      </span>
    </span>
  )
}

export type CutTemplate = { piece: CutPiece; side: 'start' | 'end'; contour: CutContour }

export function CutTemplatePreview({ piece, side, contour, onClose }: CutTemplate & { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const number = side === 'start' ? 1 : 2
  const svg = template(contour)
  const title = `Развёртка 1:1 · ${piece.partName} · рез ${number}`

  useEffect(() => {
    const element = dialog.current
    if (element && !element.open) element.showModal()
  }, [])

  function save() {
    const name = piece.partName.replace(/[<>:"/\\|?*]/g, '_')
    download(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `${name} - ч${piece.index} - рез ${number} - 1к1.svg`)
  }

  return (
    <dialog ref={dialog} className="cut-preview" aria-labelledby="cut-preview-title" onClose={onClose}>
      <header className="cut-preview-header">
        <h2 id="cut-preview-title">{title}</h2>
        <button type="button" className="btn" aria-label="Закрыть развёртку" onClick={() => dialog.current?.close()}>
          <X size={18} aria-hidden />
        </button>
      </header>
      <div className="cut-preview-image">
        <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} alt={title} />
      </div>
      <footer className="cut-preview-footer">
        <span>SVG для печати в масштабе 100 %</span>
        <button type="button" className="btn primary" onClick={save}><Download size={16} aria-hidden /> Скачать SVG</button>
      </footer>
    </dialog>
  )
}

export function CutMarking({ piece, side, pending, onPreview }: {
  piece: CutPiece
  side: 'start' | 'end'
  pending: boolean
  onPreview: (cut: CutTemplate) => void
}) {
  const end = piece[side]
  const contour = end.contour
  const values = cutEdgeSizes(piece, side)
  const curvedCut = end.kind === 'notch'
  const needsTemplate = curvedCut || (end.kind === 'miter' && contour?.strips.length === 1 && !piece.curved)
  return (
    <span className="cut-marking">
      <span className={'cut-angle ' + end.kind} title={curvedCut && end.saddleRadius !== undefined ? 'Радиус цилиндра выреза с учётом зазора' : undefined}>
        {curvedCut && (end.saddleRadius !== undefined ? <CircleDot size={14} aria-hidden /> : <Spline size={14} aria-hidden />)}
        {formatCutAngle(end)}
      </span>
      {end.note && <small className="cut-note">{end.note}</small>}
      {values && <EdgeMark values={values} />}
      {needsTemplate && (contour ? (
        <button type="button" className="cut-template" onClick={() => onPreview({ piece, side, contour })} aria-haspopup="dialog">
          <Eye size={14} aria-hidden /> Развёртка 1:1
        </button>
      ) : (
        <small className="cut-status">
          {pending ? 'Расчёт контура…' : piece.curved ? 'Развёртка доступна на прямом участке' : 'Контур развёртки не получен'}
        </small>
      ))}
    </span>
  )
}
