import { useRef, useState } from 'react'
import {
  Anchor,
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
  type ObjectCategory,
  type Part,
  type RouteKind,
  type SceneObject,
  type SceneObjectType,
} from './model'
import {
  OBJECT_CATALOG,
  PRIMITIVE_CATALOG,
  getCatalogEntry,
  sliderBounds,
  validateObjectParams,
} from './sceneObjects'
import { ROUTE_CATALOG, getRoutePreset, routeBendLimit } from './routes'
import { Modal } from './ui'
import { ObjectPreview3D } from './ObjectPreview3D'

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
          value={raw ?? fmt(value, 6)}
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
  selectedPartIds?: string[]
  onTabChange?: (tab: AddModalTab) => void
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
  selectedPartIds,
  onTabChange,
  onAddNow,
  onStartPlace,
  onStartPlaceTwoPoint,
  onStartPickPlateLines,
  onStartRoute,
  onAddRouteNow,
  close,
}: Props) {
  const [tab, setTab] = useState<AddModalTab>(initialTab)
  const initialList = initialTab === 'object' ? OBJECT_CATALOG : PRIMITIVE_CATALOG
  const [selectedType, setSelectedType] = useState<SceneObjectType>(initialList[0].type)
  const entry = getCatalogEntry(selectedType)
  const [params, setParams] = useState<Record<string, number>>(() => ({ ...entry.defaults }))
  const [color, setColor] = useState(entry.defaultColor)
  const [opacity, setOpacity] = useState(1)
  const [name, setName] = useState('')
  const [hoveredParamKey, setHoveredParamKey] = useState<string | null>(null)
  const prelinkedParts = (selectedPartIds ?? []).filter((id) =>
    existingParts.some((pt) => pt.id === id && !pt.route),
  )
  const [sourcePartIds, setSourcePartIds] = useState<string[]>(() =>
    initialList[0].type === 'skid_plate' ? prelinkedParts : [],
  )

  const [selectedRoute, setSelectedRoute] = useState<RouteKind>('brake_hose')
  const routePreset = getRoutePreset(selectedRoute)
  const [routeDiameter, setRouteDiameter] = useState(routePreset.defaultDiameter)
  const [routeColor, setRouteColor] = useState(routePreset.defaultColor)
  const [routeName, setRouteName] = useState('')

  function chooseItem(type: SceneObjectType) {
    const next = getCatalogEntry(type)
    setSelectedType(type)
    setParams({ ...next.defaults })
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

  const error = validateObjectParams(selectedType, params)

  function makeDraft(): Omit<SceneObject, 'id' | 'pos'> {
    return {
      name: name.trim() || defaultName,
      category: entry.category,
      type: selectedType,
      rot: [0, 0, 0],
      params: { ...params },
      color,
      ...(opacity < 0.999 ? { opacity } : {}),
      ...(selectedType === 'skid_plate' && sourcePartIds.length ? { sourcePartIds: [...sourcePartIds] } : {}),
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
    <Modal title="Добавить элемент" wide full close={close}>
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
          <button
            role="tab"
            aria-selected={tab === 'route'}
            className={tab === 'route' ? 'on' : ''}
            onClick={() => switchTab('route')}
          >
            Магистрали <small>{ROUTE_CATALOG.length}</small>
          </button>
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

                <div className="section-fields">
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

                <div className="catalog-appearance">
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
          ) : (
            <>
              <div className="catalog-grid">
                {catalog.map((item) => {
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
                })}
              </div>

              <div className="catalog-config">
                <div className="catalog-config-head">
                  <span className="catalog-icon" style={{ color }}>
                    <PrimitiveIcon type={selectedType} />
                  </span>
                  <div>
                    <h3>{entry.label}</h3>
                    <p>{entry.shortDesc}</p>
                  </div>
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

                {selectedType === 'skid_plate' && (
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

                <div className="section-fields">
                  {entry.fields.map((f) => {
                    if (selectedType === 'skid_plate' && sourcePartIds.length > 0 && (f.key === 'w' || f.key === 'd')) {
                      return null
                    }
                    const b = sliderBounds(selectedType, f, params)
                    return (
                      <ParamField
                        key={selectedType + ':' + f.key}
                        label={f.label}
                        unit={f.unit}
                        hint={f.hint}
                        min={b.min}
                        max={b.max}
                        step={b.step}
                        value={params[f.key] ?? entry.defaults[f.key]}
                        set={(v) => setParams((prev) => ({ ...prev, [f.key]: f.integer ? Math.round(v) : v }))}
                        onHover={(active) =>
                          setHoveredParamKey((prev) => (active ? f.key : prev === f.key ? null : prev))
                        }
                      />
                    )
                  })}
                </div>

                <div className="catalog-appearance">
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

                {error && <p className="warning catalog-error">{error}</p>}

                <div className="catalog-actions">
                  {selectedType === 'skid_plate' && onStartPickPlateLines ? (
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
                      {(selectedType === 'shock' || selectedType === 'chain') && onStartPlaceTwoPoint && (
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
                        className={(selectedType === 'shock' || selectedType === 'chain') && onStartPlaceTwoPoint ? 'btn' : 'btn primary'}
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
                type={selectedType}
                params={params}
                color={color}
                opacity={opacity}
                invalid={!!error}
                sourcePartIds={selectedType === 'skid_plate' ? sourcePartIds : undefined}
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
