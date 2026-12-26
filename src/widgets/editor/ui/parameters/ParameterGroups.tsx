import { useId, useRef, useState, type ReactNode } from 'react'
import { ChevronRight, Search, X } from 'lucide-react'
import type { SceneObjectType } from '@/entities/project'
import { presentParameterGroups, type ParameterIdentity } from '../../model/objectParameterPresentation'

type ParameterMemory = {
  open: Record<string, boolean>
  target?: { key: string; group: string }
}

type Props<T extends ParameterIdentity> = {
  type: SceneObjectType
  fields: T[]
  children: (field: T) => ReactNode
  clearHover: () => void
  memory?: ParameterMemory
}

export function ParameterGroups<T extends ParameterIdentity>({
  type,
  fields,
  children,
  clearHover,
  memory,
}: Props<T>) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<Record<string, boolean>>(() => memory?.open ?? {})
  const prefix = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const groups = presentParameterGroups(type, fields, query)
  if (!fields.length) return null

  const filtering = Boolean(query.trim())
  function updateQuery(value: string) {
    clearHover()
    setQuery(value)
  }
  return (
    <div className="mt-3 grid min-w-0 gap-2">
      <div className="flex items-center gap-2 rounded-md border border-(--line) bg-(--bg) px-2.5 text-(--muted) focus-within:border-(--yellow)">
        <Search aria-hidden="true" size={16} />
        <input
          ref={inputRef}
          type="text"
          aria-label="Найти параметр"
          placeholder="Найти параметр"
          value={query}
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent py-2 text-sm text-white placeholder:text-(--muted)"
          onChange={(event) => updateQuery(event.target.value)}
        />
        {query && (
          <button
            type="button"
            aria-label="Сбросить поиск"
            title="Сбросить поиск"
            className="rounded p-1 hover:text-white"
            onClick={() => {
              updateQuery('')
              inputRef.current?.focus()
            }}
          >
            <X aria-hidden="true" size={14} />
          </button>
        )}
      </div>
      {!groups.length && (
        <div role="status" className="py-2 text-sm text-(--muted)">
          Ничего не найдено. Попробуйте другое название.
        </div>
      )}
      {groups.map((group, index) => {
        const isOpen = open[group.id] ?? index === 0
        const expanded = filtering || isOpen
        const panelId = prefix + group.id
        const caption = (
          <>
            <span className="flex-1 text-sm font-semibold">{group.title}</span>
            <span className="text-xs font-normal text-(--muted)">{group.fields.length}</span>
          </>
        )
        return (
          <div key={group.id} className="min-w-0 border-b border-(--line) pb-1">
            {filtering ? (
              <div className="flex items-center gap-2 py-2 text-sm font-semibold">{caption}</div>
            ) : (
              <button
                type="button"
                aria-expanded={expanded}
                aria-controls={panelId}
                className="flex w-full items-center gap-1.5 rounded px-1 py-2 text-left hover:bg-(--over)"
                onClick={() => {
                  clearHover()
                  const next = { ...open, [group.id]: !isOpen }
                  setOpen(next)
                  if (memory) {
                    memory.open = next
                    if (isOpen && memory.target?.group === group.id) memory.target = undefined
                  }
                }}
              >
                <ChevronRight
                  className={expanded ? 'rotate-90 text-(--yellow)' : 'text-(--muted)'}
                  aria-hidden="true"
                  size={15}
                />
                {caption}
              </button>
            )}
            <div id={panelId} hidden={!expanded}>
              {expanded && (
                <div className="grid gap-2 pb-2">
                  {group.fields.map((field) => {
                    if (!memory) return children(field)
                    const remember = () => {
                      memory.target = { key: field.key, group: group.id }
                      if (filtering && open[group.id] !== true) {
                        const next = { ...open, [group.id]: true }
                        memory.open = next
                        setOpen(next)
                      }
                    }
                    return (
                      <div
                        key={field.key}
                        data-inspector-parameter={field.key}
                        data-inspector-group={group.id}
                        onPointerDownCapture={remember}
                        onFocusCapture={remember}
                      >
                        {children(field)}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
