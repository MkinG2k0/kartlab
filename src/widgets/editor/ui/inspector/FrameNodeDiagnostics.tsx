import { useEffect, useMemo, useState } from 'react'
import { fmt, type Coord, type Part, type PinGroup } from '@/entities/project'
import { describeInternalMiter } from '@/features/manufacturing'
import { inspectFrameNode, type FrameNodeCandidate } from '@/features/inspect-project'
import type { Plane } from '@/shared/lib/viewport'

type Props = {
  part: Part
  index: number
  parts: Part[]
  pins: PinGroup[]
  plane: Plane
  onHighlight: (points: [Coord, Coord] | null) => void
}

export function FrameNodeDiagnostics({ part, index, parts, pins, plane, onHighlight }: Props) {
  const [open, setOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<string>()
  const findings = useMemo(
    () => (open ? inspectFrameNode(parts, pins, part, index, plane) : null),
    [open, parts, pins, part, index, plane],
  )
  const cut = useMemo(() => (open ? describeInternalMiter(part, index) : null), [open, part, index])

  useEffect(() => {
    const match = findings && [...findings.near, ...findings.projected].find((item) => item.id === selectedId)
    onHighlight(match && findings ? [findings.reference, match.position] : null)
    return () => onHighlight(null)
  }, [findings, selectedId, onHighlight])

  function result(pair: FrameNodeCandidate, value: string) {
    return (
      <button
        key={pair.id}
        type="button"
        aria-pressed={selectedId === pair.id}
        title="Подсветить оба узла"
        className="flex w-full items-start justify-between gap-2 rounded-md border border-(--line) bg-(--bg) px-2 py-1.5 text-left text-xs hover:bg-(--over) aria-pressed:border-(--yellow)"
        onClick={() => setSelectedId((previous) => (previous === pair.id ? undefined : pair.id))}
      >
        <span className="min-w-0 break-words">
          {pair.partName} · узел {pair.index + 1}
        </span>
        <span className="shrink-0 text-(--muted)">{value}</span>
      </button>
    )
  }

  return (
    <section>
      <details
        onToggle={(event) => {
          setOpen(event.currentTarget.open)
          if (!event.currentTarget.open) setSelectedId(undefined)
        }}
      >
        <summary className="cursor-pointer text-sm font-semibold">Диагностика узла {index + 1}</summary>
        {findings && (
          <div className="mt-2 grid gap-2 text-xs">
            {findings.near.length > 0 && (
              <div className="grid gap-1">
                <p className="text-(--muted)">Близкие узлы без общей привязки (до 1 мм)</p>
                {findings.near.slice(0, 5).map((pair) => result(pair, fmt(pair.distanceMm, 2) + ' мм'))}
                {findings.near.length > 5 && <small>Ещё {findings.near.length - 5}</small>}
              </div>
            )}
            {findings.projected.length > 0 && (
              <div className="grid gap-1">
                <p className="text-(--muted)">
                  С виду совпадают в {plane}, но отличаются по {findings.axis}
                </p>
                {findings.projected
                  .slice(0, 5)
                  .map((pair) => result(pair, `Δ${findings.axis} ${fmt(pair.normalDeltaMm, 2)} мм`))}
                {findings.projected.length > 5 && <small>Ещё {findings.projected.length - 5}</small>}
              </div>
            )}
            {!findings.near.length && !findings.projected.length && (
              <p className="text-(--muted)">У этого узла не найдено близких совпадений.</p>
            )}
            {cut && (
              <div className="grid gap-1 border-t border-(--line) pt-2">
                <h3>Резы внутреннего стыка</h3>
                {(
                  [
                    ['Входящий участок', cut.incoming],
                    ['Исходящий участок', cut.outgoing],
                  ] as const
                ).map(([label, end]) => (
                  <div key={label}>
                    <span className="text-(--muted)">{label}: </span>
                    {end.planar
                      ? `${fmt(end.cutDeg)}° к оси · ${fmt(end.bevelDeg)}° от прямого реза`
                      : end.label}
                  </div>
                ))}
                {(cut.incoming.compound || cut.outgoing.compound) && (
                  <p className="text-(--muted)">
                    Двойной скос — один торец с наклоном в двух направлениях. Разметка по четырём рёбрам есть
                    в отчёте.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
        {open && !findings && (
          <p className="mt-2 text-xs text-(--muted)">Выберите обычный узел линии или контура.</p>
        )}
      </details>
    </section>
  )
}
