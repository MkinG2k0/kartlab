import { type CSSProperties } from 'react'
import { fmt, type RouteKind, type Part } from '@/entities/project'
import {
  ROUTE_CATALOG,
  getRoutePreset,
  routeBendLimit,
  routeMinBendRadius,
  routeProfile,
} from '@/entities/project/catalog'
import { type PartHoverParam } from '@/entities/project/ui'
import { Num } from '../EditorFields'
import type { SliderEvents } from './sliderEvents'

type Props = {
  single: Part
  patch: (changes: Partial<Part>) => void
  message: (message: string) => void
  setHoveredPartParam: React.Dispatch<React.SetStateAction<PartHoverParam | null>>
  previewRouteDiameter: (diameter: number) => void
  sliderEvents: SliderEvents
}

export function RouteInspector({
  single,
  patch,
  message,
  setHoveredPartParam,
  previewRouteDiameter,
  sliderEvents,
}: Props) {
  const preset = getRoutePreset(single.route!)
  const minR = routeMinBendRadius(single)
  const limitR = routeBendLimit(single.route!, single.w)
  const clampedD = Math.min(preset.max, Math.max(preset.min, single.w))
  const pct = preset.max > preset.min ? ((clampedD - preset.min) / (preset.max - preset.min)) * 100 : 0
  return (
    <section>
      <h3>Магистраль</h3>
      <div className="mt-3 grid gap-[7px]">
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
        <div
          className="param-field"
          onMouseEnter={() => setHoveredPartParam('diameter')}
          onMouseLeave={() => setHoveredPartParam((prev) => (prev === 'diameter' ? null : prev))}
        >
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
            {...sliderEvents}
          />
          <small className="param-hint">
            {minR === null
              ? `Прямая линия · Мин. радиус ≥ ${fmt(limitR)} мм`
              : `Мин. радиус гиба: R${fmt(minR, 1)} мм (норма ≥ ${fmt(limitR)} мм)`}
          </small>
        </div>
        {minR !== null && minR < limitR && (
          <p className="route-warn">
            Слишком крутой изгиб: R{fmt(minR, 1)} &lt; {fmt(limitR)} мм (возможен залом)
          </p>
        )}
      </div>
    </section>
  )
}
