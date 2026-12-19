import { useEffect, useId, useRef, useState } from 'react'
import { Scissors, SlidersHorizontal, Waypoints } from 'lucide-react'
import type { Settings } from '../lib/view'
import { Num } from './EditorFields'

type Props = {
  settings: Pick<Settings, 'lines' | 'step'>
  setLines: (lines: boolean) => void
  setStep: (step: number) => void
  hasAutoJoint: boolean
  hasJoints: boolean
  toggleAutoJoint: () => void
  openJoints: () => void
}

export function EditorToolbarSettings({
  settings,
  setLines,
  setStep,
  hasAutoJoint,
  hasJoints,
  toggleAutoJoint,
  openJoints,
}: Props) {
  const panelId = useId()
  const [expanded, setExpanded] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!expanded) return
    const dismissOutside = (event: MouseEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setExpanded(false)
    }
    document.addEventListener('click', dismissOutside, true)
    return () => document.removeEventListener('click', dismissOutside, true)
  }, [expanded])

  return (
    <div
      ref={root}
      className="flex items-center"
      onBlur={(event) => {
        if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget))
          setExpanded(false)
      }}
      onKeyDown={(event) => {
        if (!expanded || event.key !== 'Escape') return
        event.stopPropagation()
        setExpanded(false)
        trigger.current?.focus()
      }}
    >
      <button
        ref={trigger}
        type="button"
        className={'relative' + (expanded ? ' chosen' : '')}
        aria-label="Настройки инструментов"
        aria-expanded={expanded}
        aria-controls={panelId}
        title="Настройки инструментов"
        onClick={() => setExpanded((open) => !open)}
      >
        <SlidersHorizontal aria-hidden="true" />
        {hasAutoJoint && (
          <span
            aria-hidden="true"
            className="toolbar-settings-indicator absolute end-1 top-1 size-1.5 rounded-full"
          />
        )}
      </button>
      <div
        id={panelId}
        role="region"
        aria-label="Настройки инструментов"
        hidden={!expanded}
        className="toolbar-settings absolute top-full z-30 max-h-[60dvh] w-[min(248px,calc(100vw-24px))] overflow-auto rounded-lg border p-2 shadow-xl"
      >
        <fieldset className="grid gap-1">
          <legend className="toolbar-group-label px-2 py-1">Вид и привязка</legend>
          <button
            type="button"
            className={settings.lines ? 'chosen' : ''}
            title="Все линии · J"
            aria-pressed={settings.lines}
            onClick={() => setLines(!settings.lines)}
          >
            <Waypoints aria-hidden="true" />
            <span>Все линии</span>
          </button>
          <div className="px-2 py-1">
            <Num label="Шаг" unit="мм" value={settings.step} set={setStep} />
          </div>
        </fieldset>
        <fieldset className="mt-2 grid gap-1">
          <legend className="toolbar-group-label px-2 py-1">Стыки труб</legend>
          <button
            type="button"
            className={hasAutoJoint ? 'chosen' : ''}
            title="Автоматическая подрезка врезок труб"
            aria-pressed={hasAutoJoint}
            onClick={toggleAutoJoint}
          >
            <Scissors aria-hidden="true" />
            <span>Авто-врез</span>
          </button>
          <button
            type="button"
            title="Обработка стыков"
            className={hasJoints ? 'chosen' : ''}
            onClick={() => {
              setExpanded(false)
              trigger.current?.focus()
              openJoints()
            }}
          >
            <Scissors aria-hidden="true" />
            <span>Стыки</span>
          </button>
        </fieldset>
      </div>
    </div>
  )
}
