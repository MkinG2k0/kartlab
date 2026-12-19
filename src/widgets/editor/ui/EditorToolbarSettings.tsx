import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { LoaderCircle, Scissors, SlidersHorizontal, TriangleAlert, Waypoints } from 'lucide-react'
import { axes, normal, type Projection3d } from '@/shared/lib/viewport'
import type { Settings } from '../lib/view'
import { Num } from './EditorFields'
import { EditorViewPresets, type EditorViewPresetsOptions } from './EditorViewPresets'

type PlaneSettings = Pick<Settings, 'plane' | 'height'>

export type EditorJointStatus = {
  warnings: number
  pending: boolean
  progress: number
  joints: number
  caps: number
}

type DisclosureProps = {
  stage?: boolean
  indicator?: 'active' | 'warning'
  children: (close: () => void) => ReactNode
}

function ToolSettingsDisclosure({ stage, indicator, children }: DisclosureProps) {
  const panelId = useId()
  const [expanded, setExpanded] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)

  function close() {
    setExpanded(false)
    trigger.current?.focus()
  }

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
        if (!(event.target instanceof HTMLSelectElement)) close()
      }}
    >
      <button
        ref={trigger}
        type="button"
        className={'relative' + (expanded ? ' chosen' : '')}
        aria-label="Настройки инструментов"
        aria-description={indicator === 'warning' ? 'Проверьте стыки' : undefined}
        aria-expanded={expanded}
        aria-controls={panelId}
        title={indicator === 'warning' ? 'Настройки инструментов · Проверьте стыки' : 'Настройки инструментов'}
        onClick={() => setExpanded((open) => !open)}
      >
        <SlidersHorizontal aria-hidden="true" />
        {indicator && (
          <span
            aria-hidden="true"
            className={
              'toolbar-settings-indicator absolute end-1 top-1 size-1.5 rounded-full' +
              (indicator === 'warning' ? ' warning' : '')
            }
          />
        )}
      </button>
      <div
        id={panelId}
        role="region"
        aria-label="Настройки инструментов"
        hidden={!expanded}
        className={
          'toolbar-settings absolute top-full z-30 max-h-[60dvh] w-[min(248px,calc(100vw-24px))] overflow-auto rounded-lg border p-2 shadow-xl' +
          (stage ? ' toolbar-settings-stage' : '')
        }
      >
        {children(close)}
      </div>
    </div>
  )
}

type PlaneOffsetProps = { settings: PlaneSettings; setHeight: (height: number) => void }

function PlaneOffset({ settings, setHeight }: PlaneOffsetProps) {
  return (
    <div className="px-2 py-1">
      <Num
        label={'Смещение · ' + axes[normal(settings.plane)]}
        value={settings.height}
        set={setHeight}
        unit="мм"
      />
    </div>
  )
}

export function EditorMeasurementViewSettings(props: PlaneOffsetProps) {
  return (
    <ToolSettingsDisclosure stage>
      {() => (
        <fieldset>
          <legend className="px-2 py-1 text-[10px] leading-[14px] font-[650] tracking-[0.035em] text-[var(--muted)]">Рабочая плоскость</legend>
          <PlaneOffset {...props} />
        </fieldset>
      )}
    </ToolSettingsDisclosure>
  )
}

type Props = {
  settings: PlaneSettings & Pick<Settings, 'lines' | 'step'>
  setLines: (lines: boolean) => void
  setStep: (step: number) => void
  setHeight: (height: number) => void
  projection3d: Projection3d
  setProjection3d: (value: Projection3d) => void
  iconsOnly: boolean
  setIconsOnly: (value: boolean) => void
  viewPresets?: EditorViewPresetsOptions
  hasAutoJoint: boolean
  jointStatus?: EditorJointStatus
  toggleAutoJoint: () => void
  openJoints: () => void
}

export function EditorToolbarSettings({
  settings,
  setLines,
  setStep,
  setHeight,
  projection3d,
  setProjection3d,
  iconsOnly,
  setIconsOnly,
  viewPresets,
  hasAutoJoint,
  jointStatus,
  toggleAutoJoint,
  openJoints,
}: Props) {
  const indicator =
    jointStatus?.warnings && !jointStatus.pending
      ? 'warning'
      : hasAutoJoint || jointStatus?.pending
        ? 'active'
        : undefined
  return (
    <ToolSettingsDisclosure indicator={indicator}>
      {(close) => (
        <>
          <fieldset className="grid gap-1">
            <legend className="px-2 py-1 text-[10px] leading-[14px] font-[650] tracking-[0.035em] text-[var(--muted)]">Вид и привязка</legend>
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
            <PlaneOffset settings={settings} setHeight={setHeight} />
            <label className="grid gap-1 px-2 py-1 text-xs text-[var(--muted)]">
              <span>Проекция 3D</span>
              <select
                className="min-w-0 rounded-md border border-[var(--line)] bg-[#131519] px-2 py-1.5 text-[#f2f4f8]"
                value={projection3d}
                onChange={(event) =>
                  setProjection3d(event.target.value === 'perspective' ? 'perspective' : 'orthographic')
                }
              >
                <option value="orthographic">Ортографическая</option>
                <option value="perspective">Перспективная</option>
              </select>
            </label>
            <label className="flex items-center gap-2 px-2 py-1 text-xs text-[#c5cad4]">
              <input
                type="checkbox"
                checked={iconsOnly}
                onChange={(event) => setIconsOnly(event.target.checked)}
                className="size-4 shrink-0 accent-[var(--yellow)] focus-visible:ring-2 focus-visible:ring-[var(--yellow)]"
              />
              Только иконки в панели
            </label>
          </fieldset>
          {viewPresets && (
            <EditorViewPresets
              {...viewPresets}
              setObjectsHidden={(hidden) => {
                viewPresets.setObjectsHidden(hidden)
                close()
              }}
              openCutReview={viewPresets.openCutReview && (() => {
                close()
                viewPresets.openCutReview?.()
              })}
            />
          )}
          <fieldset className="mt-2 grid gap-1">
            <legend className="px-2 py-1 text-[10px] leading-[14px] font-[650] tracking-[0.035em] text-[var(--muted)]">Стыки труб</legend>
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
              className={jointStatus ? 'chosen' : ''}
              onClick={() => {
                close()
                openJoints()
              }}
            >
              <Scissors aria-hidden="true" />
              <span>Стыки</span>
            </button>
            {jointStatus && (
              <div
                role="status"
                className={
                  'flex items-center gap-1.5 px-2 py-1 text-xs' +
                  (jointStatus.warnings && !jointStatus.pending ? ' text-[#ffad98]' : ' text-[var(--muted)]')
                }
              >
                {jointStatus.pending ? (
                  <>
                    <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />
                    Расчёт стыков · {jointStatus.progress}%
                  </>
                ) : jointStatus.warnings ? (
                  <>
                    <TriangleAlert aria-hidden="true" className="size-3.5" />
                    Проверьте стыки · {jointStatus.warnings}
                  </>
                ) : (
                  <>
                    Стыки · {jointStatus.joints}
                    {jointStatus.caps > 0 ? ' · Заглушки: ' + jointStatus.caps : ''}
                  </>
                )}
              </div>
            )}
          </fieldset>
        </>
      )}
    </ToolSettingsDisclosure>
  )
}
