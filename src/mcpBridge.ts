import { useCallback, useEffect, useRef, useState } from 'react'
import { Vector3 } from 'three'
import {
  anchorIndices,
  base,
  bindNodesAt,
  coincidentNodes,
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
  type JointRule,
  type Knot,
  type Part,
  type PinGroup,
  type PinRef,
  type Project,
  type RouteKind,
  type SceneObject,
  type SceneObjectType,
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
  mirrorSceneObject,
  normalizeObjectParams,
  objectQuaternion,
  objectSize,
  objectSnapPoints,
  syncObjectMirrors,
  transformSceneObjects,
  validateObjectParams,
} from './sceneObjects'
import {
  joinParts,
  openPathAt,
  simplifyCollinearPath,
  smoothKnot,
  splitPathAt,
} from './pen'
import type { Plane } from './view'
import { crossings } from './joints'
import { buildProjectReport } from './report'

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

export type McpEditorApi = {
  getProject: () => Project
  getCadState: () => McpCadState
  commit: (change: Partial<Project>) => void
  select: (ids: Set<string>) => void
  orient: (view: '3D' | Plane) => void
  frame: (focusSelected?: boolean) => void
  screenshot: () => string | null
  notify: (text: string) => void
  undo: () => void
  redo: () => void
  getHistoryState: () => { undoCount: number; redoCount: number }
}

export type McpAppApi = {
  getProjects: () => Project[]
  getActiveId: () => string
  createProject: (p: Project) => void
  openProject: (p: Project) => void
  getEditor: () => McpEditorApi | null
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

async function executeMcpMethod(
  app: McpAppApi,
  method: string,
  params: Record<string, unknown>,
): Promise<unknown> {
  const projects = app.getProjects()
  const editor = app.getEditor()

  if (method === 'status') {
    const active = editor?.getProject()
    return {
      screen: active ? 'editor' : 'home',
      projectsCount: projects.length,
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
    const serializeCatalog = (list: typeof OBJECT_CATALOG) =>
      list.map((e) => ({
        type: e.type,
        category: e.category,
        label: e.label,
        shortDesc: e.shortDesc,
        defaultColor: e.defaultColor,
        defaults: e.defaults,
        fields: e.fields.map((f) => ({
          key: f.key,
          label: f.label,
          ...(f.unit ? { unit: f.unit } : {}),
          min: f.min,
          max: f.max,
          ...(f.step !== undefined ? { step: f.step } : {}),
          ...(f.integer ? { integer: true } : {}),
          ...(f.hint ? { hint: f.hint } : {}),
        })),
      }))
    return {
      primitives: serializeCatalog(PRIMITIVE_CATALOG),
      objects: serializeCatalog(OBJECT_CATALOG),
      routes: ROUTE_CATALOG.map((r) => ({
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
    const proj = empty(name)
    app.createProject(proj)
    await waitForEditor(app, proj.id)
    return { id: proj.id, name: proj.name, opened: true }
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
    editor.commit({ parts: [], objects: undefined, groups: {}, joints: undefined, pins: undefined })
    editor.select(new Set())
    editor.notify('MCP: проект очищен')
    return { ok: true, projectId: p.id, projectName: p.name }
  }

  if (method === 'get_project') {
    return {
      id: p.id,
      name: p.name,
      groups: p.groups,
      joints: p.joints ?? [],
      pins: p.pins ?? [],
      parts: p.parts,
      objects: p.objects ?? [],
    }
  }

  if (method === 'get_report') {
    const wastePct = typeof params.wastePct === 'number' ? params.wastePct : 10
    const r = buildProjectReport(p, wastePct)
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
          startCutDeg: Math.round(pc.start.cutDeg * 10) / 10,
          endCutDeg: Math.round(pc.end.cutDeg * 10) / 10,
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
    editor.commit({ parts: synced, groups })
    editor.notify('MCP: обновлена деталь «' + updated.name + '»')
    return { id: updated.id, name: updated.name }
  }

  if (method === 'add_object') {
    const type = params.type as SceneObjectType
    if (!ALL_OBJECT_TYPES.includes(type)) {
      throw Error('Укажите корректный тип элемента: ' + ALL_OBJECT_TYPES.join(', '))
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
    const normParams = normalizeObjectParams(type, rawParams)
    const paramErr = validateObjectParams(type, normParams)
    if (paramErr) throw Error(paramErr)
    const obj = createSceneObject(type, existing, {
      name: typeof params.name === 'string' ? params.name : undefined,
      pos: Array.isArray(params.pos) ? (params.pos as Coord) : undefined,
      rot: Array.isArray(params.rot) ? (params.rot as Coord) : undefined,
      params: normParams,
      color: typeof params.color === 'string' ? params.color : undefined,
      opacity: typeof params.opacity === 'number' ? params.opacity : undefined,
      group: groupId,
    })
    if (!validSceneObject(obj)) throw Error(`Некорректные параметры объекта «${obj.name}»`)
    const added: SceneObject[] = [obj]
    let twinId: string | undefined
    if (params.mirrorAxis === 0 || params.mirrorAxis === 1 || params.mirrorAxis === 2) {
      const origin: Coord = Array.isArray(params.mirrorOrigin) ? (params.mirrorOrigin as Coord) : [0, 0, 0]
      const twin = mirrorSceneObject(obj, params.mirrorAxis, origin)
      if (twin && validSceneObject(twin)) {
        obj.mirror = { peer: twin.id, axis: params.mirrorAxis, origin: [...origin] }
        twin.mirror = { peer: obj.id, axis: params.mirrorAxis, origin: [...origin] }
        added.push(twin)
        twinId = twin.id
      }
    }
    editor.commit({ objects: [...existing, ...added], groups })
    editor.select(new Set([obj.id]))
    editor.notify('MCP: добавлен объект «' + obj.name + '»')
    return { id: obj.id, name: obj.name, category: obj.category, type: obj.type, twinId }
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
    const rawParams =
      params.params && typeof params.params === 'object' && !Array.isArray(params.params)
        ? { ...target.params, ...(params.params as Record<string, number>) }
        : target.params
    const normParams = normalizeObjectParams(target.type, rawParams)
    const paramErr = validateObjectParams(target.type, normParams)
    if (paramErr) throw Error(paramErr)
    const updated: SceneObject = {
      ...target,
      name: typeof params.name === 'string' && params.name.trim() ? params.name.trim() : target.name,
      pos: Array.isArray(params.pos) ? (params.pos as Coord) : target.pos,
      rot: Array.isArray(params.rot) ? (params.rot as Coord) : target.rot,
      params: normParams,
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
    }
    if (!validSceneObject(updated)) throw Error('Некорректные параметры объекта после обновления')
    const mapped = existing.map((o) => (o.id === target.id ? updated : o))
    const synced = syncObjectMirrors(mapped, new Set([target.id]))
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
    editor.commit({
      parts: p.parts.filter((x) => !ids.has(x.id)),
      objects: objs.filter((o) => !objIds.has(o.id)),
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
    const res = autoPinParts(p.parts, p.pins, tol, scope)
    const totalBoundNodes = res.pins.reduce((s, g) => s + g.nodes.length, 0)
    editor.commit({ parts: res.parts, pins: res.pins.length ? res.pins : undefined })
    editor.notify(`MCP: авто-привязка узлов (${res.pins.length} групп)`)
    return {
      pinGroupsCount: res.pins.length,
      totalBoundNodes,
      newlyPinnedGroups: res.newlyPinnedGroups,
    }
  }

  if (method === 'unpin_nodes') {
    if (params.all === true) {
      editor.commit({ pins: undefined })
      editor.notify('MCP: все привязки узлов сняты')
      return { pinGroupsCount: 0 }
    }
    const ids = resolvePartIds(p, params.ids, params.names, params.group)
    if (!ids.size) throw Error('Укажите детали для снятия привязки или all=true')
    const singleNode =
      ids.size === 1 && typeof params.nodeIndex === 'number'
        ? { part: [...ids][0], index: params.nodeIndex }
        : undefined
    const nextPins = unbindPins(p.pins, ids, singleNode)
    editor.commit({ pins: nextPins.length ? nextPins : undefined })
    editor.notify('MCP: привязка разделена')
    return { pinGroupsCount: nextPins.length }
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
    const twins: Part[] = []
    const linkUpdates = new Map<string, Part>()
    for (const x of p.parts) {
      if (!ids.has(x.id)) continue
      const twin = mirrorPart(x, axis, origin)
      if (!twin) continue
      if (!x.mirror) {
        linkUpdates.set(x.id, { ...x, mirror: { peer: twin.id, axis, origin: [...origin] } })
        twin.mirror = { peer: x.id, axis, origin: [...origin] }
      }
      twins.push(twin)
    }
    const objs = p.objects ?? []
    const objTwins: SceneObject[] = []
    const objUpdates = new Map<string, SceneObject>()
    for (const o of objs) {
      if (!objIds.has(o.id)) continue
      const twin = mirrorSceneObject(o, axis, origin)
      if (!twin) continue
      if (!o.mirror) {
        objUpdates.set(o.id, { ...o, mirror: { peer: twin.id, axis, origin: [...origin] } })
        twin.mirror = { peer: o.id, axis, origin: [...origin] }
      }
      objTwins.push(twin)
    }
    if (!twins.length && !objTwins.length) throw Error('Детали уже лежат в плоскости симметрии')
    editor.commit({
      parts: [...p.parts.map((x) => linkUpdates.get(x.id) ?? x), ...twins],
      objects: [...objs.map((o) => objUpdates.get(o.id) ?? o), ...objTwins],
    })
    editor.select(new Set([...twins.map((t) => t.id), ...objTwins.map((t) => t.id)]))
    editor.notify(`MCP: создано зеркальных копий: ${twins.length + objTwins.length}`)
    return {
      createdCount: twins.length + objTwins.length,
      twins: [...twins.map((t) => ({ id: t.id, name: t.name })), ...objTwins.map((t) => ({ id: t.id, name: t.name }))],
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
    const nextObjs = objIds.size
      ? syncObjectMirrors(
          transformSceneObjects(objs, objIds, offset, new Vector3(), axisVec, degrees),
          objIds,
        )
      : objs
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
      const [sx, sy, sz] = objectSize(o)
      const q = objectQuaternion(o.rot)
      const pos = new Vector3(...o.pos)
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
      return {
        id: o.id,
        name: o.name,
        category: o.category,
        type: o.type,
        pos: o.pos,
        rot: o.rot,
        sizeMm: b.size.map(r1),
        bboxMm: { min: b.min.map(r1), max: b.max.map(r1) },
        params: o.params,
        snapPoints: objectSnapPoints(o).map((sp) => ({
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
      overallBboxMm: bboxOf(visible, visibleObjects),
      groupsBboxMm: groupsBbox,
      ...(objectsInfo.length ? { objects: objectsInfo } : {}),
      ...(routesInfo.length ? { routes: routesInfo } : {}),
      joints: {
        autoEnabled: Boolean(p.joints?.some((r) => !r.ids)),
        rulesCount: p.joints?.length ?? 0,
        ...cad,
      },
      midSpanCrossingsCount: midCrossings.length,
      midSpanCrossings: midCrossings,
      ...(pairs ? { measurements: pairs } : {}),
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

  throw Error(`Неизвестная команда MCP: ${method}`)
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

export function useAppMcpBridge(api: McpAppApi): {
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
    if (!port) return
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
  }, [port, reconnectTick])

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
