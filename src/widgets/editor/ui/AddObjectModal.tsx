import { useRef, useState } from 'react'
import {
  Anchor,
  Blocks,
  Link2,
  Armchair,
  Battery,
  Box,
  Cable,
  CircleDot,
  Cog,
  Cone,
  Crosshair,
  Cylinder,
  Disc,
  Droplets,
  Flame,
  Fuel,
  GitFork,
  Globe,
  Hexagon,
  Lightbulb,
  Pencil,
  PenTool,
  Pill,
  Plus,
  RectangleHorizontal,
  Settings,
  Shield,
  SlidersHorizontal,
  Spline,
  Torus,
  Wrench,
  Zap,
} from 'lucide-react'
import {
  fmt,
  palette,
  type CustomObjectDef,
  type ObjectCategory,
  type Part,
  type RouteKind,
  type SceneObject,
  type SceneObjectType,
} from '@/entities/project'
import {
  OBJECT_CATALOG,
  PRIMITIVE_CATALOG,
  getCatalogEntry,
  sliderBounds,
  validateObjectParams,
} from '@/entities/project/catalog'
import { ROUTE_CATALOG, getRoutePreset, routeBendLimit } from '@/entities/project/catalog'
import { Modal } from '@/shared/ui'
import { ObjectPreview3D } from '@/entities/project/ui'
import { ParameterGroups } from './parameters/ParameterGroups'

export type AddModalTab = ObjectCategory | 'route'

export type RouteDraft = {
  kind: RouteKind
  diameter: number
  color: string
  name: string
}

const ITEM_ICONS: Record<SceneObjectType, typeof Box> = {
  box: Box,
  cylinder: Cylinder,
  torus: Torus,
  sphere: Globe,
  cone: Cone,
  capsule: Pill,
  prism: Hexagon,
  plate: RectangleHorizontal,
  wheel: Disc,
  shock: SlidersHorizontal,
  chain: Link2,
  sprocket: Cog,
  engine: Cog,
  gearbox: Settings,
  fuel_tank: Fuel,
  steering: CircleDot,
  cv_joint: Wrench,
  seat: Armchair,
  pedals: SlidersHorizontal,
  brake: Disc,
  battery: Battery,
  light: Lightbulb,
  bracket: Anchor,
  a_arm: GitFork,
  skid_plate: Shield,
  rear_axle: Cog,
  rear_swingarm: GitFork,
  pivot_bushing: CircleDot,
  kart_pedal: SlidersHorizontal,
  custom: Blocks,
}

const ROUTE_ICONS: Record<RouteKind, typeof Cable> = {
  brake_hose: Cable,
  wire: Zap,
  harness: Spline,
  fuel_hose: Flame,
  coolant_hose: Droplets,
  cable: Wrench,
}

export function PrimitiveIcon({ type, style }: { type: SceneObjectType; style?: React.CSSProperties }) {
  const Icon = ITEM_ICONS[type] ?? Box
  return <Icon style={style} />
}

export function RouteIcon({ kind, style }: { kind: RouteKind; style?: React.CSSProperties }) {
  const Icon = ROUTE_ICONS[kind] ?? Cable
  return <Icon style={style} />
}

function ParamField({
  value,
  set,
  label,
  unit = '',
  hint,
  min,
  max,
  step,
  onHover,
}: {
  value: number
  set: (n: number) => void
  label: string
  unit?: string
  hint?: string
  min: number
  max: number
  step: number
  onHover?: (active: boolean) => void
}) {
  const [raw, change] = useState<string>()
  const skip = useRef(false)
  const clamped = Math.min(max, Math.max(min, value))
  const pct = max > min ? ((clamped - min) / (max - min)) * 100 : 0
  return (
    <div
      className="param-field"
      onMouseEnter={() => onHover?.(true)}
      onMouseLeave={() => onHover?.(false)}
    >
      <label className="number">
        <span>{label}</span>
        <input
          aria-label={label}
          inputMode="decimal"
          value={raw ?? fmt(value)}
          onChange={(e) => change(e.target.value)}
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
            if (e.key === 'Escape') {
              skip.current = true
              e.currentTarget.blur()
            } else if (e.key === 'Enter') e.currentTarget.blur()
          }}
        />
        {unit && <em>{unit}</em>}
      </label>
      <input
        type="range"
        className="param-range"
        aria-label={label + ' ползунок'}
        min={min}
        max={max}
        step={step}
        value={clamped}
        style={{ '--pct': pct + '%' } as React.CSSProperties}
        onChange={(e) => {
          change(undefined)
          set(Number(e.target.value))
        }}
      />
      {hint && <small className="param-hint">{hint}</small>}
    </div>
  )
}

type Props = {
  initialTab?: AddModalTab
  existingObjects: SceneObject[]
  existingParts: Part[]
  customObjects?: CustomObjectDef[]
  selectedPartIds?: string[]
  pickerMode?: boolean
  allowCustom?: boolean
  onTabChange?: (tab: AddModalTab) => void
  onOpenBuilder?: (customId?: string) => void
  onAddNow: (draft: Omit<SceneObject, 'id' | 'pos'>) => void
  onStartPlace: (draft: Omit<SceneObject, 'id' | 'pos'>) => void
  onStartPlaceTwoPoint?: (draft: Omit<SceneObject, 'id' | 'pos'>) => void
  onStartPickPlateLines?: (draft: Omit<SceneObject, 'id' | 'pos'>) => void
  onStartRoute: (draft: RouteDraft) => void
  onAddRouteNow: (draft: RouteDraft) => void
  close: () => void
}

export function AddObjectModal({
  initialTab = 'primitive',
  existingObjects,
  existingParts,
  customObjects = [],
  selectedPartIds,
  pickerMode = false,
  allowCustom = true,
  onTabChange,
  onOpenBuilder,
  onAddNow,
  onStartPlace,
  onStartPlaceTwoPoint,
  onStartPickPlateLines,
  onStartRoute,
  onAddRouteNow,
  close,
}: Props) {
  customObjects = customObjects.filter((def) => def.items.length || def.parts.length)
  const safeInitialTab: AddModalTab =
    (initialTab === 'custom' && (!allowCustom || pickerMode)) || (pickerMode && initialTab === 'route')
      ? 'primitive' : initialTab
  const [tab, setTab] = useState<AddModalTab>(safeInitialTab)
  const initialList = safeInitialTab === 'object' ? OBJECT_CATALOG : PRIMITIVE_CATALOG
  const [selectedType, setSelectedType] = useState<SceneObjectType>(
    safeInitialTab === 'custom' ? 'custom' : initialList[0].type,
  )
  const [selectedCustomId, setSelectedCustomId] = useState<string>(() => customObjects[0]?.id ?? '')
  const activeCustomId =
    tab === 'custom'
      ? customObjects.some((c) => c.id === selectedCustomId)
        ? selectedCustomId
        : (customObjects[0]?.id ?? '')
      : undefined
  const entry = getCatalogEntry(tab === 'custom' ? 'custom' : selectedType, activeCustomId)
  const [rawParams, setParams] = useState<Record<string, number>>(() =>
    safeInitialTab === 'custom' ? {} : { ...entry.defaults },
  )
  const params = tab === 'custom' ? { ...entry.defaults, ...rawParams } : rawParams
  const [color, setColor] = useState(entry.defaultColor)
  const [opacity, setOpacity] = useState(1)
  const [name, setName] = useState('')
  const [hoveredParamKey, setHoveredParamKey] = useState<string | null>(null)
  const prelinkedParts = (selectedPartIds ?? []).filter((id) =>
    existingParts.some((pt) => pt.id === id && !pt.route),
  )
  const [sourcePartIds, setSourcePartIds] = useState<string[]>(() =>
    safeInitialTab !== 'custom' && initialList[0].type === 'skid_plate' ? prelinkedParts : [],
  )

  const isLinkedPlate = tab !== 'custom' && selectedType === 'skid_plate' && sourcePartIds.length > 0

  const [selectedRoute, setSelectedRoute] = useState<RouteKind>('brake_hose')
  const routePreset = getRoutePreset(selectedRoute)
  const [routeDiameter, setRouteDiameter] = useState(routePreset.defaultDiameter)
  const [routeColor, setRouteColor] = useState(routePreset.defaultColor)
  const [routeName, setRouteName] = useState('')

  function chooseItem(type: SceneObjectType, customId?: string) {
    const next = getCatalogEntry(type, customId)
    setSelectedType(type)
    if (customId !== undefined) setSelectedCustomId(customId)
    setParams(type === 'custom' ? {} : { ...next.defaults })
    setColor(next.defaultColor)
    setOpacity(1)
    setName('')
    setHoveredParamKey(null)
    setSourcePartIds(type === 'skid_plate' ? prelinkedParts : [])
  }

  function chooseRoute(kind: RouteKind) {
    const next = getRoutePreset(kind)
    setSelectedRoute(kind)
    setRouteDiameter(next.defaultDiameter)
    setRouteColor(next.defaultColor)
    setRouteName('')
  }

  function switchTab(nextTab: AddModalTab) {
    setTab(nextTab)
    onTabChange?.(nextTab)
    if (nextTab === 'primitive' || nextTab === 'object') {
      const list = nextTab === 'primitive' ? PRIMITIVE_CATALOG : OBJECT_CATALOG
      if (list.length) chooseItem(list[0].type)
    } else if (nextTab === 'custom') {
      const firstId = customObjects.some((c) => c.id === selectedCustomId)
        ? selectedCustomId
        : (customObjects[0]?.id ?? '')
      chooseItem('custom', firstId)
    } else {
      chooseRoute(selectedRoute)
    }
  }

  const catalog = tab === 'object' ? OBJECT_CATALOG : PRIMITIVE_CATALOG

  let seq = existingObjects.length + 1
  const defaultPrefix = entry.defaultName + ' '
  while (existingObjects.some((x) => x.name === defaultPrefix + seq)) seq++
  const defaultName = defaultPrefix + seq

  let routeSeq = existingParts.length + 1
  const routePrefix = routePreset.defaultName + ' '
  while (existingParts.some((x) => x.name === routePrefix + routeSeq)) routeSeq++
  const defaultRouteName = routePrefix + routeSeq

  const error =
    tab === 'custom' && !activeCustomId
      ? 'Нет доступных пользовательских объектов'
      : validateObjectParams(tab === 'custom' ? 'custom' : selectedType, params, activeCustomId)

  function makeDraft(): Omit<SceneObject, 'id' | 'pos'> {
    const actualType: SceneObjectType = tab === 'custom' ? 'custom' : selectedType
    return {
      name: name.trim() || defaultName,
      category: entry.category,
      type: actualType,
      ...(actualType === 'custom' && activeCustomId ? { customId: activeCustomId } : {}),
      rot: [0, 0, 0],
      params: actualType === 'custom'
        ? Object.fromEntries(entry.fields.filter((field) => Object.hasOwn(params, field.key) && params[field.key] !== entry.defaults[field.key])
          .map((field) => [field.key, params[field.key]]))
        : { ...params },
      color,
      ...(opacity < 0.999 ? { opacity } : {}),
      ...(actualType === 'skid_plate' && sourcePartIds.length ? { sourcePartIds: [...sourcePartIds] } : {}),
    }
  }

  function makeRouteDraft(): RouteDraft {
    return {
      kind: selectedRoute,
      diameter: routeDiameter,
      color: routeColor,
      name: routeName.trim() || defaultRouteName,
    }
  }

  return (
    <Modal title={pickerMode ? 'Добавить узел или примитив в объект' : 'Добавить элемент'} wide full close={close}>
      <div className="catalog-modal">
        <div className="switch catalog-tabs" role="tablist" aria-label="Категории элементов">
          <button
            role="tab"
            aria-selected={tab === 'primitive'}
            className={tab === 'primitive' ? 'on' : ''}
            onClick={() => switchTab('primitive')}
          >
            Примитивы <small>{PRIMITIVE_CATALOG.length}</small>
          </button>
          <button
            role="tab"
            aria-selected={tab === 'object'}
            className={tab === 'object' ? 'on' : ''}
            onClick={() => switchTab('object')}
          >
            Объекты <small>{OBJECT_CATALOG.length}</small>
          </button>
          {!pickerMode && allowCustom && (
            <button
              role="tab"
              aria-selected={tab === 'custom'}
              className={tab === 'custom' ? 'on' : ''}
              onClick={() => switchTab('custom')}
            >
              Свои объекты <small>{customObjects.length}</small>
            </button>
          )}
          {!pickerMode && (
            <button
              role="tab"
              aria-selected={tab === 'route'}
              className={tab === 'route' ? 'on' : ''}
              onClick={() => switchTab('route')}
            >
              Магистрали <small>{ROUTE_CATALOG.length}</small>
            </button>
          )}
        </div>

        <div className="catalog-body">
          {tab === 'route' ? (
            <>
              <div className="catalog-grid">
                {ROUTE_CATALOG.map((item) => {
                  const Icon = ROUTE_ICONS[item.kind] ?? Cable
                  const active = item.kind === selectedRoute
                  return (
                    <button
                      key={item.kind}
                      type="button"
                      className={'catalog-card ' + (active ? 'active' : '')}
                      onClick={() => chooseRoute(item.kind)}
                    >
                      <span className="catalog-icon" style={{ color: item.defaultColor }}>
                        <Icon />
                      </span>
                      <strong>{item.label}</strong>
                      <small>{item.shortDesc}</small>
                    </button>
                  )
                })}
              </div>

              <div className="catalog-config">
                <div className="catalog-config-head">
                  <span className="catalog-icon" style={{ color: routeColor }}>
                    <RouteIcon kind={selectedRoute} />
                  </span>
                  <div>
                    <h3>{routePreset.label}</h3>
                    <p>{routePreset.shortDesc}</p>
                  </div>
                </div>

                <label className="catalog-name-label">
                  <span>Название</span>
                  <input
                    className="field w-full"
                    aria-label="Название магистрали"
                    placeholder={defaultRouteName}
                    maxLength={70}
                    value={routeName}
                    onChange={(e) => setRouteName(e.target.value)}
                  />
                </label>

                <div className="mt-3 grid gap-[7px]">
                  <ParamField
                    key={'route:' + selectedRoute}
                    label="Диаметр Ø"
                    unit="мм"
                    min={routePreset.min}
                    max={routePreset.max}
                    step={routePreset.step}
                    value={routeDiameter}
                    hint={`Мин. радиус гиба ≥ ${routeBendLimit(selectedRoute, routeDiameter)} мм · Фитинги: 2× ${routePreset.fittingLabel}`}
                    set={(v) => setRouteDiameter(Math.max(routePreset.min, Math.min(routePreset.max, v)))}
                  />
                </div>

                <div className="flex flex-col gap-[10px] border-t border-[var(--line)] pt-2">
                  <span className="sub-label">Цвет изоляции / оболочки</span>
                  <div className="colors">
                    {palette.map((c) => (
                      <button
                        key={c}
                        type="button"
                        title={c}
                        aria-label={'Цвет магистрали ' + c}
                        className={c === routeColor ? 'colored' : ''}
                        style={{ background: c }}
                        onClick={() => setRouteColor(c)}
                      />
                    ))}
                    <label title="Свой цвет">
                      <input type="color" value={routeColor} onChange={(e) => setRouteColor(e.target.value)} />
                    </label>
                  </div>
                </div>

                <div className="route-info-box">
                  Трасса рисуется по узлам Безье прямо к портам (ГТЦ, суппорт, клеммы АКБ) и считается в отчёте отдельно от труб рамы.
                </div>

                <div className="catalog-actions">
                  <button
                    type="button"
                    className="btn primary"
                    onClick={() => onStartRoute(makeRouteDraft())}
                  >
                    <PenTool />
                    Проложить по точкам
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => onAddRouteNow(makeRouteDraft())}
                  >
                    <Plus />
                    Добавить отрезок в центр
                  </button>
                </div>
              </div>

              <ObjectPreview3D
                type={selectedType}
                params={params}
                color={routeColor}
                opacity={1}
                routePreview={{
                  kind: selectedRoute,
                  diameter: routeDiameter,
                  color: routeColor,
                }}
              />
            </>
          ) : tab === 'custom' && customObjects.length === 0 ? (
            <div className="custom-empty-catalog">
              <Blocks size={36} strokeWidth={1.3} />
              <h3>Свои объекты пока не созданы</h3>
              <p>
                Соберите в конструкторе типовую подвеску, кронштейн или подрамник из труб и деталей, задайте им
                параметры (размеры, смещения, наличие узлов) и используйте в любых проектах.
              </p>
              {onOpenBuilder && (
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => {
                    close()
                    onOpenBuilder()
                  }}
                >
                  <Plus />
                  Открыть конструктор объектов
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="catalog-grid">
                {tab === 'custom' ? (
                  <>
                    {customObjects.map((c) => {
                      const active = c.id === activeCustomId
                      const count = c.items.length + c.parts.length
                      return (
                        <button
                          key={c.id}
                          type="button"
                          className={'catalog-card ' + (active ? 'active' : '')}
                          onClick={() => chooseItem('custom', c.id)}
                        >
                          <span className="catalog-icon" style={{ color: c.defaultColor }}>
                            <Blocks />
                          </span>
                          <strong>{c.name}</strong>
                          <small>
                            {count} эл. · {c.paramDefs.length} парам.
                          </small>
                        </button>
                      )
                    })}
                    {onOpenBuilder && (
                      <button
                        type="button"
                        className="catalog-card catalog-card-new"
                        onClick={() => {
                          close()
                          onOpenBuilder()
                        }}
                      >
                        <span className="catalog-icon">
                          <Plus />
                        </span>
                        <strong>Создать объект</strong>
                        <small>Открыть конструктор</small>
                      </button>
                    )}
                  </>
                ) : (
                  catalog.map((item) => {
                    const Icon = ITEM_ICONS[item.type] ?? Box
                    const active = item.type === selectedType
                    return (
                      <button
                        key={item.type}
                        type="button"
                        className={'catalog-card ' + (active ? 'active' : '')}
                        onClick={() => chooseItem(item.type)}
                      >
                        <span className="catalog-icon" style={{ color: item.defaultColor }}>
                          <Icon />
                        </span>
                        <strong>{item.label}</strong>
                        <small>{item.shortDesc}</small>
                      </button>
                    )
                  })
                )}
              </div>

              <div className="catalog-config">
                <div className="catalog-config-head">
                  <span className="catalog-icon" style={{ color }}>
                    <PrimitiveIcon type={tab === 'custom' ? 'custom' : selectedType} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3>{entry.label}</h3>
                    <p>{entry.shortDesc}</p>
                  </div>
                  {tab === 'custom' && activeCustomId && onOpenBuilder && (
                    <button
                      type="button"
                      className="btn"
                      title="Изменить шаблон объекта в конструкторе (обновится во всех проектах)"
                      onClick={() => {
                        close()
                        onOpenBuilder(activeCustomId)
                      }}
                    >
                      <Pencil size={15} />
                      Изменить
                    </button>
                  )}
                </div>

                <label className="catalog-name-label">
                  <span>Название</span>
                  <input
                    className="field w-full"
                    aria-label="Название элемента"
                    placeholder={defaultName}
                    maxLength={70}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>

                {tab !== 'custom' && selectedType === 'skid_plate' && (
                  <div className="plate-lines-box">
                    <div className="plate-lines-head">
                      <span className="sub-label">
                        Линии контура (заполнение полости) · {sourcePartIds.length}
                      </span>
                      {sourcePartIds.length > 0 && (
                        <button
                          type="button"
                          className="plate-lines-clear"
                          onClick={() => setSourcePartIds([])}
                        >
                          Сбросить
                        </button>
                      )}
                    </div>
                    {existingParts.some((pt) => !pt.route) ? (
                      <div className="plate-lines-list">
                        {existingParts
                          .filter((pt) => !pt.route)
                          .sort((a, b) => Number(Boolean(b.closed)) - Number(Boolean(a.closed)))
                          .map((pt) => {
                            const on = sourcePartIds.includes(pt.id)
                            return (
                              <label key={pt.id} className={'plate-line-item' + (on ? ' on' : '')}>
                                <input
                                  type="checkbox"
                                  checked={on}
                                  onChange={() =>
                                    setSourcePartIds((prev) =>
                                      prev.includes(pt.id) ? prev.filter((x) => x !== pt.id) : [...prev, pt.id],
                                    )
                                  }
                                />
                                <span>{pt.name}</span>
                                {pt.closed && <small className="plate-line-tag">замкн.</small>}
                              </label>
                            )
                          })}
                      </div>
                    ) : (
                      <small className="param-hint">
                        В проекте пока нет линий рамы — лист будет создан по ширине/длине.
                      </small>
                    )}
                  </div>
                )}

                <ParameterGroups
                  key={entry.type + ':' + (activeCustomId ?? '')}
                  type={entry.type}
                  fields={
                    isLinkedPlate ? entry.fields.filter((field) => field.key !== 'w' && field.key !== 'd') : entry.fields
                  }
                  clearHover={() => setHoveredParamKey(null)}
                >
                  {(f) => {
                    const curVal = params[f.key] ?? entry.defaults[f.key]
                    if (f.kind === 'toggle') {
                      const on = curVal >= 0.5
                      return (
                        <div
                          key={(activeCustomId || selectedType) + ':' + f.key}
                          className="param-field"
                          onMouseEnter={() => setHoveredParamKey(f.key)}
                          onMouseLeave={() => setHoveredParamKey((prev) => (prev === f.key ? null : prev))}
                        >
                          <div className="param-toggle-row">
                            <span>{f.label}</span>
                            <div className="switch param-toggle-seg" role="group" aria-label={f.label}>
                              <button
                                type="button"
                                className={!on ? 'on' : ''}
                                onClick={() => setParams((prev) => ({ ...prev, [f.key]: 0 }))}
                              >
                                Нет
                              </button>
                              <button
                                type="button"
                                className={on ? 'on' : ''}
                                onClick={() => setParams((prev) => ({ ...prev, [f.key]: 1 }))}
                              >
                                Да
                              </button>
                            </div>
                          </div>
                          {f.hint && <small className="param-hint">{f.hint}</small>}
                        </div>
                      )
                    }
                    if (f.kind === 'choice' && f.options?.length) {
                      return (
                        <div
                          key={(activeCustomId || selectedType) + ':' + f.key}
                          className="param-field"
                          onMouseEnter={() => setHoveredParamKey(f.key)}
                          onMouseLeave={() => setHoveredParamKey((prev) => (prev === f.key ? null : prev))}
                        >
                          <span className="sub-label">{f.label}</span>
                          <div className="plate-quick-seg" role="group" aria-label={f.label}>
                            {f.options.map((opt) => (
                              <button
                                key={opt.value}
                                type="button"
                                className={Math.round(curVal) === opt.value ? 'on' : ''}
                                onClick={() => setParams((prev) => ({ ...prev, [f.key]: opt.value }))}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                          {f.hint && <small className="param-hint">{f.hint}</small>}
                        </div>
                      )
                    }
                    const b = sliderBounds(tab === 'custom' ? 'custom' : selectedType, f, params)
                    return (
                      <ParamField
                        key={(activeCustomId || selectedType) + ':' + f.key}
                        label={f.label}
                        unit={f.unit}
                        hint={f.hint}
                        min={b.min}
                        max={b.max}
                        step={b.step}
                        value={curVal}
                        set={(v) => setParams((prev) => ({ ...prev, [f.key]: f.integer ? Math.round(v) : v }))}
                        onHover={(active) =>
                          setHoveredParamKey((prev) => (active ? f.key : prev === f.key ? null : prev))
                        }
                      />
                    )
                  }}
                </ParameterGroups>

                <div className="flex flex-col gap-[10px] border-t border-[var(--line)] pt-2">
                  <span className="sub-label">Цвет и прозрачность</span>
                  <div className="colors">
                    {palette.map((c) => (
                      <button
                        key={c}
                        type="button"
                        title={c}
                        aria-label={'Цвет элемента ' + c}
                        className={c === color ? 'colored' : ''}
                        style={{ background: c }}
                        onClick={() => setColor(c)}
                      />
                    ))}
                    <label title="Свой цвет">
                      <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
                    </label>
                  </div>
                  <div className="switch opacity-seg">
                    {[
                      [1, '100%'],
                      [0.6, '60%'],
                      [0.3, '30%'],
                    ].map(([val, lbl]) => (
                      <button
                        key={String(val)}
                        type="button"
                        className={Math.abs(opacity - Number(val)) < 0.02 ? 'on' : ''}
                        onClick={() => setOpacity(Number(val))}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                {error && <p className="warning m-0! text-[12px]!">{error}</p>}

                <div className="catalog-actions">
                  {pickerMode ? (
                    <button
                      type="button"
                      className="btn primary"
                      disabled={!!error}
                      onClick={() => onAddNow(makeDraft())}
                    >
                      <Plus />
                      Добавить в объект
                    </button>
                  ) : tab !== 'custom' && selectedType === 'skid_plate' && onStartPickPlateLines ? (
                    <>
                      <button
                        type="button"
                        className="btn"
                        disabled={!!error}
                        onClick={() => onStartPickPlateLines(makeDraft())}
                      >
                        <Crosshair />
                        Указать линии в сцене
                      </button>
                      <button
                        type="button"
                        className="btn primary"
                        disabled={!!error}
                        onClick={() => onAddNow(makeDraft())}
                      >
                        <Plus />
                        {sourcePartIds.length > 0 ? 'Построить по линиям' : 'Добавить в центр'}
                      </button>
                    </>
                  ) : (
                    <>
                      {tab !== 'custom' && (selectedType === 'shock' || selectedType === 'chain') && onStartPlaceTwoPoint && (
                        <button
                          type="button"
                          className="btn primary"
                          disabled={!!error}
                          onClick={() => onStartPlaceTwoPoint(makeDraft())}
                        >
                          <Crosshair />
                          {selectedType === 'chain' ? 'По двум звёздам' : 'Поставить по ушкам'}
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn"
                        disabled={!!error}
                        onClick={() => onStartPlace(makeDraft())}
                      >
                        <Crosshair />
                        Указать в сцене
                      </button>
                      <button
                        type="button"
                        className={tab !== 'custom' && (selectedType === 'shock' || selectedType === 'chain') && onStartPlaceTwoPoint ? 'btn' : 'btn primary'}
                        disabled={!!error}
                        onClick={() => onAddNow(makeDraft())}
                      >
                        <Plus />
                        Добавить в центр
                      </button>
                    </>
                  )}
                </div>
              </div>

              <ObjectPreview3D
                key={activeCustomId ? customObjects.find((def) => def.id === activeCustomId)?.date : undefined}
                type={tab === 'custom' ? 'custom' : selectedType}
                customId={activeCustomId}
                params={params}
                color={color}
                opacity={opacity}
                invalid={!!error}
                sourcePartIds={tab !== 'custom' && selectedType === 'skid_plate' ? sourcePartIds : undefined}
                existingParts={existingParts}
                hoveredParamKey={hoveredParamKey}
              />
            </>
          )}
        </div>
      </div>
    </Modal>
  )
}
