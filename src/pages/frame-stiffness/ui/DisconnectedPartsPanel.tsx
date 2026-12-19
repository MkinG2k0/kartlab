import { CircleAlert } from 'lucide-react'
import type { DisconnectedPart } from '@/features/frame-stiffness'

export function DisconnectedPartsPanel({ parts, selected, onSelect }: {
  parts: readonly DisconnectedPart[]
  selected?: string
  onSelect: (id?: string) => void
}) {
  if (!parts.length) return null
  return (
    <section aria-label="Несоединённые участки" className="space-y-2 rounded-xl border border-red-400/40 bg-red-950/25 p-4">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-red-200">
        <CircleAlert size={16} className="shrink-0" /> Несоединённые участки ({parts.length})
      </h2>
      <p className="text-xs text-neutral-300">
        Красным на схеме показаны отдельные группы. Нажми название трубы, чтобы приблизить её.
      </p>
      <ul className="max-h-44 space-y-1 overflow-y-auto">
        {parts.map(({ id, name }) => (
          <li key={id}>
            <button type="button" aria-pressed={selected === id} onClick={() => onSelect(selected === id ? undefined : id)}
              className={'w-full rounded-md border px-2 py-1.5 text-left text-xs focus-visible:outline-2 focus-visible:outline-red-300 ' +
              (selected === id ? 'border-red-300 bg-red-400/20 text-red-50' : 'border-transparent bg-neutral-950/60 text-red-200 hover:border-red-400/60')}>
              {name}
            </button>
          </li>
        ))}
      </ul>
      {selected && <button type="button" className="text-xs text-neutral-200 underline" onClick={() => onSelect()}>
        Вернуть общий вид
      </button>}
    </section>
  )
}
