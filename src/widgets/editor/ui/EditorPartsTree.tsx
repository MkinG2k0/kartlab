import { useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import {
  Box,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  FlipHorizontal2,
  Folder,
  Group,
  PenTool,
  Plus,
  Search,
  Slash,
  Spline,
  Ungroup,
  X,
} from 'lucide-react'
import { fmt, partLength, spec, type Part, type SceneObject } from '@/entities/project'
import { getCatalogEntry, getRoutePreset, objectSize } from '@/entities/project/catalog'
import { findTreeMatches, objectSections, partTreeSearchWords } from '../model/partTreeSearch'
import { PrimitiveIcon, RouteIcon, type AddModalTab } from './AddObjectModal'

type Props = {
  parts: Part[]
  groups: Record<string, string>
  objects: SceneObject[]
  selected: ReadonlySet<string>
  wholeGroup?: string
  fold: ReadonlySet<string>
  foldSections: ReadonlySet<string>
  collapse: (next: Set<string>) => void
  setFoldSections: (next: Set<string>) => void
  pick: (event: MouseEvent, parts: Part[], objects?: SceneObject[]) => void
  visibility: (parts: Part[], objects?: SceneObject[]) => void
  group: () => void
  ungroup: () => void
  rename: (id: string, kind: 'part' | 'object') => void
  addLine: () => void
  addObject: (tab: AddModalTab) => void
}

type PartEntryProps = {
  title: string
  name: string
  peerName?: string
  selected: boolean
  hidden: boolean
  icon: ReactNode
  pick: (event: MouseEvent) => void
  rename: () => void
  toggleVisibility: () => void
}

function PartEntry({
  title,
  name,
  peerName,
  selected,
  hidden,
  icon,
  pick,
  rename,
  toggleVisibility,
}: PartEntryProps) {
  return (
    <div className={'tree-row ' + (selected ? 'picked ' : '') + (hidden ? 'invisible-part' : '')}>
      <button className="tree-item" onClick={pick} onDoubleClick={rename} title={title}>
        {icon}
        <span>{name}</span>
      </button>
      {peerName && (
        <span className="sym-badge" title={'Связана симметрией с «' + peerName + '»'}>
          <FlipHorizontal2 />
        </span>
      )}
      <button className="icon" title={hidden ? 'Показать' : 'Скрыть'} onClick={toggleVisibility}>
        {hidden ? <EyeOff /> : <Eye />}
      </button>
    </div>
  )
}

type SectionProps = {
  title: string
  count: number
  folded: boolean
  searching: boolean
  hidden: boolean
  toggleFold: () => void
  pick: (event: MouseEvent) => void
  add: () => void
  toggleVisibility: () => void
  children: ReactNode
}

function PartsTreeSection({
  title,
  count,
  folded,
  searching,
  hidden,
  toggleFold,
  pick,
  add,
  toggleVisibility,
  children,
}: SectionProps) {
  return (
    <div className="tree-section">
      <div className="tree-section-head">
        <button
          className="icon"
          title="Свернуть или раскрыть"
          aria-expanded={!folded}
          disabled={searching}
          onClick={toggleFold}
        >
          {folded ? <ChevronRight /> : <ChevronDown />}
        </button>
        <button className="tree-section-title disabled:opacity-100!" disabled={searching} onClick={pick}>
          <span>{title}</span>
          <small>{count}</small>
        </button>
        <button className="icon" title={'Добавить в раздел «' + title + '»'} disabled={searching} onClick={add}>
          <Plus />
        </button>
        <button className="icon" title="Видимость раздела" disabled={searching} onClick={toggleVisibility}>
          {hidden ? <EyeOff /> : <Eye />}
        </button>
      </div>
      {!folded && <div className="tree-section-items">{children}</div>}
    </div>
  )
}

function toggled(values: ReadonlySet<string>, key: string) {
  const next = new Set(values)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  return next
}

export function EditorPartsTree({
  parts,
  groups,
  objects,
  selected,
  wholeGroup,
  fold,
  foldSections,
  collapse,
  setFoldSections,
  pick,
  visibility,
  group,
  ungroup,
  rename,
  addLine,
  addObject,
}: Props) {
  const selectedParts = parts.filter((part) => selected.has(part.id))
  const selectedObjects = objects.filter((object) => selected.has(object.id))
  const canUngroup = selectedParts.some((part) => part.group) || selectedObjects.some((object) => object.group)
  const [query, setQuery] = useState('')
  const searchInput = useRef<HTMLInputElement>(null)
  const matches = useMemo(() => {
    const words = partTreeSearchWords(query)
    return words.length ? findTreeMatches(parts, objects, groups, words) : null
  }, [parts, objects, groups, query])
  const searching = matches !== null
  const matchCount = matches ? matches.partIds.size + matches.objectIds.size : 0
  const routes = parts.filter((part) => !part.group && Boolean(part.route))
  const ungrouped = parts.filter((part) => !part.group && !part.route)
  const visibleParts = (list: Part[]) => (matches ? list.filter((part) => matches.partIds.has(part.id)) : list)
  const visibleObjects = (list: SceneObject[]) =>
    matches ? list.filter((object) => matches.objectIds.has(object.id)) : list
  const visibleRoutes = visibleParts(routes)

  function clearSearch() {
    setQuery('')
    searchInput.current?.focus()
  }

  function partEntry(part: Part) {
    const Icon = part.knots ? PenTool : part.pts.length === 4 ? Spline : Slash
    const peerName = part.mirror ? parts.find((peer) => peer.id === part.mirror!.peer)?.name : undefined
    const routePreset = part.route ? getRoutePreset(part.route) : null
    const infoLabel = routePreset ? `${routePreset.label} Ø${fmt(part.w, 1)}` : spec(part)
    return (
      <PartEntry
        key={part.id}
        title={part.name + ' · ' + infoLabel + ' мм (двойной клик — переименовать)'}
        name={part.name}
        peerName={peerName}
        selected={selected.has(part.id)}
        hidden={Boolean(part.hidden)}
        icon={
          part.route ? (
            <RouteIcon kind={part.route} style={{ color: part.color }} />
          ) : (
            <Icon style={{ color: part.color }} />
          )
        }
        pick={(event) => pick(event, [part])}
        rename={() => rename(part.id, 'part')}
        toggleVisibility={() => visibility([part])}
      />
    )
  }

  function objectEntry(object: SceneObject) {
    const peerName = object.mirror ? objects.find((peer) => peer.id === object.mirror!.peer)?.name : undefined
    const entry = getCatalogEntry(object.type, object.customId)
    const [sx, sy, sz] = objectSize(object)
    return (
      <PartEntry
        key={object.id}
        title={`${object.name} · ${entry.label} (${fmt(sx, 1)}×${fmt(sy, 1)}×${fmt(sz, 1)} мм)`}
        name={object.name}
        peerName={peerName}
        selected={selected.has(object.id)}
        hidden={Boolean(object.hidden)}
        icon={<PrimitiveIcon type={object.type} style={{ color: object.color }} />}
        pick={(event) => pick(event, [], [object])}
        rename={() => rename(object.id, 'object')}
        toggleVisibility={() => visibility([], [object])}
      />
    )
  }

  let selectionSummary: string | null = null
  if (selectedParts.length) {
    selectionSummary = fmt(selectedParts.reduce((sum, part) => sum + partLength(part), 0)) + ' мм'
  } else if (selectedObjects.length === 1) {
    const [x, y, z] = objectSize(selectedObjects[0], parts)
    selectionSummary = `${fmt(x, 1)} × ${fmt(y, 1)} × ${fmt(z, 1)} мм`
  } else if (selectedObjects.length > 1) {
    selectionSummary = selectedObjects.length + ' элем.'
  }

  return (
    <div className="tree-tabpanel" role="tabpanel" aria-labelledby="left-tab-parts">
      <header>
        <h2>
          Детали <small>{parts.length + objects.length}</small>
        </h2>
        <button
          className="icon"
          title="Группировать · Ctrl G"
          disabled={searching || !selected.size}
          onClick={group}
        >
          <Group />
        </button>
        <button
          className="icon"
          title="Разгруппировать · Ctrl Shift G"
          disabled={searching || !canUngroup}
          onClick={ungroup}
        >
          <Ungroup />
        </button>
      </header>
      <div
        className="shrink-0 border-b border-[var(--line)] px-2.5 py-2"
        role="search"
        aria-label="Дерево деталей"
      >
        <div className="flex h-8 items-center gap-2 rounded-md border border-[var(--line)] bg-[#131519] px-2 focus-within:border-[var(--yellow)]">
          <Search className="size-3.5 shrink-0 text-[var(--muted)]" aria-hidden="true" />
          <input
            ref={searchInput}
            type="text"
            role="searchbox"
            aria-label="Поиск деталей"
            placeholder="Поиск деталей"
            className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-[var(--muted)]"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Escape' || !query) return
              event.preventDefault()
              event.stopPropagation()
              clearSearch()
            }}
          />
          {query && (
            <button
              type="button"
              title="Очистить поиск"
              aria-label="Очистить поиск"
              className="grid size-6 shrink-0 place-items-center rounded text-[var(--muted)] hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-[var(--yellow)]"
              onClick={clearSearch}
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
        <span className="sr-only" role="status">
          {searching ? 'Найдено: ' + matchCount : ''}
        </span>
      </div>
      <div className="tree-list">
        {searching && !matchCount && (
          <p className="px-2 py-4 text-center text-[var(--muted)]">Ничего не найдено</p>
        )}
        {Object.entries(groups).map(([id, name]) => {
          const list = parts.filter((part) => part.group === id)
          const objectList = objects.filter((object) => object.group === id)
          const partResults = visibleParts(list)
          const objectResults = visibleObjects(objectList)
          const count = partResults.length + objectResults.length
          if (searching && !count) return null
          const folded = !searching && fold.has(id)
          return (
            <div className="branch" key={id}>
              <div className={'tree-row ' + (id === wholeGroup ? 'picked' : '')}>
                <button
                  className="icon"
                  title="Свернуть или раскрыть"
                  aria-expanded={!folded}
                  disabled={searching}
                  onClick={() => collapse(toggled(fold, id))}
                >
                  {folded ? <ChevronRight /> : <ChevronDown />}
                </button>
                <button
                  className="tree-item disabled:opacity-100!"
                  disabled={searching}
                  onClick={(event) => pick(event, list, objectList)}
                >
                  <Folder />
                  <span>{name}</span>
                  <small>{count}</small>
                </button>
                <button
                  className="icon"
                  title="Видимость группы"
                  disabled={searching}
                  onClick={() => visibility(list, objectList)}
                >
                  {list.every((part) => part.hidden) && objectList.every((object) => object.hidden) ? (
                    <EyeOff />
                  ) : (
                    <Eye />
                  )}
                </button>
              </div>
              {!folded && (
                <div className="leaves">
                  {partResults.map(partEntry)}
                  {objectResults.map(objectEntry)}
                </div>
              )}
            </div>
          )
        })}
        {visibleParts(ungrouped).map(partEntry)}
        {visibleRoutes.length > 0 && (
          <PartsTreeSection
            key="route"
            title="Магистрали"
            count={visibleRoutes.length}
            folded={!searching && foldSections.has('route')}
            searching={searching}
            hidden={routes.every((part) => part.hidden)}
            toggleFold={() => setFoldSections(toggled(foldSections, 'route'))}
            pick={(event) => pick(event, routes)}
            add={() => addObject('route')}
            toggleVisibility={() => visibility(routes)}
          >
            {(searching || !foldSections.has('route')) && visibleRoutes.map(partEntry)}
          </PartsTreeSection>
        )}
        {objectSections.map(([category, title]) => {
          const list = objects.filter((object) => !object.group && object.category === category)
          const results = visibleObjects(list)
          if (!results.length) return null
          return (
            <PartsTreeSection
              key={category}
              title={title}
              count={results.length}
              folded={!searching && foldSections.has(category)}
              searching={searching}
              hidden={list.every((object) => object.hidden)}
              toggleFold={() => setFoldSections(toggled(foldSections, category))}
              pick={(event) => pick(event, [], list)}
              add={() => addObject(category)}
              toggleVisibility={() => visibility([], list)}
            >
              {(searching || !foldSections.has(category)) && results.map(objectEntry)}
            </PartsTreeSection>
          )
        })}
        {!searching && !parts.length && !objects.length && (
          <div className="empty-tree">
            <Box />
            <p>Пока нет деталей</p>
            <button className="btn" onClick={addLine}>
              Добавить линию
            </button>
            <button className="btn" onClick={() => addObject('primitive')}>
              Добавить примитив
            </button>
            <button className="btn" onClick={() => addObject('object')}>
              Добавить объект
            </button>
          </div>
        )}
      </div>
      {selected.size > 0 && (
        <div className="tree-total">
          <span>Выбрано · {selected.size}</span>
          {selectionSummary !== null && <b>{selectionSummary}</b>}
        </div>
      )}
    </div>
  )
}
