import { useRef, useState } from 'react'
import { fmt, type Coord } from '@/entities/project'
import { axes } from '@/shared/lib/viewport'
import { hasActiveModal } from '@/shared/ui'

export function Num({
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
        onChange={(e) => { skip.current = false; change(e.target.value) }}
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
          if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.nativeEvent.isComposing && !hasActiveModal() && ['KeyZ', 'KeyY'].includes(e.code)) {
            skip.current = true
            change(undefined)
          } else if (e.key === 'Escape') {
            skip.current = true
            e.currentTarget.blur()
          } else if (e.key === 'Enter') e.currentTarget.blur()
        }}
      />
      {unit && <em>{unit}</em>}
    </label>
  )
}
export function Points({ a, set }: { a: Coord; set: (v: Coord) => void }) {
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
export function MultiNodePoints({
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
