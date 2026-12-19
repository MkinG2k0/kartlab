import type { MouseEvent, ReactNode } from 'react'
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
  Slash,
  Spline,
  Ungroup,
} from 'lucide-react'
import { fmt, partLength, spec, type Part, type SceneObject } from '@/entities/project'
import { getCatalogEntry, getRoutePreset, objectSize } from '@/entities/project/catalog'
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
        <button className="icon" title="Свернуть или раскрыть" onClick={toggleFold}>
          {folded ? <ChevronRight /> : <ChevronDown />}
        </button>
        <button className="tree-section-title" onClick={pick}>
          <span>{title}</span>
          <small>{count}</small>
        </button>
        <button className="icon" title={'Добавить в раздел «' + title + '»'} onClick={add}>
          <Plus />
        </button>
        <button className="icon" title="Видимость раздела" onClick={toggleVisibility}>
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
  const canUngroup =
    selectedParts.some((part) => part.group) || selectedObjects.some((object) => object.group)
  const routes = parts.filter((part) => !part.group && Boolean(part.route))
  const ungrouped = parts.filter((part) => !part.group && !part.route)
  const sections = [
    ['primitive', 'Примитивы'],
    ['object', 'Объекты'],
    ['custom', 'Свои объекты'],
  ] as const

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
        <button className="icon" title="Группировать · Ctrl G" disabled={!selected.size} onClick={group}>
          <Group />
        </button>
        <button
          className="icon"
          title="Разгруппировать · Ctrl Shift G"
          disabled={!canUngroup}
          onClick={ungroup}
        >
          <Ungroup />
        </button>
      </header>
      <div className="tree-list">
        {Object.entries(groups).map(([id, name]) => {
          const list = parts.filter((part) => part.group === id)
          const objectList = objects.filter((object) => object.group === id)
          return (
            <div className="branch" key={id}>
              <div className={'tree-row ' + (id === wholeGroup ? 'picked' : '')}>
                <button
                  className="icon"
                  title="Свернуть или раскрыть"
                  onClick={() => collapse(toggled(fold, id))}
                >
                  {fold.has(id) ? <ChevronRight /> : <ChevronDown />}
                </button>
                <button className="tree-item" onClick={(event) => pick(event, list, objectList)}>
                  <Folder />
                  <span>{name}</span>
                  <small>{list.length + objectList.length}</small>
                </button>
                <button
                  className="icon"
                  title="Видимость группы"
                  onClick={() => visibility(list, objectList)}
                >
                  {list.every((part) => part.hidden) && objectList.every((object) => object.hidden) ? (
                    <EyeOff />
                  ) : (
                    <Eye />
                  )}
                </button>
              </div>
              {!fold.has(id) && (
                <div className="leaves">
                  {list.map(partEntry)}
                  {objectList.map(objectEntry)}
                </div>
              )}
            </div>
          )
        })}
        {ungrouped.map(partEntry)}
        {routes.length > 0 && (
          <PartsTreeSection
            key="route"
            title="Магистрали"
            count={routes.length}
            folded={foldSections.has('route')}
            hidden={routes.every((part) => part.hidden)}
            toggleFold={() => setFoldSections(toggled(foldSections, 'route'))}
            pick={(event) => pick(event, routes)}
            add={() => addObject('route')}
            toggleVisibility={() => visibility(routes)}
          >
            {!foldSections.has('route') && routes.map(partEntry)}
          </PartsTreeSection>
        )}
        {sections.map(([category, title]) => {
          const list = objects.filter((object) => !object.group && object.category === category)
          if (!list.length) return null
          return (
            <PartsTreeSection
              key={category}
              title={title}
              count={list.length}
              folded={foldSections.has(category)}
              hidden={list.every((object) => object.hidden)}
              toggleFold={() => setFoldSections(toggled(foldSections, category))}
              pick={(event) => pick(event, [], list)}
              add={() => addObject(category)}
              toggleVisibility={() => visibility([], list)}
            >
              {!foldSections.has(category) && list.map(objectEntry)}
            </PartsTreeSection>
          )
        })}
        {!parts.length && !objects.length && (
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
