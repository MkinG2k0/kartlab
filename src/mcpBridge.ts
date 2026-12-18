import { useCallback, useEffect, useRef, useState } from 'react'
import { Vector3 } from 'three'
import { fitEnds, twoPoint } from './driveLinks'
import {
  anchorIndices,
  backup,
  base,
  bindNodesAt,
  coincidentNodes,
  download,
  empty,
  mirrorPart,
  pinAt,
  rolledUp,
  sanitizePins,
  syncAll,
  transform,
  uid,
  unbindPins,
  validPart,
  validSceneObject,
  ALL_OBJECT_TYPES,
  ROUTE_KINDS,
  type Coord,
  type CustomObjectDef,
  type JointRule,
  type Knot,
  type ObjectLinkNode,
  type Part,
  type PinGroup,
  type PinRef,
  type Project,
  type RouteKind,
  type SceneObject,
  type SceneObjectType,
  type Symmetry,
} from './model'
import {
  ROUTE_CATALOG,
  getRoutePreset,
  routeBendLimit,
  routeMinBendRadius,
  routeProfile,
} from './routes'
import {
  OBJECT_CATALOG,
  PRIMITIVE_CATALOG,
  createSceneObject,
  getCatalogEntry,
  mirrorSceneObject,
  normalizeObjectParams,
  objectQuaternion,
  objectSize,
  objectSnapPoints,
  objectWorldOrientation,
  syncObjectMirrors,
  transformSceneObjects,
  validateObjectParams,
} from './sceneObjects'
import { resolveSkidPlateFrame, sanitizeObjectSourceParts } from './skidPlate'
import {
  addObjectLink,
  autoBindObjectLinks,
  removeObjectLink,
  resolveLinkNodePos,
  sanitizeObjectLinks,
  snapAndLinkObjects,
  syncObjectLinks,
  unbindObjectLinks,
} from './objectLinks'
import {
  joinParts,
  mirrorOrSplitParts,
  openPathAt,
  simplifyCollinearPath,
  smoothKnot,
  splitPathAt,
  type CornerChamferInfo,
  type CornerFilletInfo,
  type CornerMode,
  type CornerTipCutInfo,
} from './pen'
import type { Plane } from './view'
import { crossings } from './joints'
import { buildProjectReport, cutEdgeSizes, formatCutAngle, reportJointProject, reportToCsv, reportToText } from './report'
import { planJoints } from './joints'
import { computeCad } from './cadClient'
import {
  solveSuspensionKinematics,
  type CornerKey,
  type KinematicsConfig,
  type KinematicsMarker,
  type KinematicsTelemetry,
  type KinematicsTrack,
  type SectionConfig,
  type SuspensionSummary,
} from './inspection'
import type { TimelineSpeed } from './InspectTimeline'
import { templates } from './templates'
import { bindDrive, bindEndpoint, driveInfo, editPath } from './mcpFeatures'
import {
  createCustomObjectFromSelection,
  createEmptyCustomObjectDef,
  getCustomObjectDef,
  getCustomObjectRegistry,
  validCustomObjectDef,
  validateCustomObjectDefDetailed,
} from './customObjects'

export type McpLogEntry = {
  id: string
  time: number
  method: string
  params: Record<string, unknown>
  status: 'pending' | 'ok' | 'error'
  durationMs?: number
  result?: unknown
  error?: string
  imagePreview?: string
}

export type McpStatusInfo = {
  connected: boolean
  port: number | null
  url: string | null
  connectedAt: number | null
  lastActivityAt: number | null
  busy: boolean
  reconnect: () => void
}

export type McpCadState = {
  warnings: string[]
  pending: boolean
  progress: number
  planCount: number
  mitres: number
  notches: number
  caps: number
}

export type McpWorkspaceParams = {
  plane?: Plane
  height?: number
  step?: number
  grid?: boolean
  snap?: boolean
  lines?: boolean
  symmetry?: boolean
  mirrorAxis?: 0 | 1 | 2
  mirrorOrigin?: Coord
  selection?: string[]
}

export type McpWorkspaceState = {
  plane: Plane
  height: number
  step: number
  grid: boolean
  snap: boolean
  lines: boolean
  symmetry: Symmetry
  selection: string[]
}

export type McpFilletOptions = {
  mode?: CornerMode
  distance?: number
  depth?: number
  cap?: boolean
  clear?: boolean
}

export type McpFilletResult =
  | (CornerFilletInfo & ({ applied: false } | { applied: true; id: string; radius: number }))
  | (CornerChamferInfo & { mode: 'chamfer' } & ({ applied: false } | { applied: true; id: string; distance: number }))
  | (CornerTipCutInfo & { mode: 'cut' } & ({ applied: false } | { applied: true; id: string; depth: number; cap: boolean }))
  | { applied: boolean; mode: 'cut'; id: string; cleared: boolean }

export type McpSectionParams = Partial<SectionConfig> & { reset?: boolean }

export type McpTimelineParams = {
  mode?: 'section' | 'kinematics'
  track?: KinematicsTrack
  playing?: boolean
  speed?: TimelineSpeed
  position?: number
  bookmark?: 'add' | 'remove'
  close?: boolean
}

export type McpInspectionState = {
  open: boolean
  tab: 'section' | 'kinematics'
  bounds: { min: Coord; max: Coord; center: Coord; size: Coord }
  section: SectionConfig & { normal: number[]; origin: number[] }
  kinematics: KinematicsConfig
  summary: Omit<SuspensionSummary, 'wheelToCorner'> & { wheelToCorner: Record<string, CornerKey> }
  telemetry: KinematicsTelemetry[]
  timeline: {
    playing: boolean
    speed: TimelineSpeed
    track: KinematicsTrack
    kinematicsPosition: number
    sectionPosition: number
    kinematicsDuration: number
    sectionDuration: number
    kinBookmarks: number[]
    secBookmarks: number[]
    markers: KinematicsMarker[]
  }
}

export type McpEditorApi = {
  getProject: () => Project
  getCadState: () => McpCadState
  commit: (change: Partial<Project>) => void
  workspace: (params: McpWorkspaceParams) => McpWorkspaceState
  exportModel: (format: 'step' | 'glb' | 'stl') => Promise<void>
  fillet: (
    part: Part,
    nodeIndex: number,
    peerId?: string,
    radius?: number,
    opts?: McpFilletOptions,
  ) => McpFilletResult
  inspection: () => McpInspectionState
  section: (params: McpSectionParams) => void
  timeline: (params: McpTimelineParams) => void
  select: (ids: Set<string>) => void
  orient: (view: '3D' | Plane) => void
  frame: (focusSelected?: boolean) => void
  screenshot: () => string | null
  notify: (text: string) => void
  undo: () => void
  redo: () => void
  getHistoryState: () => { undoCount: number; redoCount: number }
  getKinematics: () => KinematicsConfig
  setKinematics: (cfg: Partial<KinematicsConfig> & { openPanel?: boolean }) => KinematicsConfig
}

export type McpAppApi = {
  getProjects: () => Project[]
  getActiveId: () => string
  createProject: (p: Project) => Promise<void>
  openProject: (p: Project) => void
  getEditor: () => McpEditorApi | null
  saveCustomObject: (def: CustomObjectDef, expectedDate?: number) => Promise<void>
}

function getMcpPort(): number | null {
  if (typeof window === 'undefined') return null
  const params = new URLSearchParams(window.location.search)
  const explicit = params.get('mcpPort')
  if (explicit) {
    const n = Number(explicit)
    return Number.isFinite(n) && n > 0 ? n : null
  }
  const host = window.location.hostname
  if (host === 'localhost' || host === '127.0.0.1' || host === '') return 4177
  return null
}

function resolveGroupId(
  groupsMap: Record<string, string>,
  group?: string,
): { groupId?: string; groups: Record<string, string> } {
  if (group === undefined) return { groups: groupsMap }
  if (group === '') return { groupId: undefined, groups: groupsMap }
  if (groupsMap[group]) return { groupId: group, groups: groupsMap }
  const found = Object.entries(groupsMap).find(([, name]) => name.toLowerCase() === group.toLowerCase())
  if (found) return { groupId: found[0], groups: groupsMap }
  const id = uid()
  return { groupId: id, groups: { ...groupsMap, [id]: group } }
}

function findPart(project: Project, id?: string, name?: string): Part | undefined {
  if (id) return project.parts.find((p) => p.id === id)
  if (name) return project.parts.find((p) => p.name.toLowerCase() === name.toLowerCase())
  return undefined
}

function findObject(project: Project, id?: string, name?: string): SceneObject | undefined {
  const objs = project.objects ?? []
  if (id) return objs.find((o) => o.id === id)
  if (name) return objs.find((o) => o.name.toLowerCase() === name.toLowerCase())
  return undefined
}

function resolveObjectIds(
  project: Project,
  ids?: unknown,
  names?: unknown,
  group?: unknown,
): Set<string> {
  const objs = project.objects ?? []
  const out = new Set<string>()
  if (Array.isArray(ids)) {
    for (const id of ids) {
      if (typeof id === 'string' && objs.some((o) => o.id === id)) out.add(id)
    }
  }
  if (Array.isArray(names)) {
    for (const n of names) {
      if (typeof n !== 'string') continue
      for (const o of objs) {
        if (o.name.toLowerCase() === n.toLowerCase()) out.add(o.id)
      }
    }
  }
  if (typeof group === 'string' && group.trim()) {
    const gid = resolveGroupLookup(project.groups, group.trim())
    if (gid) {
      for (const o of objs) {
        if (o.group === gid) out.add(o.id)
      }
    }
  }
  return out
}

function resolveGroupLookup(groupsMap: Record<string, string>, group: string): string | undefined {
  if (groupsMap[group]) return group
  const found = Object.entries(groupsMap).find(([, name]) => name.toLowerCase() === group.toLowerCase())
  return found?.[0]
}

function resolvePartIds(
  project: Project,
  ids?: unknown,
  names?: unknown,
  group?: unknown,
): Set<string> {
  const out = new Set<string>()
  if (Array.isArray(ids)) {
    for (const id of ids) {
      if (typeof id === 'string' && project.parts.some((x) => x.id === id)) out.add(id)
    }
  }
  if (Array.isArray(names)) {
    for (const n of names) {
      if (typeof n !== 'string') continue
      for (const x of project.parts) {
        if (x.name.toLowerCase() === n.toLowerCase()) out.add(x.id)
      }
    }
  }
  if (typeof group === 'string' && group.trim()) {
    const gid = resolveGroupLookup(project.groups, group.trim())
    if (gid) {
      for (const x of project.parts) {
        if (x.group === gid) out.add(x.id)
      }
    }
  }
  return out
}

function moveNodeAnchor(part: Part, index: number, target: Coord): Part {
  const old = part.pts[index]
  const pts = part.pts.map((pt, i) => (i === index ? ([...target] as Coord) : pt))
  if (!part.knots && part.pts.length === 4) {
    const dx = target[0] - old[0]
    const dy = target[1] - old[1]
    const dz = target[2] - old[2]
    if (index === 0) pts[1] = [pts[1][0] + dx, pts[1][1] + dy, pts[1][2] + dz]
    else if (index === 3) pts[2] = [pts[2][0] + dx, pts[2][1] + dy, pts[2][2] + dz]
  }
  return { ...part, pts }
}

function autoPinParts(
  parts: Part[],
  existingPins: PinGroup[] | undefined,
  tol = 1.0,
  scopeIds?: Set<string>,
): { parts: Part[]; pins: PinGroup[]; newlyPinnedGroups: number } {
  let curParts = parts
  let curPins = sanitizePins(parts, existingPins)
  let newlyPinnedGroups = 0
  const candidates = curParts.filter((p) => !p.hidden && (!scopeIds || scopeIds.has(p.id)))
  for (const part of candidates) {
    const live = curParts.find((p) => p.id === part.id)
    if (!live || live.hidden) continue
    for (const idx of anchorIndices(live)) {
      const found = coincidentNodes(curParts, live.pts[idx], tol)
      if (found.length < 2) continue
      const existingGroup = pinAt(curPins, live.id, idx)
      if (
        existingGroup &&
        found.every((f) => existingGroup.nodes.some((n) => n.part === f.part && n.index === f.index))
      ) {
        continue
      }
      const res = bindNodesAt(curParts, curPins, live.id, idx, tol)
      if (res.count >= 2) {
        curParts = res.parts
        curPins = res.pins
        newlyPinnedGroups++
      }
    }
  }
  return { parts: curParts, pins: sanitizePins(curParts, curPins), newlyPinnedGroups }
}

function buildPartItem(
  existingParts: Part[],
  groupsMap: Record<string, string>,
  raw: Record<string, unknown>,
  defaultKind: 'line' | 'contour' | 'bezier',
): { added: Part[]; groups: Record<string, string>; id: string; name: string; twinId?: string } {
  const kind =
    raw.kind === 'contour' || raw.kind === 'line' || raw.kind === 'bezier' ? raw.kind : defaultKind
  let pts: Coord[]
  if (kind === 'line') {
    pts = [raw.start, raw.end] as Coord[]
    if (!Array.isArray(pts) || !pts[0] || !pts[1]) throw Error('Укажите start и end')
  } else if (kind === 'bezier') {
    pts = Array.isArray(raw.pts)
      ? (raw.pts as Coord[])
      : ([raw.start, raw.c1, raw.c2, raw.end] as Coord[])
    if (!Array.isArray(pts) || pts.length !== 4 || pts.some((c) => !Array.isArray(c))) {
      throw Error('Для кривой Безье нужны 4 точки (pts или start, c1, c2, end)')
    }
  } else {
    pts = raw.pts as Coord[]
    if (!Array.isArray(pts) || pts.length < 2) throw Error('Нужно минимум две точки')
  }
  const closed = kind === 'contour' ? Boolean(raw.closed) : false
  let knots: Knot[] | undefined =
    kind === 'contour'
      ? Array.isArray(raw.knots) && raw.knots.length === pts.length
        ? (raw.knots as Knot[])
        : pts.map(() => ({}))
      : undefined
  const { groupId, groups } = resolveGroupId(groupsMap, typeof raw.group === 'string' ? raw.group : undefined)
  const routeKind =
    typeof raw.route === 'string' && ROUTE_KINDS.includes(raw.route as RouteKind)
      ? (raw.route as RouteKind)
      : undefined
  const rPreset = routeKind ? getRoutePreset(routeKind) : undefined
  const rProf = routeKind
    ? routeProfile(
        routeKind,
        typeof raw.w === 'number' ? raw.w : rPreset!.defaultDiameter,
        typeof raw.color === 'string' ? raw.color : rPreset!.defaultColor,
      )
    : undefined
  let idx = existingParts.length + 1
  const prefix = rPreset
    ? rPreset.defaultName + ' '
    : kind === 'contour'
      ? 'Контур '
      : kind === 'bezier'
        ? 'Безье '
        : 'Линия '
  while (existingParts.some((x) => x.name === prefix + idx)) idx++
  const part: Part = {
    id: uid(),
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : prefix + idx,
    w: typeof raw.w === 'number' ? raw.w : (rProf?.w ?? base.w),
    h: typeof raw.h === 'number' ? raw.h : (rProf?.h ?? base.h),
    t: typeof raw.t === 'number' ? raw.t : (rProf?.t ?? base.t),
    round: typeof raw.round === 'boolean' ? raw.round : (rProf?.round ?? base.round),
    color: typeof raw.color === 'string' ? raw.color : (rProf?.color ?? base.color),
    group: groupId,
    pts,
    knots,
    closed: closed || undefined,
    ...(routeKind ? { route: routeKind } : {}),
  }
  if (kind === 'contour' && knots && Array.isArray(raw.smoothIndices)) {
    const nextKnots = knots.map((k) => ({ ...k }))
    for (const si of raw.smoothIndices) {
      if (typeof si === 'number' && Number.isInteger(si) && si >= 0 && si < pts.length) {
        nextKnots[si] = smoothKnot(part, si)
      }
    }
    part.knots = nextKnots
  }
  if (typeof raw.rollDeg === 'number' && Number.isFinite(raw.rollDeg) && Math.abs(raw.rollDeg) > 1e-6) {
    part.up = rolledUp({ ...part, up: undefined }, raw.rollDeg)
  }
  if (!validPart(part)) throw Error(`Некорректные параметры детали «${part.name}»`)
  const added: Part[] = [part]
  let twinId: string | undefined
  if (raw.mirrorAxis === 0 || raw.mirrorAxis === 1 || raw.mirrorAxis === 2) {
    const origin: Coord = Array.isArray(raw.mirrorOrigin) ? (raw.mirrorOrigin as Coord) : [0, 0, 0]
    const twin = mirrorPart(part, raw.mirrorAxis, origin)
    if (twin && validPart(twin)) {
      part.mirror = { peer: twin.id, axis: raw.mirrorAxis, origin: [...origin] }
      twin.mirror = { peer: part.id, axis: raw.mirrorAxis, origin: [...origin] }
      added.push(twin)
      twinId = twin.id
    }
  }
  return { added, groups, id: part.id, name: part.name, twinId }
}

async function waitForEditor(app: McpAppApi, expectedId: string, timeoutMs = 4000): Promise<McpEditorApi | null> {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    const ed = app.getEditor()
    if (ed && ed.getProject().id === expectedId) return ed
    await new Promise((r) => setTimeout(r, 80))
  }
  return app.getEditor()
}

async function materialReport(project: Project, wastePct: number) {
  const { parts, joints = [] } = reportJointProject(project)
  const plan = planJoints(parts, joints)
  const notches = new Set([...plan.ends].filter(([, ends]) => ends.some((end) => end.cutters?.length)).map(([id]) => id))
  const cuts = notches.size ? (await computeCad(parts, joints, false, undefined, undefined, notches, [], true)).meshes : undefined
  return buildProjectReport(project, wastePct, cuts)
}

async function executeMcpMethod(
  app: McpAppApi,
  method: string,
  params: Record<string, unknown>,
): Promise<unknown> {
  const projects = app.getProjects()
  const editor = app.getEditor()
  const library = getCustomObjectRegistry()
  const usage = (id: string) => projects.flatMap((p) => {
    const instances = (p.objects ?? []).filter((o) => o.customId === id)
    return instances.length ? [{ projectId: p.id, projectName: p.name, instanceIds: instances.map((o) => o.id) }] : []
  })

  if (method === 'list_custom_objects') {
    return { customObjects: library.filter((d) => d.items.length || d.parts.length).map((d) => ({
      id: d.id, name: d.name, shortDesc: d.shortDesc, date: d.date, usage: usage(d.id),
    })) }
  }
  if (method === 'get_custom_object') {
    const definition = getCustomObjectDef(String(params.id))
    if (!definition) throw Error('Шаблон не найден в библиотеке')
    return { definition, usage: usage(definition.id) }
  }
  if (method === 'create_custom_object' || method === 'update_custom_object') {
    const patch = params.definition as Partial<CustomObjectDef>
    const updating = method === 'update_custom_object'
    let base: CustomObjectDef
    if (updating) {
      const current = getCustomObjectDef(String(params.id))
      if (!current) throw Error('Шаблон не найден в библиотеке')
      if (params.date !== current.date) throw Error('Шаблон изменился. Повторите get_custom_object.')
      base = current
    } else if (params.selection && typeof params.selection === 'object') {
      if (!editor) throw Error('Откройте проект с исходной геометрией')
      const { ids, group } = params.selection as { ids?: string[]; group?: string }
      const p = editor.getProject()
      const groupId = typeof group === 'string' ? resolveGroupLookup(p.groups, group) : undefined
      if (group !== undefined && !groupId) throw Error('Группа не найдена')
      const selected = new Set(ids ?? [])
      const items = [...p.parts, ...(p.objects ?? [])]
      if ([...selected].some((id) => !items.some((item) => item.id === id))) throw Error('Не найдена деталь выделения')
      const contains = (item: { id: string; group?: string }) => selected.has(item.id) || (groupId && item.group === groupId)
      const parts = p.parts.filter(contains)
      const objects = (p.objects ?? []).filter(contains)
      if (!parts.length && !objects.length) throw Error('Укажите ids или group для захвата геометрии')
      if (objects.some((object) => object.type === 'custom' ||
        object.sourcePartIds?.some((id) => !parts.some((part) => part.id === id)))) {
        throw Error('Шаблон собирается из труб и встроенных объектов без внешних зависимостей')
      }
      base = createCustomObjectFromSelection(patch.name ?? 'Новый объект', parts, objects, p)
    } else {
      base = createEmptyCustomObjectDef()
    }
    const { name, shortDesc, defaultColor, items, parts, paramDefs, bindings, snapPoints,
      autoJoints, groups, joints, pins, links } = { ...base, ...patch }
    const definition = {
      ...base, name, shortDesc, defaultColor, items, parts, paramDefs, bindings, snapPoints,
      autoJoints, groups, joints, pins, links,
      date: Math.max(Date.now(), base.date + 1),
    }
    if (!validCustomObjectDef(definition)) throw Error('Некорректный формат шаблона')
    const error = validateCustomObjectDefDetailed(definition)
    if (error) throw Error(error)
    if (params.preview !== true) await app.saveCustomObject(definition, updating ? base.date : undefined)
    return { definition, usage: usage(definition.id), saved: params.preview !== true }
  }

  if (method === 'status') {
    const active = editor?.getProject()
    return {
      screen: active ? 'editor' : 'home',
      projectsCount: projects.length,
      customObjectCount: library.filter((d) => d.items.length || d.parts.length).length,
      ...(active
        ? {
            projectId: active.id,
            projectName: active.name,
            partsCount: active.parts.length,
            objectsCount: (active.objects ?? []).length,
            groupsCount: Object.keys(active.groups).length,
            autoJoints: Boolean(active.joints?.some((r) => !r.ids)),
          }
        : {}),
    }
  }

  if (method === 'get_catalog') {
    const typeFilter = Array.isArray(params.types)
      ? new Set(params.types.filter((t): t is string => typeof t === 'string').map((t) => t.toLowerCase()))
      : null
    const summaryOnly = params.summary === true
    const includeSnapPoints = params.snapPoints === true
    const r2 = (n: number) => Math.round(n * 100) / 100
    const serializeCatalog = (list: { entry: typeof OBJECT_CATALOG[number]; customId?: string }[]) =>
      list
        .filter(({ entry, customId }) => !typeFilter?.size || typeFilter.has(entry.type) || (customId && typeFilter.has(customId.toLowerCase())))
        .map(({ entry: e, customId }) => {
          if (summaryOnly) {
            return {
              type: e.type,
              ...(customId ? { customId } : {}),
              category: e.category,
              label: e.label,
              shortDesc: e.shortDesc,
            }
          }
          const snapPoints = includeSnapPoints
            ? objectSnapPoints(createSceneObject(e.type, [], { customId, pos: [0, 0, 0], rot: [0, 0, 0] }), []).map((sp) => ({
                label: sp.label,
                offset: sp.point.toArray().map(r2),
              }))
            : undefined
          return {
            type: e.type,
            ...(customId ? { customId } : {}),
            category: e.category,
            label: e.label,
            shortDesc: e.shortDesc,
            defaultColor: e.defaultColor,
            orientation: e.orientation,
            defaults: e.defaults,
            fields: e.fields.map((f) => ({
              key: f.key,
              label: f.label,
              ...(f.unit ? { unit: f.unit } : {}),
              min: f.min,
              max: f.max,
              ...(f.sliderMin !== undefined ? { sliderMin: f.sliderMin } : {}),
              ...(f.sliderMax !== undefined ? { sliderMax: f.sliderMax } : {}),
              ...(f.step !== undefined ? { step: f.step } : {}),
              ...(f.integer ? { integer: true } : {}),
              ...(f.hint ? { hint: f.hint } : {}),
              ...(f.kind ? { kind: f.kind } : {}),
              ...(f.options?.length ? { options: f.options } : {}),
            })),
            ...(snapPoints ? { snapPoints } : {}),
          }
        })
    const routes = ROUTE_CATALOG.filter((r) => !typeFilter?.size || typeFilter.has(r.kind.toLowerCase())).map((r) =>
      summaryOnly
        ? {
            kind: r.kind,
            label: r.label,
            shortDesc: r.shortDesc,
          }
        : {
            kind: r.kind,
            label: r.label,
            shortDesc: r.shortDesc,
            defaultDiameter: r.defaultDiameter,
            minDiameter: r.min,
            maxDiameter: r.max,
            step: r.step,
            defaultColor: r.defaultColor,
            minBendFactor: r.minBendFactor,
            recommendedMinBendMm: routeBendLimit(r.kind, r.defaultDiameter),
            fittingLabel: r.fittingLabel,
          },
    )
    return {
      primitives: serializeCatalog(PRIMITIVE_CATALOG.map((entry) => ({ entry }))),
      objects: serializeCatalog(OBJECT_CATALOG.map((entry) => ({ entry }))),
      customObjects: serializeCatalog(library.filter((d) => d.items.length || d.parts.length)
        .map(({ id }) => ({ entry: getCatalogEntry('custom', id), customId: id }))),
      routes,
    }
  }

  if (method === 'list_templates') {
    return {
      templates: templates.map((t) => ({
        id: t.id,
        name: t.name,
        partsCount: t.parts.length,
        objectsCount: (t.objects ?? []).length,
        groupsCount: Object.keys(t.groups).length,
        routesCount: t.parts.filter((pt) => Boolean(pt.route)).length,
      })),
    }
  }

  if (method === 'list_projects') {
    const activeId = app.getActiveId()
    return {
      activeProjectId: activeId || null,
      projects: projects.map((p) => ({
        id: p.id,
        name: p.name,
        partsCount: p.parts.length,
        objectsCount: (p.objects ?? []).length,
        groupsCount: Object.keys(p.groups).length,
        date: p.date,
      })),
    }
  }

  if (method === 'create_project') {
    const name = typeof params.name === 'string' && params.name.trim() ? params.name.trim() : 'Новый карт'
    let proj: Project
    let templateId: string | undefined
    if (typeof params.templateId === 'string' && params.templateId.trim()) {
      const q = params.templateId.trim()
      const tpl = templates.find((t) => t.id === q || t.name.toLowerCase() === q.toLowerCase())
      if (!tpl) throw Error('Шаблон не найден')
      templateId = tpl.id
      proj = { ...structuredClone(tpl), id: uid(), name, date: Date.now(), star: false }
    } else {
      proj = empty(name)
    }
    await app.createProject(proj)
    await waitForEditor(app, proj.id)
    return {
      id: proj.id,
      name: proj.name,
      opened: true,
      ...(templateId
        ? {
            templateId,
            partsCount: proj.parts.length,
            objectsCount: (proj.objects ?? []).length,
          }
        : {}),
    }
  }

  if (method === 'open_project') {
    const target =
      (typeof params.id === 'string' && projects.find((p) => p.id === params.id)) ||
      (typeof params.name === 'string' &&
        projects.find((p) => p.name.toLowerCase() === String(params.name).toLowerCase()))
    if (!target) throw Error('Проект не найден')
    app.openProject(target)
    await waitForEditor(app, target.id)
    return { id: target.id, name: target.name, opened: true }
  }

  if (!editor) {
    throw Error(
      'Сейчас открыта главная страница KartLab. Сначала вызовите kartlab_create_project или kartlab_open_project.',
    )
  }

  const p = editor.getProject()

  if (method === 'clear_project') {
    editor.commit({ parts: [], objects: undefined, groups: {}, joints: undefined, pins: undefined, measurements: undefined })
    editor.select(new Set())
    editor.notify('MCP: проект очищен')
    return { ok: true, projectId: p.id, projectName: p.name }
  }

  if (method === 'get_project') {
    return {
      id: p.id,
      name: p.name,
      date: p.date,
      groups: p.groups,
      joints: p.joints ?? [],
      pins: p.pins ?? [],
      measurements: p.measurements ?? [],
      links: p.links ?? [],
      parts: p.parts,
      objects: p.objects ?? [],
      customDefs: library.filter((definition) => p.objects?.some((o) => o.customId === definition.id)),
    }
  }

  if (method === 'apply_geometry') {
    if (params.projectId !== p.id || params.date !== p.date) throw Error('Проект изменился. Повторите get_project.')
    const updates = params.updates as { id: string; pos?: Coord; rot?: Coord; params?: Record<string, number>; pts?: Coord[] }[]
    if (!Array.isArray(updates)) throw Error('Ожидается список правок')
    const edits = new Map(updates.map((u) => [u.id, u]))
    if (edits.size !== updates.length) throw Error('Повторяющийся id')
    const objects = (p.objects ?? []).map((o) => {
      const u = edits.get(o.id)
      if (!u) return o
      edits.delete(o.id)
      const next = { ...o, pos: u.pos ?? o.pos, rot: u.rot ?? o.rot, params: { ...o.params, ...u.params } }
      const effectiveParams = o.type === 'custom' ? normalizeObjectParams(o.type, next.params, o.customId) : next.params
      if (u.pts || !validSceneObject(next) || validateObjectParams(o.type, effectiveParams, o.customId)) throw Error(o.name)
      return next
    })
    const parts = p.parts.map((pt) => {
      const u = edits.get(pt.id)
      if (!u) return pt
      edits.delete(pt.id)
      if (!Array.isArray(u.pts) || u.pts.length !== pt.pts.length || !validPart({ ...pt, pts: u.pts })) throw Error(pt.name)
      return { ...pt, pts: u.pts }
    })
    if (edits.size) throw Error('Не найдена деталь')
    let links = p.links ?? []
    if (params.links !== undefined) {
      if (!Array.isArray(params.links)) throw Error('Ожидается список связей')
      links = sanitizeObjectLinks(objects, parts, params.links)
      if (links.length !== params.links.length) throw Error('Недопустимые связи')
    }
    editor.commit({ objects, parts, links })
    return { updated: updates.length, links: links.length }
  }

  if (method === 'get_report') {
    const wastePct = typeof params.wastePct === 'number' ? params.wastePct : 10
    const r = await materialReport(p, wastePct)
    return {
      totalNetMeters: Math.round((r.totalNetMm / 1000) * 100) / 100,
      totalWithWasteMeters: Math.round((r.totalWithWasteMm / 1000) * 100) / 100,
      totalBars6m: r.totalBars6m,
      totalParts: r.totalParts,
      totalPieces: r.totalPieces,
      totalAngledCuts: r.totalAngledCuts,
      profiles: r.profiles,
      parts: r.parts.map((pr) => ({
        id: pr.id,
        name: pr.name,
        group: pr.group,
        profile: pr.profile,
        piecesCount: pr.totalPieces,
        totalLengthMm: Math.round(pr.totalLength * 10) / 10,
        pieces: pr.pieces.map((pc) => ({
          index: pc.index,
          qty: pc.qty,
          cutLengthMm: Math.round(pc.cutLength * 10) / 10,
          trimmedMm: Math.round(pc.trimmedMm * 10) / 10,
          startCutDeg: pc.start.kind === 'notch' ? null : Math.round(pc.start.cutDeg * 10) / 10,
          endCutDeg: pc.end.kind === 'notch' ? null : Math.round(pc.end.cutDeg * 10) / 10,
          startCut: formatCutAngle(pc.start),
          endCut: formatCutAngle(pc.end),
          startEdgeSizesMm: cutEdgeSizes(pc, 'start')?.map((size) => Math.round(size * 10) / 10),
          endEdgeSizesMm: cutEdgeSizes(pc, 'end')?.map((size) => Math.round(size * 10) / 10),
        })),
      })),
      ...(r.routes.length
        ? {
            totalRoutes: r.totalRoutes,
            totalRoutesMeters: Math.round((r.totalRoutesMm / 1000) * 100) / 100,
            totalFittings: r.totalFittings,
            routeSummary: r.routeSummary,
            routes: r.routes.map((rt) => ({
              id: rt.id,
              name: rt.name,
              kind: rt.kind,
              kindLabel: rt.kindLabel,
              diameterMm: rt.diameter,
              lengthMm: Math.round(rt.lengthMm * 10) / 10,
              minBendRadiusMm: rt.minBendRadiusMm !== null ? Math.round(rt.minBendRadiusMm * 10) / 10 : null,
              limitBendRadiusMm: rt.limitBendRadiusMm,
              tightBend: rt.tightBend,
              fittingsCount: rt.fittingsCount,
            })),
          }
        : {}),
    }
  }

  if (method === 'batch_add') {
    const items = Array.isArray(params.items) ? (params.items as Record<string, unknown>[]) : []
    if (!items.length) throw Error('Передайте непустой массив items')
    let parts = [...p.parts]
    let groups = { ...p.groups }
    const created: { id: string; name: string; twinId?: string }[] = []
    for (const item of items) {
      const kind =
        item.kind === 'bezier' || item.kind === 'contour' || item.kind === 'line'
          ? item.kind
          : item.c1 && item.c2
            ? 'bezier'
            : Array.isArray(item.pts)
              ? 'contour'
              : 'line'
      const res = buildPartItem(parts, groups, item, kind)
      parts = [...parts, ...res.added]
      groups = res.groups
      created.push({ id: res.id, name: res.name, twinId: res.twinId })
    }
    const change: Partial<Project> = { parts, groups }
    if (typeof params.autoJoints === 'boolean') {
      const rest = (p.joints ?? []).filter((r) => r.ids)
      change.joints = params.autoJoints ? [{ mode: 'auto', gap: 0, caps: false }, ...rest] : rest
    }
    let pinInfo: { pinGroupsCount: number; newlyPinnedGroups: number } | undefined
    if (params.autoPin === true) {
      const tol = typeof params.pinTolerance === 'number' ? params.pinTolerance : 1.0
      const pinRes = autoPinParts(parts, p.pins, tol)
      change.parts = pinRes.parts
      change.pins = pinRes.pins.length ? pinRes.pins : undefined
      pinInfo = { pinGroupsCount: pinRes.pins.length, newlyPinnedGroups: pinRes.newlyPinnedGroups }
    }
    editor.commit(change)
    editor.frame(false)
    editor.notify(`MCP: добавлено элементов — ${created.length}`)
    return { addedCount: parts.length - p.parts.length, created, ...(pinInfo ?? {}) }
  }

  if (method === 'add_line' || method === 'add_contour' || method === 'add_bezier') {
    const defaultKind =
      method === 'add_line' ? 'line' : method === 'add_bezier' ? 'bezier' : 'contour'
    const res = buildPartItem(p.parts, { ...p.groups }, params, defaultKind)
    editor.commit({ parts: [...p.parts, ...res.added], groups: res.groups })
    editor.select(new Set([res.id]))
    editor.notify('MCP: добавлена деталь «' + res.name + '»')
    return { id: res.id, name: res.name, twinId: res.twinId }
  }

  if (method === 'update_part') {
    const target = findPart(
      p,
      typeof params.id === 'string' ? params.id : undefined,
      typeof params.targetName === 'string' ? params.targetName : undefined,
    )
    if (!target) throw Error('Деталь не найдена')
    const { groupId, groups } =
      typeof params.group === 'string'
        ? resolveGroupId({ ...p.groups }, params.group)
        : { groupId: target.group, groups: p.groups }
    const nextPts = Array.isArray(params.pts) ? (params.pts as Coord[]) : target.pts
    let nextKnots = Array.isArray(params.knots)
      ? (params.knots as Knot[])
      : Array.isArray(params.pts) && target.knots
        ? nextPts.map((_, i) => target.knots![i] ?? {})
        : target.knots
    const updated: Part = {
      ...target,
      name: typeof params.name === 'string' && params.name.trim() ? params.name.trim() : target.name,
      pts: nextPts,
      knots: nextKnots,
      closed: typeof params.closed === 'boolean' ? params.closed : target.closed,
      w: typeof params.w === 'number' ? params.w : target.w,
      h: typeof params.h === 'number' ? params.h : target.h,
      t: typeof params.t === 'number' ? params.t : target.t,
      round: typeof params.round === 'boolean' ? params.round : target.round,
      route:
        params.route === null
          ? undefined
          : typeof params.route === 'string' && ROUTE_KINDS.includes(params.route as RouteKind)
            ? (params.route as RouteKind)
            : target.route,
      color: typeof params.color === 'string' ? params.color : target.color,
      group: groupId,
      hidden: typeof params.hidden === 'boolean' ? params.hidden : target.hidden,
    }
    if (updated.knots && Array.isArray(params.smoothIndices)) {
      const sk = updated.knots.map((k) => ({ ...k }))
      for (const si of params.smoothIndices) {
        if (typeof si === 'number' && Number.isInteger(si) && si >= 0 && si < updated.pts.length) {
          sk[si] = smoothKnot(updated, si)
        }
      }
      updated.knots = sk
    }
    if (typeof params.rollDeg === 'number' && Number.isFinite(params.rollDeg)) {
      updated.up = rolledUp({ ...updated, up: undefined }, params.rollDeg)
    }
    if (!validPart(updated)) throw Error('Некорректные параметры после обновления')
    const mapped = p.parts.map((x) => (x.id === target.id ? updated : x))
    const synced = syncAll(mapped, p.parts, p.pins, new Set([target.id]))
    const objs = p.objects ?? []
    const nextObjs = p.links?.length
      ? syncObjectLinks(objs, objs, synced, p.parts, p.links, new Set(), new Set([target.id]))
      : objs
    editor.commit({ parts: synced, ...(nextObjs !== objs ? { objects: nextObjs } : {}), groups })
    editor.notify('MCP: обновлена деталь «' + updated.name + '»')
    return { id: updated.id, name: updated.name }
  }

  if (method === 'add_object') {
    const type = params.type as SceneObjectType
    if (!ALL_OBJECT_TYPES.includes(type)) {
      throw Error('Укажите корректный тип элемента: ' + ALL_OBJECT_TYPES.join(', '))
    }
    const customId = typeof params.customId === 'string' ? params.customId : undefined
    if (type === 'custom') {
      const def = getCustomObjectDef(customId)
      if (!def || (!def.items.length && !def.parts.length)) throw Error('Выберите customId из библиотеки объектов')
    }
    const existing = p.objects ?? []
    const { groupId, groups } = resolveGroupId(
      { ...p.groups },
      typeof params.group === 'string' ? params.group : undefined,
    )
    const rawParams =
      params.params && typeof params.params === 'object' && !Array.isArray(params.params)
        ? (params.params as Record<string, number>)
        : undefined
    const normParams = normalizeObjectParams(type, rawParams, customId)
    if (type === 'custom' && Object.keys(rawParams ?? {}).some((key) => !Object.hasOwn(normParams, key))) {
      throw Error('Неизвестный параметр шаблона. Проверьте get_catalog.')
    }
    const paramErr = validateObjectParams(type, type === 'custom' ? { ...normParams, ...rawParams } : normParams, customId)
    if (paramErr) throw Error(paramErr)
    const resolveSourceIds = (idsArg: unknown, namesArg: unknown): string[] | undefined => {
      const out: string[] = []
      const seen = new Set<string>()
      const addId = (id: string) => {
        if (!seen.has(id) && p.parts.some((pt) => pt.id === id)) {
          seen.add(id)
          out.push(id)
        }
      }
      if (Array.isArray(idsArg)) {
        for (const id of idsArg) if (typeof id === 'string') addId(id)
      }
      if (Array.isArray(namesArg)) {
        for (const name of namesArg) {
          if (typeof name === 'string') {
            const pt = p.parts.find((x) => x.name === name)
            if (pt) addId(pt.id)
          }
        }
      }
      return out.length ? out : undefined
    }
    const sourcePartIds = resolveSourceIds(params.sourcePartIds, params.sourcePartNames)
    let obj = createSceneObject(type, existing, {
      customId,
      name: typeof params.name === 'string' ? params.name : undefined,
      pos: Array.isArray(params.pos) ? (params.pos as Coord) : undefined,
      rot: Array.isArray(params.rot) ? (params.rot as Coord) : undefined,
      params: normParams,
      color: typeof params.color === 'string' ? params.color : undefined,
      opacity: typeof params.opacity === 'number' ? params.opacity : undefined,
      group: groupId,
      sourcePartIds,
    })
    if (type === 'custom') {
      obj.params = Object.fromEntries(Object.keys(rawParams ?? {}).filter((key) => Object.hasOwn(normParams, key))
        .map((key) => [key, normParams[key]]))
    }
    if (twoPoint(obj) && Array.isArray(params.endpoints) && params.endpoints.length === 2) {
      const [e0, e1] = params.endpoints as [Coord, Coord]
      obj = fitEnds(obj, new Vector3(...e0), new Vector3(...e1))
    }
    if (obj.type === 'skid_plate' && obj.sourcePartIds?.length) {
      const fr = resolveSkidPlateFrame(obj, p.parts)
      obj.pos = fr.origin
      obj.rot = fr.rot
    }
    if (!validSceneObject(obj)) throw Error(`Некорректные параметры объекта «${obj.name}»`)
    let allObjs = [...existing, obj]
    let nextLinks = p.links
    const lt =
      params.linkTo && typeof params.linkTo === 'object' && !Array.isArray(params.linkTo)
        ? (params.linkTo as Record<string, unknown>)
        : null
    if (lt && obj.type !== 'skid_plate') {
      const targetKind: 'object' | 'part' = lt.kind === 'part' ? 'part' : 'object'
      const targetObj =
        targetKind === 'object'
          ? existing.find((x) => (typeof lt.id === 'string' && x.id === lt.id) || (typeof lt.name === 'string' && x.name === lt.name))
          : undefined
      const targetPart =
        targetKind === 'part' || (!targetObj && (lt.partId || lt.partName || lt.kind !== 'object'))
          ? p.parts.find(
              (pt) =>
                (typeof (lt.partId ?? lt.id) === 'string' && pt.id === (lt.partId ?? lt.id)) ||
                (typeof (lt.partName ?? lt.name) === 'string' && pt.name === (lt.partName ?? lt.name)),
            )
          : undefined
      const finalKind: 'object' | 'part' | null = targetObj ? 'object' : targetPart ? 'part' : null
      const finalId = targetObj?.id ?? targetPart?.id
      if (!finalKind || !finalId) throw Error('Целевой элемент для linkTo не найден')

      if (typeof lt.fromNode === 'string' && lt.toNode !== undefined) {
        const toNodeVal: string | number =
          finalKind === 'part' && lt.toNode !== 'mid' ? Number(lt.toNode) : (lt.toNode as string | number)
        const toNode: ObjectLinkNode = { kind: finalKind, id: finalId, node: toNodeVal }
        const fromNode: ObjectLinkNode = { kind: 'object', id: obj.id, node: lt.fromNode }
        if (lt.snap !== false) {
          const fromPos = resolveLinkNodePos(fromNode, allObjs, p.parts)
          const toPos = resolveLinkNodePos(toNode, allObjs, p.parts)
          if (fromPos && toPos) {
            obj.pos = [
              obj.pos[0] + (toPos.x - fromPos.x),
              obj.pos[1] + (toPos.y - fromPos.y),
              obj.pos[2] + (toPos.z - fromPos.z),
            ]
          }
        }
        nextLinks = addObjectLink(nextLinks, fromNode, toNode)
      } else {
        const snapped = snapAndLinkObjects(obj, finalKind, finalId, allObjs, p.parts, nextLinks)
        if (snapped) {
          if (lt.snap !== false) {
            obj.pos = [
              obj.pos[0] + snapped.delta.x,
              obj.pos[1] + snapped.delta.y,
              obj.pos[2] + snapped.delta.z,
            ]
          }
          nextLinks = snapped.links
        }
      }
    }

    const added: SceneObject[] = [obj]
    let twinId: string | undefined
    if (!obj.sourcePartIds?.length && (params.mirrorAxis === 0 || params.mirrorAxis === 1 || params.mirrorAxis === 2)) {
      const origin: Coord = Array.isArray(params.mirrorOrigin) ? (params.mirrorOrigin as Coord) : [0, 0, 0]
      const twin = mirrorSceneObject(obj, params.mirrorAxis, origin)
      if (twin && validSceneObject(twin)) {
        obj.mirror = { peer: twin.id, axis: params.mirrorAxis, origin: [...origin] }
        twin.mirror = { peer: obj.id, axis: params.mirrorAxis, origin: [...origin] }
        added.push(twin)
        twinId = twin.id
      }
    }
    allObjs = [...existing, ...added]
    const cleanLinks = nextLinks ? sanitizeObjectLinks(allObjs, p.parts, nextLinks) : p.links
    editor.commit({ objects: allObjs, groups, ...(cleanLinks !== p.links ? { links: cleanLinks } : {}) })
    editor.select(new Set([obj.id]))
    editor.notify('MCP: добавлен объект «' + obj.name + '»')
    return {
      id: obj.id,
      name: obj.name,
      category: obj.category,
      type: obj.type,
      ...(obj.customId ? { customId: obj.customId } : {}),
      twinId,
      linksAdded: (cleanLinks?.length ?? 0) - (p.links?.length ?? 0),
    }
  }

  if (method === 'update_object') {
    const existing = p.objects ?? []
    const target = findObject(
      p,
      typeof params.id === 'string' ? params.id : undefined,
      typeof params.targetName === 'string' ? params.targetName : undefined,
    )
    if (!target) throw Error('Объект не найден')
    const { groupId, groups } =
      typeof params.group === 'string'
        ? resolveGroupId({ ...p.groups }, params.group)
        : { groupId: target.group, groups: p.groups }
    const requested =
      params.params && typeof params.params === 'object' && !Array.isArray(params.params)
        ? params.params as Record<string, number>
        : {}
    const rawParams = { ...target.params, ...requested }
    if (params.inheritParams !== undefined) {
      if (target.type !== 'custom' || !Array.isArray(params.inheritParams) ||
        !params.inheritParams.every((key) => typeof key === 'string')) throw Error('inheritParams принимает ключи параметров своего объекта')
      for (const key of params.inheritParams) delete rawParams[key]
    }
    const normParams = normalizeObjectParams(target.type, rawParams, target.customId)
    if (target.type === 'custom' && Object.keys(requested).some((key) => !Object.hasOwn(normParams, key))) {
      throw Error('Неизвестный параметр шаблона. Проверьте get_catalog.')
    }
    const explicitParams = Object.fromEntries(Object.entries(requested).filter(([key]) => Object.hasOwn(rawParams, key)))
    const paramErr = validateObjectParams(target.type, target.type === 'custom' ? { ...normParams, ...explicitParams } : normParams, target.customId)
    if (paramErr) throw Error(paramErr)
    let nextSourceIds = target.sourcePartIds
    if (params.sourcePartIds !== undefined || params.sourcePartNames !== undefined) {
      const out: string[] = []
      const seen = new Set<string>()
      if (Array.isArray(params.sourcePartIds)) {
        for (const id of params.sourcePartIds) {
          if (typeof id === 'string' && !seen.has(id) && p.parts.some((pt) => pt.id === id)) {
            seen.add(id)
            out.push(id)
          }
        }
      }
      if (Array.isArray(params.sourcePartNames)) {
        for (const name of params.sourcePartNames) {
          if (typeof name === 'string') {
            const pt = p.parts.find((x) => x.name === name)
            if (pt && !seen.has(pt.id)) {
              seen.add(pt.id)
              out.push(pt.id)
            }
          }
        }
      }
      nextSourceIds = out.length ? out : undefined
    }
    let updated: SceneObject = {
      ...target,
      name: typeof params.name === 'string' && params.name.trim() ? params.name.trim() : target.name,
      pos: Array.isArray(params.pos) ? (params.pos as Coord) : target.pos,
      rot: Array.isArray(params.rot) ? (params.rot as Coord) : target.rot,
      params: target.type === 'custom'
        ? Object.fromEntries(Object.keys(rawParams).filter((key) => Object.hasOwn(normParams, key)).map((key) => [key, normParams[key]]))
        : normParams,
      color: typeof params.color === 'string' ? params.color : target.color,
      opacity:
        params.opacity === null
          ? undefined
          : typeof params.opacity === 'number'
            ? params.opacity < 0.999
              ? params.opacity
              : undefined
            : target.opacity,
      group: groupId,
      hidden: typeof params.hidden === 'boolean' ? params.hidden : target.hidden,
      sourcePartIds: nextSourceIds,
    }
    if (twoPoint(updated) && Array.isArray(params.endpoints) && params.endpoints.length === 2) {
      const [e0, e1] = params.endpoints as [Coord, Coord]
      updated = fitEnds(updated, new Vector3(...e0), new Vector3(...e1))
    }
    if (updated.type === 'skid_plate' && updated.sourcePartIds?.length) {
      const fr = resolveSkidPlateFrame(updated, p.parts)
      updated.pos = fr.origin
      updated.rot = fr.rot
    }
    if (!validSceneObject(updated)) throw Error('Некорректные параметры объекта после обновления')
    const mapped = existing.map((o) => (o.id === target.id ? updated : o))
    const mirrored = syncObjectMirrors(mapped, new Set([target.id]))
    const synced = syncObjectLinks(
      mirrored,
      existing,
      p.parts,
      p.parts,
      p.links,
      new Set([target.id]),
      new Set(),
    )
    editor.commit({ objects: synced, groups })
    editor.notify('MCP: обновлён объект «' + updated.name + '»')
    return { id: updated.id, name: updated.name }
  }

  if (method === 'delete_parts') {
    const ids = resolvePartIds(p, params.ids, params.names, params.group)
    const objIds = resolveObjectIds(p, params.ids, params.names, params.group)
    const objs = p.objects ?? []
    const includeMirrors = params.includeMirrors !== false
    if (includeMirrors) {
      for (const x of p.parts) {
        if (ids.has(x.id) && x.mirror) ids.add(x.mirror.peer)
      }
      for (const o of objs) {
        if (objIds.has(o.id) && o.mirror) objIds.add(o.mirror.peer)
      }
    }
    if (!ids.size && !objIds.size) throw Error('Не найдено деталей для удаления')
    const remainingParts = p.parts.filter((x) => !ids.has(x.id))
    editor.commit({
      parts: remainingParts,
      objects: sanitizeObjectSourceParts(
        objs.filter((o) => !objIds.has(o.id)),
        remainingParts,
      ),
    })
    editor.select(new Set())
    editor.notify('MCP: удалено элементов: ' + (ids.size + objIds.size))
    return { deletedIds: [...ids, ...objIds] }
  }

  if (method === 'create_group') {
    const name = typeof params.name === 'string' ? params.name.trim() : ''
    if (!name) throw Error('Укажите название группы')
    const id = uid()
    const assign = new Set<string>(Array.isArray(params.partIds) ? (params.partIds as string[]) : [])
    const objs = p.objects ?? []
    editor.commit({
      groups: { ...p.groups, [id]: name },
      ...(assign.size
        ? {
            parts: p.parts.map((x) => (assign.has(x.id) ? { ...x, group: id } : x)),
            objects: objs.map((o) => (assign.has(o.id) ? { ...o, group: id } : o)),
          }
        : {}),
    })
    return { id, name, assigned: assign.size }
  }

  if (method === 'set_auto_joints') {
    const enabled = Boolean(params.enabled)
    const gap = typeof params.gap === 'number' ? params.gap : 0
    const caps = Boolean(params.caps)
    const rest = (p.joints ?? []).filter((r) => r.ids)
    editor.commit({ joints: enabled ? [{ mode: 'auto', gap, caps }, ...rest] : rest })
    editor.notify(enabled ? 'MCP: включён Авто-врез' : 'MCP: выключен Авто-врез')
    return { enabled, gap, caps }
  }

  if (method === 'set_joint_rule') {
    if (params.clearAll === true) {
      editor.commit({ joints: undefined })
      editor.notify('MCP: правила стыков сброшены')
      return { rulesCount: 0 }
    }
    const mode =
      params.mode === 'mitre' || params.mode === 'butt' || params.mode === 'auto' ? params.mode : 'auto'
    const gap = typeof params.gap === 'number' ? params.gap : 0
    const caps = Boolean(params.caps)
    const hasFilter = Array.isArray(params.ids) || Array.isArray(params.names)
    const existing = p.joints ?? []
    if (!hasFilter) {
      const rest = existing.filter((r) => r.ids)
      const next: JointRule[] = [{ mode, gap, caps }, ...rest]
      editor.commit({ joints: next })
      editor.notify('MCP: обновлено общее правило стыков')
      return { rulesCount: next.length }
    }
    const idSet = resolvePartIds(p, params.ids, params.names)
    const ids = [...idSet]
    const minIds = caps ? 1 : 2
    if (ids.length < minIds) throw Error(`Укажите минимум ${minIds} деталей для правила стыка`)
    const sig = [...ids].sort().join(',')
    const rule: JointRule = { ids, mode, gap, caps }
    const filtered = existing.filter((r) => !r.ids || [...r.ids].sort().join(',') !== sig)
    const next = [...filtered, rule]
    editor.commit({ joints: next })
    editor.notify('MCP: задано правило стыка для выбранных деталей')
    return { rulesCount: next.length }
  }

  if (method === 'pin_nodes') {
    const tol = typeof params.tol === 'number' ? params.tol : 1.0
    if (Array.isArray(params.nodes) && params.nodes.length >= 2) {
      const refs: PinRef[] = []
      for (const rawNode of params.nodes as { partId?: string; partName?: string; index: number }[]) {
        const target = findPart(p, rawNode.partId, rawNode.partName)
        if (!target) throw Error(`Деталь узла не найдена: ${rawNode.partName ?? rawNode.partId ?? ''}`)
        if (!anchorIndices(target).includes(rawNode.index)) {
          throw Error(`Недопустимый индекс узла ${rawNode.index} в «${target.name}»`)
        }
        refs.push({ part: target.id, index: rawNode.index })
      }
      const firstPart = p.parts.find((x) => x.id === refs[0].part)!
      const targetCoord: Coord = Array.isArray(params.coord)
        ? (params.coord as Coord)
        : firstPart.pts[refs[0].index]
      const current = p.pins ?? []
      const isRef = (n: PinRef) => refs.some((r) => r.part === n.part && r.index === n.index)
      const touching: PinGroup[] = []
      const untouched: PinGroup[] = []
      for (const g of current) {
        if (g.nodes.some(isRef)) touching.push(g)
        else untouched.push(g)
      }
      const mergedMap = new Map<string, PinRef>()
      for (const g of touching) for (const n of g.nodes) mergedMap.set(n.part + ':' + n.index, n)
      for (const n of refs) mergedMap.set(n.part + ':' + n.index, n)
      const merged = [...mergedMap.values()]
      let nextParts = p.parts
      for (const ref of merged) {
        nextParts = nextParts.map((x) => (x.id === ref.part ? moveNodeAnchor(x, ref.index, targetCoord) : x))
      }
      const nextPins = sanitizePins(nextParts, [...untouched, { id: uid(), nodes: merged }])
      editor.commit({ parts: nextParts, pins: nextPins.length ? nextPins : undefined })
      editor.notify(`MCP: привязано точек в узле: ${merged.length}`)
      return { count: merged.length, pinGroupsCount: nextPins.length }
    }

    let partId: string | undefined
    let nodeIdx: number | undefined
    if (params.partId || params.partName) {
      const target = findPart(
        p,
        typeof params.partId === 'string' ? params.partId : undefined,
        typeof params.partName === 'string' ? params.partName : undefined,
      )
      if (!target) throw Error('Деталь не найдена')
      if (typeof params.nodeIndex !== 'number') throw Error('Укажите nodeIndex для привязки узла')
      partId = target.id
      nodeIdx = params.nodeIndex
    } else if (Array.isArray(params.coord)) {
      const found = coincidentNodes(p.parts, params.coord as Coord, tol)
      if (found.length < 2) throw Error('В указанной точке найдено меньше 2 совпадающих узлов')
      partId = found[0].part
      nodeIdx = found[0].index
    } else {
      throw Error('Укажите nodes (>=2), partId/partName + nodeIndex или coord')
    }

    let res = bindNodesAt(p.parts, p.pins, partId, nodeIdx, tol)
    if (res.count < 2) throw Error('Нет совпадающих точек для привязки')
    const targetPart = p.parts.find((x) => x.id === partId)
    if (params.bindMirrors !== false && targetPart?.mirror) {
      const peerRes = bindNodesAt(res.parts, res.pins, targetPart.mirror.peer, nodeIdx, tol)
      if (peerRes.count >= 2) res = peerRes
    }
    const cleanPins = sanitizePins(res.parts, res.pins)
    editor.commit({ parts: res.parts, pins: cleanPins.length ? cleanPins : undefined })
    editor.notify(`MCP: привязано точек в узле: ${res.count}`)
    return { count: res.count, pinGroupsCount: cleanPins.length }
  }

  if (method === 'auto_pin') {
    const tol = typeof params.tol === 'number' ? params.tol : 1.0
    const hasScope = Boolean(params.ids || params.names || params.group)
    const scope = hasScope ? resolvePartIds(p, params.ids, params.names, params.group) : undefined
    const objScope = hasScope ? resolveObjectIds(p, params.ids, params.names, params.group) : undefined
    const res = autoPinParts(p.parts, p.pins, tol, scope)
    const totalBoundNodes = res.pins.reduce((s, g) => s + g.nodes.length, 0)
    const objTol = typeof params.objectTol === 'number' ? params.objectTol : 60
    const objLinkRes = autoBindObjectLinks(
      p.objects ?? [],
      res.parts,
      p.links,
      objTol,
      hasScope ? objScope : undefined,
    )
    editor.commit({
      parts: res.parts,
      pins: res.pins.length ? res.pins : undefined,
      links: objLinkRes.links.length ? objLinkRes.links : undefined,
    })
    editor.notify(`MCP: авто-привязка (${res.pins.length} групп, ${objLinkRes.links.length} связей объектов)`)
    return {
      pinGroupsCount: res.pins.length,
      totalBoundNodes,
      newlyPinnedGroups: res.newlyPinnedGroups,
      objectLinksCount: objLinkRes.links.length,
      newlyLinkedObjects: objLinkRes.summary,
    }
  }

  if (method === 'unpin_nodes') {
    if (params.all === true) {
      editor.commit({ pins: undefined, links: undefined })
      editor.notify('MCP: все привязки узлов и связей сняты')
      return { pinGroupsCount: 0, objectLinksCount: 0 }
    }
    const ids = resolvePartIds(p, params.ids, params.names, params.group)
    const objIds = resolveObjectIds(p, params.ids, params.names, params.group)
    if (!ids.size && !objIds.size) throw Error('Укажите детали для снятия привязки или all=true')
    const singleNode =
      ids.size === 1 && typeof params.nodeIndex === 'number'
        ? { part: [...ids][0], index: params.nodeIndex }
        : undefined
    const nextPins = ids.size ? unbindPins(p.pins, ids, singleNode) : (p.pins ?? [])
    const combinedUnlink = new Set([...ids, ...objIds])
    const nextLinks = singleNode ? (p.links ?? []) : unbindObjectLinks(p.links, combinedUnlink)
    editor.commit({
      pins: nextPins.length ? nextPins : undefined,
      links: nextLinks.length ? nextLinks : undefined,
    })
    editor.notify('MCP: привязка разделена')
    return { pinGroupsCount: nextPins.length, objectLinksCount: nextLinks.length }
  }

  if (method === 'link_objects') {
    const objs = p.objects ?? []
    const srcObj = findObject(
      p,
      typeof params.sourceId === 'string' ? params.sourceId : undefined,
      typeof params.sourceName === 'string' ? params.sourceName : undefined,
    )
    if (!srcObj) throw Error('Исходный объект не найден')
    if (srcObj.type === 'skid_plate') throw Error('Защитная пластина привязывается через sourcePartIds / sourcePartNames')

    let targetKind: 'object' | 'part' | null =
      params.targetKind === 'part' ? 'part' : params.targetKind === 'object' ? 'object' : null
    const tObj =
      targetKind !== 'part'
        ? findObject(
            p,
            typeof params.targetId === 'string' ? params.targetId : undefined,
            typeof params.targetName === 'string' ? params.targetName : undefined,
          )
        : undefined
    const tPart =
      !tObj
        ? findPart(
            p,
            typeof params.targetId === 'string' ? params.targetId : undefined,
            typeof params.targetName === 'string' ? params.targetName : undefined,
          )
        : undefined
    if (tObj) targetKind = 'object'
    else if (tPart) targetKind = 'part'
    else throw Error('Целевой объект или линия рамы не найдены')
    const targetId = tObj?.id ?? tPart!.id

    let nextObjects = objs
    let nextLinks = p.links ?? []
    let fromLabel = ''
    let toLabel = ''
    const targetName = tObj?.name ?? tPart!.name

    if (typeof params.sourceNode === 'string' && params.targetNode !== undefined) {
      fromLabel = params.sourceNode
      const toNodeVal: string | number =
        targetKind === 'part' && params.targetNode !== 'mid'
          ? Number(params.targetNode)
          : (params.targetNode as string | number)
      toLabel = targetKind === 'part' ? (toNodeVal === 'mid' ? 'Середина' : `Узел ${Number(toNodeVal) + 1}`) : String(toNodeVal)
      const aNode: ObjectLinkNode = { kind: 'object', id: srcObj.id, node: fromLabel }
      const bNode: ObjectLinkNode = { kind: targetKind, id: targetId, node: toNodeVal }
      if (params.snap !== false) {
        const pa = resolveLinkNodePos(aNode, nextObjects, p.parts)
        const pb = resolveLinkNodePos(bNode, nextObjects, p.parts)
        if (!pa || !pb) throw Error('Указанный узел не найден')
        const delta = pb.sub(pa)
        const moved = nextObjects.map((o) =>
          o.id === srcObj.id
            ? { ...o, pos: [o.pos[0] + delta.x, o.pos[1] + delta.y, o.pos[2] + delta.z] as Coord }
            : o,
        )
        const mirrored = syncObjectMirrors(moved, new Set([srcObj.id]))
        nextObjects = syncObjectLinks(
          mirrored,
          nextObjects,
          p.parts,
          p.parts,
          nextLinks,
          new Set([srcObj.id]),
          new Set(),
        )
      }
      nextLinks = addObjectLink(nextLinks, aNode, bNode)
    } else {
      const res = snapAndLinkObjects(srcObj, targetKind, targetId, objs, p.parts, nextLinks)
      if (!res) throw Error('Не удалось подобрать совместимые узлы для привязки')
      fromLabel = res.fromLabel
      toLabel = res.toLabel
      if (params.snap !== false) {
        const moved = objs.map((o) =>
          o.id === srcObj.id
            ? {
                ...o,
                pos: [o.pos[0] + res.delta.x, o.pos[1] + res.delta.y, o.pos[2] + res.delta.z] as Coord,
              }
            : o,
        )
        const mirrored = syncObjectMirrors(moved, new Set([srcObj.id]))
        nextObjects = syncObjectLinks(
          mirrored,
          objs,
          p.parts,
          p.parts,
          res.links,
          new Set([srcObj.id]),
          new Set(),
        )
      }
      nextLinks = res.links
    }

    if (params.bindMirrors !== false && srcObj.mirror) {
      const toNodeVal: string | number =
        targetKind === 'part' && toLabel === 'Середина'
          ? 'mid'
          : targetKind === 'part' && typeof params.targetNode === 'number'
            ? params.targetNode
            : toLabel
      if (tObj?.mirror) {
        nextLinks = addObjectLink(
          nextLinks,
          { kind: 'object', id: srcObj.mirror.peer, node: fromLabel },
          { kind: 'object', id: tObj.mirror.peer, node: toNodeVal },
        )
      } else if (tPart?.mirror) {
        nextLinks = addObjectLink(
          nextLinks,
          { kind: 'object', id: srcObj.mirror.peer, node: fromLabel },
          { kind: 'part', id: tPart.mirror.peer, node: toNodeVal },
        )
      }
    }

    const cleanLinks = sanitizeObjectLinks(nextObjects, p.parts, nextLinks)
    editor.commit({ objects: nextObjects, links: cleanLinks.length ? cleanLinks : undefined })
    editor.notify(`MCP: связано «${srcObj.name}» (${fromLabel}) ↔ «${targetName}» (${toLabel})`)
    return {
      source: { id: srcObj.id, name: srcObj.name, node: fromLabel },
      target: { kind: targetKind, id: targetId, name: targetName, node: toLabel },
      objectLinksCount: cleanLinks.length,
    }
  }

  if (method === 'unlink_objects') {
    if (params.all === true) {
      editor.commit({ links: undefined })
      editor.notify('MCP: все связи объектов сняты')
      return { objectLinksCount: 0 }
    }
    let nextLinks = p.links ?? []
    if (typeof params.linkId === 'string') {
      nextLinks = removeObjectLink(nextLinks, params.linkId)
    } else {
      const ids = resolvePartIds(p, params.ids, params.names, params.group)
      const objIds = resolveObjectIds(p, params.ids, params.names, params.group)
      const combined = new Set([...ids, ...objIds])
      if (!combined.size) throw Error('Укажите linkId, ids/names или all=true')
      nextLinks = unbindObjectLinks(nextLinks, combined)
    }
    editor.commit({ links: nextLinks.length ? nextLinks : undefined })
    editor.notify('MCP: связи объектов обновлены')
    return { objectLinksCount: nextLinks.length }
  }

  if (method === 'join_parts') {
    const idSet = resolvePartIds(p, params.ids, params.names)
    const selected = p.parts.filter((x) => idSet.has(x.id))
    if (selected.length < 2) throw Error('Выберите минимум 2 открытые детали для соединения в контур')
    const rawPath = joinParts(selected)
    const path = params.simplifyCollinear === false ? rawPath : simplifyCollinearPath(rawPath)
    const first = selected[0]
    const cleanName =
      typeof params.name === 'string' && params.name.trim()
        ? params.name.trim()
        : 'Контур · ' + first.name.replace(/^(Контур · )+/, '')
    const combined: Part = { ...first, ...path, name: cleanName, mirror: undefined }
    editor.commit({
      parts: p.parts.filter((x) => !idSet.has(x.id) || x === first).map((x) => (x === first ? combined : x)),
    })
    editor.select(new Set([first.id]))
    editor.notify(`MCP: объединено в контур «${cleanName}»`)
    return {
      id: combined.id,
      name: combined.name,
      ptsCount: combined.pts.length,
      closed: Boolean(combined.closed),
    }
  }

  if (method === 'split_contour') {
    const target = findPart(
      p,
      typeof params.id === 'string' ? params.id : undefined,
      typeof params.name === 'string' ? params.name : undefined,
    )
    if (!target) throw Error('Контур не найден')
    const nodeIndex = typeof params.nodeIndex === 'number' ? params.nodeIndex : 0
    if (target.closed) {
      const opened = openPathAt(target, nodeIndex)
      const updated: Part = { ...target, ...opened, closed: undefined, mirror: undefined }
      editor.commit({ parts: p.parts.map((x) => (x.id === target.id ? updated : x)) })
      editor.select(new Set([updated.id]))
      editor.notify(`MCP: контур «${updated.name}» разомкнут`)
      return { ids: [updated.id], closed: false }
    }
    const [left, right] = splitPathAt(target, nodeIndex)
    const partL: Part = { ...target, ...left, closed: undefined, mirror: undefined }
    const partR: Part = {
      ...target,
      ...right,
      id: uid(),
      name: target.name + ' (ч.2)',
      closed: undefined,
      mirror: undefined,
    }
    editor.commit({
      parts: p.parts.flatMap((x) => (x.id === target.id ? [partL, partR] : [x])),
    })
    editor.select(new Set([partL.id, partR.id]))
    editor.notify(`MCP: контур «${target.name}» разделён`)
    return { ids: [partL.id, partR.id] }
  }

  if (method === 'mirror_parts') {
    const ids = resolvePartIds(p, params.ids, params.names, params.group)
    const objIds = resolveObjectIds(p, params.ids, params.names, params.group)
    if (!ids.size && !objIds.size) throw Error('Не найдено деталей для зеркалирования')
    const axis: 0 | 1 | 2 = params.axis === 0 || params.axis === 2 ? params.axis : 1
    const origin: Coord = Array.isArray(params.origin) ? (params.origin as Coord) : [0, 0, 0]
    const objs = p.objects ?? []
    const partRes = mirrorOrSplitParts(p.parts, ids, axis, origin, {
      pins: p.pins,
      links: p.links,
      objects: objs,
      joints: p.joints,
    })
    const baseObjs = partRes.objects ?? objs
    const objTwins: SceneObject[] = []
    const objUpdates = new Map<string, SceneObject>()
    for (const o of baseObjs) {
      if (!objIds.has(o.id)) continue
      const twin = mirrorSceneObject(o, axis, origin)
      if (!twin) continue
      if (!o.mirror) {
        objUpdates.set(o.id, { ...o, mirror: { peer: twin.id, axis, origin: [...origin] } })
        twin.mirror = { peer: o.id, axis, origin: [...origin] }
      }
      objTwins.push(twin)
    }
    if (!partRes.twins.length && !objTwins.length) throw Error('Детали уже лежат в плоскости симметрии')
    editor.commit({
      parts: partRes.parts,
      objects: [...baseObjs.map((o) => objUpdates.get(o.id) ?? o), ...objTwins],
      ...(partRes.splitCount
        ? { pins: partRes.pins, links: partRes.links, joints: partRes.joints }
        : {}),
    })
    editor.select(new Set([...partRes.twins.map((t) => t.id), ...objTwins.map((t) => t.id)]))
    editor.notify(
      partRes.splitCount
        ? `MCP: разделено по симметрии: ${partRes.splitCount}, зеркальных копий: ${partRes.twins.length + objTwins.length}`
        : `MCP: создано зеркальных копий: ${partRes.twins.length + objTwins.length}`,
    )
    return {
      createdCount: partRes.twins.length + objTwins.length,
      splitCount: partRes.splitCount,
      twins: [
        ...partRes.twins.map((t) => ({ id: t.id, name: t.name })),
        ...objTwins.map((t) => ({ id: t.id, name: t.name })),
      ],
    }
  }

  if (method === 'unlink_mirror') {
    const ids = resolvePartIds(p, params.ids, params.names, params.group)
    const objIds = resolveObjectIds(p, params.ids, params.names, params.group)
    const toUnlink = new Set<string>()
    for (const x of p.parts) {
      if (ids.has(x.id) && x.mirror) {
        toUnlink.add(x.id)
        toUnlink.add(x.mirror.peer)
      }
    }
    const objs = p.objects ?? []
    const toUnlinkObjs = new Set<string>()
    for (const o of objs) {
      if (objIds.has(o.id) && o.mirror) {
        toUnlinkObjs.add(o.id)
        toUnlinkObjs.add(o.mirror.peer)
      }
    }
    if (!toUnlink.size && !toUnlinkObjs.size) throw Error('У выбранных деталей нет связанной симметрии')
    editor.commit({
      parts: p.parts.map((x) => (toUnlink.has(x.id) ? { ...x, mirror: undefined } : x)),
      objects: objs.map((o) => (toUnlinkObjs.has(o.id) ? { ...o, mirror: undefined } : o)),
    })
    editor.notify('MCP: симметрия отвязана')
    return { unlinkedIds: [...toUnlink, ...toUnlinkObjs] }
  }

  if (method === 'merge_mirror') {
    const target = findPart(
      p,
      typeof params.id === 'string' ? params.id : undefined,
      typeof params.name === 'string' ? params.name : undefined,
    )
    if (!target || !target.mirror) throw Error('Деталь с активной симметрией не найдена')
    const peer = p.parts.find((x) => x.id === target.mirror!.peer)
    if (!peer) throw Error('Зеркальная пара не найдена')
    const merged = simplifyCollinearPath(joinParts([target, peer]))
    const cleanName =
      typeof params.newName === 'string' && params.newName.trim()
        ? params.newName.trim()
        : target.name.replace(/^(Контур · )+/, '')
    const combined: Part = { ...target, ...merged, name: cleanName, mirror: undefined }
    editor.commit({
      parts: p.parts.filter((x) => x.id !== peer.id).map((x) => (x.id === target.id ? combined : x)),
    })
    editor.select(new Set([combined.id]))
    editor.notify(`MCP: симметрия объединена в «${combined.name}»`)
    return {
      id: combined.id,
      name: combined.name,
      closed: Boolean(combined.closed),
      ptsCount: combined.pts.length,
    }
  }

  if (method === 'transform_parts') {
    const ids = resolvePartIds(p, params.ids, params.names, params.group)
    const objIds = resolveObjectIds(p, params.ids, params.names, params.group)
    if (!ids.size && !objIds.size) throw Error('Не найдено деталей для трансформации')
    const offArr = Array.isArray(params.offset) ? (params.offset as Coord) : [0, 0, 0]
    const offset = new Vector3(offArr[0], offArr[1], offArr[2])
    let axisVec: Vector3 | undefined
    if (params.axis === 'X' || params.axis === 'x') axisVec = new Vector3(1, 0, 0)
    else if (params.axis === 'Y' || params.axis === 'y') axisVec = new Vector3(0, 1, 0)
    else if (params.axis === 'Z' || params.axis === 'z') axisVec = new Vector3(0, 0, 1)
    else if (Array.isArray(params.axis)) axisVec = new Vector3(...(params.axis as Coord)).normalize()
    const degrees = typeof params.degrees === 'number' ? params.degrees : 0
    const point = typeof params.nodeIndex === 'number' ? params.nodeIndex : -1
    let nextParts = transform(p.parts, ids, offset, axisVec, degrees, point, Boolean(params.split))
    if (typeof params.rollDeg === 'number' && Number.isFinite(params.rollDeg)) {
      const deg = params.rollDeg
      nextParts = nextParts.map((x) =>
        ids.has(x.id) ? { ...x, up: rolledUp({ ...x, up: undefined }, deg) } : x,
      )
    }
    const synced = syncAll(nextParts, p.parts, p.pins, ids)
    const objs = p.objects ?? []
    const mirroredObjs = objIds.size
      ? syncObjectMirrors(
          transformSceneObjects(objs, objIds, offset, new Vector3(), axisVec, degrees),
          objIds,
        )
      : objs
    const nextObjs = syncObjectLinks(mirroredObjs, objs, synced, p.parts, p.links, objIds, ids)
    editor.commit({ parts: synced, objects: nextObjs })
    editor.notify(`MCP: трансформировано элементов: ${ids.size + objIds.size}`)
    return { updatedCount: ids.size + objIds.size }
  }

  if (method === 'duplicate_parts') {
    const ids = resolvePartIds(p, params.ids, params.names, params.group)
    const objIds = resolveObjectIds(p, params.ids, params.names, params.group)
    const selected = p.parts.filter((x) => ids.has(x.id))
    const selectedObjs = (p.objects ?? []).filter((o) => objIds.has(o.id))
    if (!selected.length && !selectedObjs.length) throw Error('Не найдено деталей для дублирования')
    const offArr = Array.isArray(params.offset) ? (params.offset as Coord) : [50, 0, 0]
    const offset = new Vector3(offArr[0], offArr[1], offArr[2])
    const idMap = new Map([
      ...selected.map((x) => [x.id, uid()] as const),
      ...selectedObjs.map((o) => [o.id, uid()] as const),
    ])
    const items = transform(selected, ids, offset).map((x) => {
      let mirror = x.mirror
      if (mirror && ids.has(mirror.peer)) {
        const origin: Coord = [...mirror.origin]
        origin[mirror.axis] += offset.getComponent(mirror.axis)
        mirror = { ...mirror, peer: idMap.get(mirror.peer)!, origin }
      } else {
        mirror = undefined
      }
      return { ...x, id: idMap.get(x.id)!, name: x.name + ' · копия', mirror }
    })
    const objItems = transformSceneObjects(selectedObjs, objIds, offset, new Vector3()).map((o) => {
      let mirror = o.mirror
      if (mirror && objIds.has(mirror.peer)) {
        const origin: Coord = [...mirror.origin]
        origin[mirror.axis] += offset.getComponent(mirror.axis)
        mirror = { ...mirror, peer: idMap.get(mirror.peer)!, origin }
      } else {
        mirror = undefined
      }
      return { ...o, id: idMap.get(o.id)!, name: o.name + ' · копия', mirror }
    })
    editor.commit({ parts: [...p.parts, ...items], objects: [...(p.objects ?? []), ...objItems] })
    editor.select(new Set([...items.map((x) => x.id), ...objItems.map((o) => o.id)]))
    editor.notify(`MCP: продублировано элементов: ${items.length + objItems.length}`)
    return { duplicatedIds: [...items.map((x) => x.id), ...objItems.map((o) => o.id)] }
  }

  if (method === 'undo') {
    const before = editor.getHistoryState()
    if (!before.undoCount) throw Error('Нет действий для отмены')
    editor.undo()
    return { ok: true, action: 'undo', undoCount: before.undoCount - 1, redoCount: before.redoCount + 1 }
  }

  if (method === 'redo') {
    const before = editor.getHistoryState()
    if (!before.redoCount) throw Error('Нет действий для повтора')
    editor.redo()
    return { ok: true, action: 'redo', undoCount: before.undoCount + 1, redoCount: before.redoCount - 1 }
  }

  if (method === 'set_view') {
    if (params.partId || params.partName) {
      const pid = typeof params.partId === 'string' ? params.partId : undefined
      const pname = typeof params.partName === 'string' ? params.partName : undefined
      const target = findPart(p, pid, pname) ?? findObject(p, pid, pname)
      if (target) editor.select(new Set([target.id]))
    }
    if (params.view === '3D' || params.view === 'XY' || params.view === 'XZ' || params.view === 'YZ') {
      editor.orient(params.view)
    }
    if (params.frame !== false) editor.frame(Boolean(params.partId || params.partName))
    return { ok: true }
  }

  if (method === 'inspect') {
    const visible = p.parts.filter((x) => !x.hidden)
    const visibleStructural = visible.filter((x) => !x.route)
    const visibleRoutes = visible.filter((x) => Boolean(x.route))
    const visibleObjects = (p.objects ?? []).filter((o) => !o.hidden)
    const r1 = (n: number) => Math.round(n * 10) / 10
    const objectBounds = (o: SceneObject) => {
      const fr = o.type === 'skid_plate' ? resolveSkidPlateFrame(o, p.parts) : null
      const [sx, sy, sz] = fr ? fr.size : objectSize(o, p.parts)
      const q = objectQuaternion(fr ? fr.rot : o.rot)
      const pos = new Vector3(...(fr ? fr.origin : o.pos))
      const min = [Infinity, Infinity, Infinity]
      const max = [-Infinity, -Infinity, -Infinity]
      const v = new Vector3()
      for (const lx of [-sx / 2, sx / 2]) {
        for (const ly of [-sy / 2, sy / 2]) {
          for (const lz of [-sz / 2, sz / 2]) {
            v.set(lx, ly, lz).applyQuaternion(q).add(pos)
            const arr = v.toArray()
            for (let i = 0; i < 3; i++) {
              if (arr[i] < min[i]) min[i] = arr[i]
              if (arr[i] > max[i]) max[i] = arr[i]
            }
          }
        }
      }
      return { min, max, size: [sx, sy, sz] as Coord }
    }
    const bboxOf = (list: Part[], objList: SceneObject[] = []) => {
      if (!list.length && !objList.length) return null
      const min = [Infinity, Infinity, Infinity]
      const max = [-Infinity, -Infinity, -Infinity]
      for (const part of list) {
        const half = Math.max(part.w, part.h) / 2
        for (const pt of part.pts) {
          for (let i = 0; i < 3; i++) {
            if (pt[i] - half < min[i]) min[i] = pt[i] - half
            if (pt[i] + half > max[i]) max[i] = pt[i] + half
          }
        }
      }
      for (const obj of objList) {
        const b = objectBounds(obj)
        for (let i = 0; i < 3; i++) {
          if (b.min[i] < min[i]) min[i] = b.min[i]
          if (b.max[i] > max[i]) max[i] = b.max[i]
        }
      }
      return {
        min: min.map(r1),
        max: max.map(r1),
        size: [r1(max[0] - min[0]), r1(max[1] - min[1]), r1(max[2] - min[2])],
      }
    }
    const groupsBbox: Record<string, { parts: number; objects: number; bbox: ReturnType<typeof bboxOf> }> = {}
    for (const [gid, gname] of Object.entries(p.groups)) {
      const gparts = visible.filter((x) => x.group === gid)
      const gobjs = visibleObjects.filter((o) => o.group === gid)
      if (gparts.length || gobjs.length) {
        groupsBbox[gname] = { parts: gparts.length, objects: gobjs.length, bbox: bboxOf(gparts, gobjs) }
      }
    }
    const ungroupedParts = visible.filter((x) => !x.group)
    const ungroupedObjs = visibleObjects.filter((o) => !o.group)
    if (ungroupedParts.length || ungroupedObjs.length) {
      groupsBbox['Без группы'] = {
        parts: ungroupedParts.length,
        objects: ungroupedObjs.length,
        bbox: bboxOf(ungroupedParts, ungroupedObjs),
      }
    }

    const midCrossings = crossings(visibleStructural)
    const cad = editor.getCadState()
    const symmetryPairsCount = Math.floor(visible.filter((x) => x.mirror).length / 2)
    const partKinds = {
      lines: visibleStructural.filter((x) => !x.knots && x.pts.length === 2).length,
      contours: visibleStructural.filter((x) => Boolean(x.knots)).length,
      beziers: visibleStructural.filter((x) => !x.knots && x.pts.length === 4).length,
      routes: visibleRoutes.length,
    }
    const pairs = Array.isArray(params.measurePairs)
      ? (params.measurePairs as { label?: string; a: Coord; b: Coord }[]).map((pair) => {
          const dx = pair.b[0] - pair.a[0],
            dy = pair.b[1] - pair.a[1],
            dz = pair.b[2] - pair.a[2]
          return {
            label: pair.label ?? 'distance',
            distanceMm: r1(Math.hypot(dx, dy, dz)),
            delta: [r1(dx), r1(dy), r1(dz)],
          }
        })
      : undefined

    const objectsInfo = visibleObjects.map((o) => {
      const b = objectBounds(o)
      const fr = o.type === 'skid_plate' ? resolveSkidPlateFrame(o, p.parts) : null
      const sourcePartNames = o.sourcePartIds?.length
        ? o.sourcePartIds
            .map((pid) => p.parts.find((pt) => pt.id === pid)?.name)
            .filter((n): n is string => Boolean(n))
        : undefined
      return {
        id: o.id,
        name: o.name,
        category: o.category,
        type: o.type,
        ...(o.customId ? { customId: o.customId } : {}),
        pos: fr ? fr.origin.map(r1) : o.pos,
        rot: fr ? fr.rot : o.rot,
        orientation: objectWorldOrientation(o, p.parts),
        sizeMm: b.size.map(r1),
        bboxMm: { min: b.min.map(r1), max: b.max.map(r1) },
        params: o.type === 'custom' ? normalizeObjectParams(o.type, o.params, o.customId) : o.params,
        ...(o.sourcePartIds?.length ? { sourcePartIds: o.sourcePartIds, sourcePartNames } : {}),
        snapPoints: objectSnapPoints(o, p.parts).map((sp) => ({
          label: sp.label,
          point: [r1(sp.point.x), r1(sp.point.y), r1(sp.point.z)],
        })),
      }
    })
    const routesInfo = visibleRoutes.map((rt) => {
      const minR = routeMinBendRadius(rt)
      const limitR = routeBendLimit(rt.route!, rt.w)
      return {
        id: rt.id,
        name: rt.name,
        kind: rt.route,
        diameterMm: rt.w,
        start: rt.pts[0],
        end: rt.pts.at(-1)!,
        minBendRadiusMm: minR !== null ? r1(minR) : null,
        tightBend: minR !== null && minR < limitR,
      }
    })

    const linksInfo = (p.links ?? []).map((l) => {
      const labelOf = (n: ObjectLinkNode) => {
        if (n.kind === 'object') {
          return { kind: n.kind, id: n.id, name: (p.objects ?? []).find((x) => x.id === n.id)?.name ?? n.id, node: n.node }
        }
        return {
          kind: n.kind,
          id: n.id,
          name: p.parts.find((x) => x.id === n.id)?.name ?? n.id,
          node: n.node === 'mid' ? 'mid' : n.node,
        }
      }
      return { id: l.id, a: labelOf(l.a), b: labelOf(l.b) }
    })

    return {
      projectId: p.id,
      projectName: p.name,
      visibleParts: visibleStructural.length,
      hiddenParts: p.parts.filter((x) => !x.route).length - visibleStructural.length,
      visibleObjects: visibleObjects.length,
      hiddenObjects: (p.objects ?? []).length - visibleObjects.length,
      visibleRoutes: visibleRoutes.length,
      partKinds,
      symmetryPairsCount,
      pins: {
        groupsCount: (p.pins ?? []).length,
        totalBoundNodes: (p.pins ?? []).reduce((s, g) => s + g.nodes.length, 0),
      },
      objectLinks: {
        count: linksInfo.length,
        links: linksInfo,
      },
      overallBboxMm: bboxOf(visible, visibleObjects),
      groupsBboxMm: groupsBbox,
      ...(objectsInfo.length ? { objects: objectsInfo } : {}),
      ...(routesInfo.length ? { routes: routesInfo } : {}),
      joints: {
        autoEnabled: Boolean(p.joints?.some((r) => !r.ids)),
        rulesCount: p.joints?.length ?? 0,
        ...cad,
      },
      kinematics: editor.getKinematics(),
      midSpanCrossingsCount: midCrossings.length,
      midSpanCrossings: midCrossings,
      ...(pairs ? { measurements: pairs } : {}),
    }
  }

  if (method === 'set_kinematics') {
    const r1 = (n: number) => Math.round(n * 10) / 10
    const enabled = typeof params.enabled === 'boolean' ? params.enabled : true
    const patch: Partial<KinematicsConfig> & { openPanel?: boolean } = {
      enabled,
      openPanel: enabled,
    }
    if (typeof params.frontLeft === 'number') patch.frontLeft = params.frontLeft
    if (typeof params.frontRight === 'number') patch.frontRight = params.frontRight
    if (typeof params.rearLeft === 'number') patch.rearLeft = params.rearLeft
    if (typeof params.rearRight === 'number') patch.rearRight = params.rearRight
    if (typeof params.rearSwingarm === 'number') {
      patch.rearLeft = params.rearSwingarm
      patch.rearRight = params.rearSwingarm
    }
    if (typeof params.linkFront === 'boolean') patch.linkFront = params.linkFront
    if (typeof params.linkRear === 'boolean') patch.linkRear = params.linkRear
    if (!enabled) {
      patch.frontLeft = 0
      patch.frontRight = 0
      patch.rearLeft = 0
      patch.rearRight = 0
    }
    const nextCfg = editor.setKinematics(patch)
    const origObjs = p.objects ?? []
    const res = solveSuspensionKinematics(origObjs, p.parts, p.links, nextCfg)
    const origById = new Map(origObjs.map((o) => [o.id, o]))
    const movedObjects = res.objects
      .filter((o) => {
        const prev = origById.get(o.id)
        if (!prev) return false
        return (
          Math.abs(o.pos[0] - prev.pos[0]) > 1e-3 ||
          Math.abs(o.pos[1] - prev.pos[1]) > 1e-3 ||
          Math.abs(o.pos[2] - prev.pos[2]) > 1e-3 ||
          Math.abs(o.rot[0] - prev.rot[0]) > 1e-3 ||
          Math.abs(o.rot[1] - prev.rot[1]) > 1e-3 ||
          Math.abs(o.rot[2] - prev.rot[2]) > 1e-3
        )
      })
      .map((o) => {
        const prev = origById.get(o.id)!
        return {
          id: o.id,
          name: o.name,
          type: o.type,
          pos: o.pos.map(r1),
          rot: o.rot.map(r1),
          deltaPosMm: [
            r1(o.pos[0] - prev.pos[0]),
            r1(o.pos[1] - prev.pos[1]),
            r1(o.pos[2] - prev.pos[2]),
          ],
        }
      })
    return {
      enabled: nextCfg.enabled,
      config: nextCfg,
      telemetry: res.telemetry,
      movedObjects,
    }
  }

  if (method === 'capture_screenshot') {
    const hasFocus = Boolean(params.partId || params.partName)
    if (hasFocus) {
      const pid = typeof params.partId === 'string' ? params.partId : undefined
      const pname = typeof params.partName === 'string' ? params.partName : undefined
      const target = findPart(p, pid, pname) ?? findObject(p, pid, pname)
      if (target) editor.select(new Set([target.id]))
    }
    if (params.view === '3D' || params.view === 'XY' || params.view === 'XZ' || params.view === 'YZ') {
      editor.orient(params.view)
    }
    if (hasFocus || params.view) {
      editor.frame(hasFocus)
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    }
    const dataUrl = editor.screenshot()
    if (!dataUrl) throw Error('3D-канвас недоступен')
    return {
      dataUrl,
      projectName: p.name,
      width: window.innerWidth,
      height: window.innerHeight,
    }
  }

  if (method === 'get_inspection') {
    return editor.inspection()
  }

  if (method === 'set_section') {
    editor.section(params as McpSectionParams)
    editor.notify('MCP: обновлено сечение')
    return editor.inspection()
  }

  if (method === 'set_timeline') {
    editor.timeline(params as McpTimelineParams)
    editor.notify(params.close ? 'MCP: инспекция закрыта' : 'MCP: обновлён таймлайн')
    return editor.inspection()
  }

  if (method === 'get_drive') {
    const hasFilter = typeof params.id === 'string' || typeof params.name === 'string'
    const target = hasFilter
      ? findObject(
          p,
          typeof params.id === 'string' ? params.id : undefined,
          typeof params.name === 'string' ? params.name : undefined,
        )
      : undefined
    if (hasFilter && !target) throw Error('Цепь или звезда не найдена')
    const kin = editor.getKinematics()
    const objs =
      params.inspectionPose === true && kin.enabled
        ? solveSuspensionKinematics(p.objects ?? [], p.parts, p.links, kin).objects
        : (p.objects ?? [])
    return driveInfo(objs, p.links ?? [], target?.id)
  }

  if (method === 'bind_drive') {
    const res = bindDrive(p, params)
    if (params.preview !== true) {
      editor.commit({ objects: res.objects, links: res.links.length ? res.links : undefined })
      editor.notify('MCP: обновлена привязка привода')
    }
    return { preview: Boolean(params.preview), ...driveInfo(res.objects, res.links, String(params.id)) }
  }

  if (method === 'bind_endpoint') {
    const nextLinks = bindEndpoint(p, params)
    editor.commit({ links: nextLinks.length ? nextLinks : undefined })
    editor.notify(
      params.objectId === null ? 'MCP: конец тяги/шланга отвязан' : 'MCP: конец тяги/шланга привязан',
    )
    return {
      partId: String(params.partId),
      end: String(params.end),
      objectId: params.objectId ?? null,
      node: params.objectId === null ? null : String(params.node),
      objectLinksCount: nextLinks.length,
    }
  }

  if (method === 'fillet_corner') {
    const target = findPart(
      p,
      typeof params.id === 'string' ? params.id : undefined,
      typeof params.name === 'string' ? params.name : undefined,
    )
    if (!target) throw Error('Деталь не найдена')
    const mode: CornerMode =
      params.mode === 'chamfer' || params.mode === 'cut' ? params.mode : 'fillet'
    const res = editor.fillet(
      target,
      Number(params.nodeIndex),
      typeof params.peerId === 'string' ? params.peerId : undefined,
      typeof params.radius === 'number' ? params.radius : undefined,
      {
        mode,
        distance: typeof params.distance === 'number' ? params.distance : undefined,
        depth: typeof params.depth === 'number' ? params.depth : undefined,
        cap: typeof params.cap === 'boolean' ? params.cap : undefined,
        clear: typeof params.clear === 'boolean' ? params.clear : undefined,
      },
    )
    if (res.applied) {
      const verb =
        mode === 'chamfer' ? 'срезан фаской угол' : mode === 'cut' ? 'обрезан выступ угла' : 'скруглён угол'
      editor.notify(`MCP: ${verb} «${target.name}»`)
    }
    return res
  }

  if (method === 'edit_path') {
    const target = findPart(
      p,
      typeof params.id === 'string' ? params.id : undefined,
      typeof params.name === 'string' ? params.name : undefined,
    )
    if (!target) throw Error('Контур не найден')
    const res = editPath(p, target, Number(params.nodeIndex), params.action)
    editor.commit({
      parts: res.parts,
      links: res.links?.length ? res.links : undefined,
      pins: res.pins?.length ? res.pins : undefined,
    })
    editor.notify('MCP: обновлён контур «' + target.name + '»')
    return {
      id: target.id,
      name: target.name,
      action: params.action,
      ptsCount: res.parts.find((x) => x.id === target.id)!.pts.length,
    }
  }

  if (method === 'set_visibility') {
    const visible = Boolean(params.visible)
    const hidden = !visible
    const all = params.all === true
    const partIds = all ? new Set(p.parts.map((x) => x.id)) : resolvePartIds(p, params.ids, params.names, params.group)
    const objIds = all
      ? new Set((p.objects ?? []).map((o) => o.id))
      : resolveObjectIds(p, params.ids, params.names, params.group)
    if (!all && !partIds.size && !objIds.size) {
      throw Error('Укажите ids, names, group или all: true')
    }
    const parts = p.parts.map((x) => (partIds.has(x.id) ? { ...x, hidden: hidden || undefined } : x))
    const objects = (p.objects ?? []).map((o) => (objIds.has(o.id) ? { ...o, hidden: hidden || undefined } : o))
    editor.commit({ parts, ...(p.objects ? { objects } : {}) })
    if (hidden) {
      const hiddenSet = new Set([...partIds, ...objIds])
      const curSel = editor.workspace({}).selection
      const nextSel = curSel.filter((id) => !hiddenSet.has(id))
      if (nextSel.length !== curSel.length) editor.select(new Set(nextSel))
    }
    editor.notify(visible ? 'MCP: элементы показаны' : 'MCP: элементы скрыты')
    return { visible, updatedParts: partIds.size, updatedObjects: objIds.size }
  }

  if (method === 'edit_group') {
    const gid = typeof params.group === 'string' ? resolveGroupLookup(p.groups, params.group.trim()) : undefined
    if (!gid) throw Error('Группа не найдена')
    if (params.action === 'rename') {
      const newName = typeof params.name === 'string' ? params.name.trim() : ''
      if (!newName) throw Error('Укажите новое название группы')
      editor.commit({ groups: { ...p.groups, [gid]: newName } })
      editor.notify(`MCP: группа переименована в «${newName}»`)
      return { id: gid, name: newName, action: 'rename' }
    }
    if (params.action === 'dissolve') {
      const previousName = p.groups[gid]
      const groups = { ...p.groups }
      delete groups[gid]
      let releasedParts = 0
      const parts = p.parts.map((x) => {
        if (x.group !== gid) return x
        releasedParts++
        return { ...x, group: undefined }
      })
      let releasedObjects = 0
      const objects = (p.objects ?? []).map((o) => {
        if (o.group !== gid) return o
        releasedObjects++
        return { ...o, group: undefined }
      })
      editor.commit({ groups, parts, ...(p.objects ? { objects } : {}) })
      editor.notify(`MCP: группа «${previousName}» расформирована`)
      return { id: gid, previousName, action: 'dissolve', releasedParts, releasedObjects }
    }
    throw Error('Неизвестное действие для группы')
  }

  if (method === 'set_workspace') {
    return editor.workspace(params as McpWorkspaceParams)
  }

  if (method === 'export') {
    const format = String(params.format)
    const wastePct = typeof params.wastePct === 'number' ? params.wastePct : 10
    let filename: string
    if (format === 'json') {
      backup(p, library)
      filename = p.name + '.kart.json'
    } else if (format === 'step' || format === 'glb' || format === 'stl') {
      await editor.exportModel(format)
      filename = p.name + '.' + format
    } else if (format === 'csv') {
      const r = buildProjectReport(p, wastePct)
      filename = p.name + '_otchet.csv'
      download(new Blob([reportToCsv(r)], { type: 'text/csv;charset=utf-8' }), filename)
    } else if (format === 'txt') {
      const r = buildProjectReport(p, wastePct)
      filename = p.name + '_otchet.txt'
      download(new Blob([reportToText(p, r)], { type: 'text/plain;charset=utf-8' }), filename)
    } else {
      throw Error('Неподдерживаемый формат экспорта: ' + format)
    }
    editor.notify('MCP: экспорт ' + format.toUpperCase())
    return { ok: true, format, filename }
  }

  throw Error(`Неизвестная команда MCP: ${method}`)
}

function buildLiveCatalog() {
  return {
    objects: [...PRIMITIVE_CATALOG, ...OBJECT_CATALOG].map((e) => ({
      type: e.type,
      fields: e.fields.map((f) => [f.key, f.label, Boolean(f.integer)] as const),
    })).concat({ type: 'custom', fields: [] }),
    routes: [...ROUTE_KINDS],
  }
}

function sanitizeResultForLog(result: unknown): { logged: unknown; imagePreview?: string } {
  if (result && typeof result === 'object' && 'dataUrl' in result) {
    const obj = result as Record<string, unknown>
    const dataUrl = typeof obj.dataUrl === 'string' ? obj.dataUrl : undefined
    const rest: Record<string, unknown> = { ...obj }
    if (dataUrl) rest.dataUrl = `[PNG ${Math.round(dataUrl.length / 1024)} KB]`
    return { logged: rest, imagePreview: dataUrl }
  }
  return { logged: result }
}

const MAX_MCP_LOGS = 100

export function useAppMcpBridge(api: McpAppApi, ready: boolean): {
  status: McpStatusInfo
  logs: McpLogEntry[]
  clearLogs: () => void
} {
  const apiRef = useRef(api)
  apiRef.current = api
  const port = getMcpPort()
  const [connected, setConnected] = useState(false)
  const [connectedAt, setConnectedAt] = useState<number | null>(null)
  const [lastActivityAt, setLastActivityAt] = useState<number | null>(null)
  const [logs, setLogs] = useState<McpLogEntry[]>([])
  const [reconnectTick, setReconnectTick] = useState(0)

  const reconnect = useCallback(() => {
    setReconnectTick((n) => n + 1)
  }, [])

  const clearLogs = useCallback(() => {
    setLogs([])
  }, [])

  useEffect(() => {
    if (!port || !ready) return
    let ws: WebSocket | null = null
    let timer = 0
    let disposed = false

    const connect = () => {
      if (disposed) return
      try {
        ws = new WebSocket(`ws://127.0.0.1:${port}`)
      } catch {
        timer = window.setTimeout(connect, 3000)
        return
      }
      ws.onopen = () => {
        setConnected(true)
        setConnectedAt(Date.now())
        const active = apiRef.current.getEditor()?.getProject()
        ws?.send(
          JSON.stringify({
            type: 'hello',
            info: { screen: active ? 'editor' : 'home', projectName: active?.name ?? null },
            catalog: buildLiveCatalog(),
          }),
        )
      }
      ws.onmessage = async (ev) => {
        let msg: { id?: string; method?: string; params?: Record<string, unknown> }
        try {
          msg = JSON.parse(String(ev.data))
        } catch {
          return
        }
        if (!msg.id || !msg.method) return
        const entryId = `${Date.now()}-${msg.id}`
        const startedAt = performance.now()
        const now = Date.now()
        const params = msg.params ?? {}
        setLastActivityAt(now)
        setLogs((prev) =>
          [
            {
              id: entryId,
              time: now,
              method: 'kartlab_' + msg.method,
              params,
              status: 'pending' as const,
            },
            ...prev,
          ].slice(0, MAX_MCP_LOGS),
        )
        try {
          const result = await executeMcpMethod(apiRef.current, msg.method, params)
          const durationMs = Math.round(performance.now() - startedAt)
          const { logged, imagePreview } = sanitizeResultForLog(result)
          setLogs((prev) =>
            prev.map((item) =>
              item.id === entryId
                ? { ...item, status: 'ok', durationMs, result: logged, imagePreview }
                : item,
            ),
          )
          ws?.send(JSON.stringify({ id: msg.id, result }))
        } catch (err) {
          const durationMs = Math.round(performance.now() - startedAt)
          const error = err instanceof Error ? err.message : String(err)
          setLogs((prev) =>
            prev.map((item) =>
              item.id === entryId ? { ...item, status: 'error', durationMs, error } : item,
            ),
          )
          ws?.send(JSON.stringify({ id: msg.id, error }))
        }
      }
      ws.onclose = () => {
        setConnected(false)
        setConnectedAt(null)
        ws = null
        if (!disposed) timer = window.setTimeout(connect, 3000)
      }
      ws.onerror = () => {
        ws?.close()
      }
    }

    connect()
    return () => {
      disposed = true
      clearTimeout(timer)
      ws?.close()
      setConnected(false)
    }
  }, [port, ready, reconnectTick])

  return {
    status: {
      connected,
      port,
      url: port ? `ws://127.0.0.1:${port}` : null,
      connectedAt,
      lastActivityAt,
      busy: logs.some((x) => x.status === 'pending'),
      reconnect,
    },
    logs,
    clearLogs,
  }
}
