import * as T from 'three'
import type { ObjectCatalogEntry, ParamDef } from './assemblies'
import {
  BUILTIN_OBJECT_TYPES,
  PRIMITIVE_TYPES,
  mirrorGeometry,
  sanitizePins,
  transform,
  vec,
  syncAll,
  uid,
  validPart,
  validProject,
  type Coord,
  type CustomObjectDef,
  type CustomPart,
  type CustomSnapPoint,
  type CustomSubObject,
  type ParamBinding,
  type Part,
  type Project,
  type PrimitiveType,
  type SceneObject,
} from './model'
import { sanitizeObjectLinks, syncLinkedEndpoints, syncObjectLinks } from './objectLinks'
import { syncObjectMirrors } from './sceneObjects'
import { sanitizeObjectSourceParts } from './skidPlate'

const DEG = Math.PI / 180
const RAD = 180 / Math.PI

// ── Global Registry (synced from App & Web Worker) ───────────────────────────
let registry: CustomObjectDef[] = []
let registryMap = new Map<string, CustomObjectDef>()

export function setCustomObjectRegistry(defs: CustomObjectDef[]) {
  registry = defs
  registryMap = new Map(defs.map((d) => [d.id, d]))
}

export function getCustomObjectRegistry(): CustomObjectDef[] {
  return registry
}

export function getCustomObjectDef(customId?: string): CustomObjectDef | undefined {
  if (!customId) return undefined
  return registryMap.get(customId)
}

function objectInScene(item: CustomSubObject, accent: string): SceneObject {
  return {
    ...item,
    category: PRIMITIVE_TYPES.includes(item.type as PrimitiveType) ? 'primitive' : 'object',
    color: item.color === 'accent' ? accent : item.color,
  }
}

export function customObjectProject(def: CustomObjectDef): Project {
  return {
    id: def.id,
    name: def.name,
    date: def.date,
    parts: def.parts.map((part) => part.color === 'accent' ? { ...part, color: def.defaultColor } : part),
    objects: def.items.map((item) => objectInScene(item, def.defaultColor)),
    groups: def.groups ?? {},
    joints: customObjectJointRules(def),
    pins: def.pins,
    links: def.links,
  }
}
export function customObjectJointRules(def: CustomObjectDef): NonNullable<Project['joints']> {
  return def.joints ?? (def.autoJoints !== false ? [{ mode: 'auto', gap: 0, caps: false }] : [])
}

export function updateCustomObjectScene(def: CustomObjectDef, project: Project): CustomObjectDef {
  const accents = new Set([...def.parts, ...def.items].filter((item) => item.color === 'accent').map((item) => item.id))
  const color = (item: { id: string; color: string }) =>
    accents.has(item.id) && item.color === def.defaultColor ? 'accent' : item.color
  return {
    ...def,
    name: project.name,
    date: project.date,
    parts: project.parts.map((part) => ({ ...part, color: color(part) })),
    items: (project.objects ?? []).flatMap(({ type, category: _category, ...item }) =>
      type === 'custom' ? [] : [{ ...item, type, color: color(item) }],
    ),
    groups: project.groups,
    joints: project.joints ?? [],
    pins: project.pins,
    links: project.links,
  }
}

export function existingCustomBindings(def: CustomObjectDef): ParamBinding[] {
  const parts = new Map(def.parts.map((part) => [part.id, part]))
  const items = new Set(def.items.map((item) => item.id))
  const points = new Set(def.snapPoints?.map((point) => point.id))
  return def.bindings.filter((binding) => {
    if (binding.targetKind === 'snapPoint') return points.has(binding.targetId)
    if (binding.targetKind === 'item') return items.has(binding.targetId)
    const part = parts.get(binding.targetId)
    if (!part) return false
    const node = /^pt:(\d+):[xyz]$/.exec(binding.targetProp)
    return !node || Number(node[1]) < part.pts.length
  })
}

// ── Safe Math Expression Evaluator (no eval / no Function) ───────────────────
type Token =
  | { kind: 'num'; value: number }
  | { kind: 'id'; value: string }
  | { kind: 'op'; value: string }

function tokenizeExpr(src: string): Token[] {
  const tokens: Token[] = []
  let i = 0
  while (i < src.length) {
    const ch = src[i]
    if (/\s/.test(ch)) {
      i++
      continue
    }
    if ((ch >= '0' && ch <= '9') || (ch === '.' && src[i + 1] >= '0' && src[i + 1] <= '9')) {
      let end = i
      while (end < src.length && /[0-9.]/.test(src[end])) end++
      const value = Number(src.slice(i, end))
      if (!Number.isFinite(value)) throw Error(`Некорректное число в формуле: ${src.slice(i, end)}`)
      tokens.push({ kind: 'num', value })
      i = end
      continue
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let end = i + 1
      while (end < src.length && /[a-zA-Z0-9_]/.test(src[end])) end++
      tokens.push({ kind: 'id', value: src.slice(i, end) })
      i = end
      continue
    }
    const two = src.slice(i, i + 2)
    if (['<=', '>=', '==', '!=', '&&', '||'].includes(two)) {
      tokens.push({ kind: 'op', value: two })
      i += 2
      continue
    }
    if ('+-*/%<>!?:(),'.includes(ch)) {
      tokens.push({ kind: 'op', value: ch })
      i++
      continue
    }
    throw Error(`Недопустимый символ в формуле: «${ch}»`)
  }
  return tokens
}

export function evalBindingExpr(expr: string, vars: Record<string, number>): number {
  const tokens = tokenizeExpr(expr)
  if (!tokens.length) throw Error('Пустая формула')
  let pos = 0
  const peek = () => tokens[pos]
  const eat = (op?: string) => {
    const t = tokens[pos]
    if (!t) return undefined
    if (op && (t.kind !== 'op' || t.value !== op)) return undefined
    pos++
    return t
  }

  function parseTernary(): number {
    const cond = parseOr()
    if (eat('?')) {
      const a = parseExpr()
      if (!eat(':')) throw Error('Ожидалось «:» в условии ? :')
      const b = parseTernary()
      return cond !== 0 ? a : b
    }
    return cond
  }

  function parseOr(): number {
    let v = parseAnd()
    while (eat('||')) {
      const r = parseAnd()
      v = v !== 0 || r !== 0 ? 1 : 0
    }
    return v
  }

  function parseAnd(): number {
    let v = parseEq()
    while (eat('&&')) {
      const r = parseEq()
      v = v !== 0 && r !== 0 ? 1 : 0
    }
    return v
  }

  function parseEq(): number {
    let v = parseCmp()
    for (;;) {
      if (eat('==')) v = Math.abs(v - parseCmp()) < 1e-9 ? 1 : 0
      else if (eat('!=')) v = Math.abs(v - parseCmp()) >= 1e-9 ? 1 : 0
      else return v
    }
  }

  function parseCmp(): number {
    let v = parseAdd()
    for (;;) {
      if (eat('<')) v = v < parseAdd() ? 1 : 0
      else if (eat('<=')) v = v <= parseAdd() ? 1 : 0
      else if (eat('>')) v = v > parseAdd() ? 1 : 0
      else if (eat('>=')) v = v >= parseAdd() ? 1 : 0
      else return v
    }
  }

  function parseAdd(): number {
    let v = parseMul()
    for (;;) {
      if (eat('+')) v += parseMul()
      else if (eat('-')) v -= parseMul()
      else return v
    }
  }

  function parseMul(): number {
    let v = parseUnary()
    for (;;) {
      if (eat('*')) v *= parseUnary()
      else if (eat('/')) {
        const d = parseUnary()
        v = Math.abs(d) < 1e-12 ? 0 : v / d
      } else if (eat('%')) {
        const d = parseUnary()
        v = Math.abs(d) < 1e-12 ? 0 : v % d
      } else return v
    }
  }

  function parseUnary(): number {
    if (eat('-')) return -parseUnary()
    if (eat('+')) return parseUnary()
    if (eat('!')) return parseUnary() === 0 ? 1 : 0
    return parsePrimary()
  }

  function parsePrimary(): number {
    const t = peek()
    if (!t) throw Error('Неожиданный конец формулы')
    if (t.kind === 'num') {
      pos++
      return t.value
    }
    if (t.kind === 'id') {
      pos++
      if (eat('(')) {
        const args: number[] = []
        if (!eat(')')) {
          do {
            args.push(parseExpr())
          } while (eat(','))
          if (!eat(')')) throw Error('Ожидалась закрывающая скобка «)»')
        }
        const fn = t.value
        if (fn === 'min') return args.length ? Math.min(...args) : 0
        if (fn === 'max') return args.length ? Math.max(...args) : 0
        if (fn === 'abs') return Math.abs(args[0] ?? 0)
        if (fn === 'round') return Math.round(args[0] ?? 0)
        if (fn === 'floor') return Math.floor(args[0] ?? 0)
        if (fn === 'ceil') return Math.ceil(args[0] ?? 0)
        if (fn === 'sqrt') return Math.sqrt(Math.max(0, args[0] ?? 0))
        if (fn === 'sin') return Math.sin(args[0] ?? 0)
        if (fn === 'cos') return Math.cos(args[0] ?? 0)
        if (fn === 'tan') return Math.tan(args[0] ?? 0)
        if (fn === 'sind') return Math.sin((args[0] ?? 0) * DEG)
        if (fn === 'cosd') return Math.cos((args[0] ?? 0) * DEG)
        if (fn === 'tand') return Math.tan((args[0] ?? 0) * DEG)
        if (fn === 'clamp') {
          const [v = 0, lo = 0, hi = 1] = args
          return Math.min(Math.max(lo, hi), Math.max(Math.min(lo, hi), v))
        }
        if (fn === 'if') return (args[0] ?? 0) !== 0 ? (args[1] ?? 0) : (args[2] ?? 0)
        throw Error(`Неизвестная функция в формуле: ${fn}`)
      }
      if (t.value === 'pi') return Math.PI
      if (t.value === 'true') return 1
      if (t.value === 'false') return 0
      if (Object.hasOwn(vars, t.value)) return vars[t.value]
      throw Error(`Неизвестный параметр в формуле: ${t.value}`)
    }
    if (eat('(')) {
      const v = parseExpr()
      if (!eat(')')) throw Error('Ожидалась закрывающая скобка «)»')
      return v
    }
    throw Error(`Неожиданный токен в формуле: ${t.value}`)
  }

  function parseExpr(): number {
    return parseTernary()
  }

  const out = parseExpr()
  if (pos !== tokens.length) throw Error('Лишние символы в конце формулы')
  if (!Number.isFinite(out)) throw Error('Результат формулы не является конечным числом')
  return out
}

// ── Catalog Conversion & Parameter Normalization ──────────────────────────────
export function customDefToCatalogEntry(def: CustomObjectDef): ObjectCatalogEntry {
  const defaults: Record<string, number> = {}
  const fields: ParamDef[] = def.paramDefs.map((pd) => {
    const isToggle = pd.kind === 'toggle'
    const min = isToggle ? 0 : pd.min
    const max = isToggle ? 1 : Math.max(pd.min, pd.max)
    const options = pd.kind === 'choice' ? pd.options?.filter((o) => o.value >= min && o.value <= max) : undefined
    const boundedDefault = isToggle
      ? pd.defaultValue >= 0.5
        ? 1
        : 0
      : Math.min(max, Math.max(min, pd.integer || pd.kind === 'choice' ? Math.round(pd.defaultValue) : pd.defaultValue))
    defaults[pd.key] = options?.length && !options.some((o) => o.value === boundedDefault)
      ? options[0].value
      : boundedDefault
    return {
      key: pd.key,
      label: pd.label,
      kind: pd.kind,
      ...(pd.unit ? { unit: pd.unit } : {}),
      min,
      max,
      sliderMin: min,
      sliderMax: max,
      step: pd.step ?? 1,
      ...(isToggle || pd.integer || pd.kind === 'choice' ? { integer: true } : {}),
      ...(pd.hint ? { hint: pd.hint } : {}),
      ...(options?.length ? { options } : {}),
    }
  })
  return {
    type: 'custom',
    category: 'custom',
    label: def.name,
    shortDesc: def.shortDesc || `${def.items.length + def.parts.length} эл. · ${def.paramDefs.length} парам.`,
    defaultName: def.name,
    defaultColor: def.defaultColor || '#ffbe18',
    orientation: {
      front: [-1, 0, 0],
      up: [0, 0, 1],
      summary: `Пользовательский объект «${def.name}» в локальной системе координат`,
    },
    defaults,
    fields,
  }
}

export function normalizeCustomParams(def: CustomObjectDef, raw?: Record<string, number>): Record<string, number> {
  const entry = customDefToCatalogEntry(def)
  const out: Record<string, number> = { ...entry.defaults }
  if (!raw) return out
  for (const field of entry.fields) {
    const val = raw[field.key]
    if (typeof val === 'number' && Number.isFinite(val)) {
      const clamped = Math.min(field.max, Math.max(field.min, val))
      const value = field.integer ? Math.round(clamped) : clamped
      if (!field.options || field.options.some((option) => option.value === value)) out[field.key] = value
    }
  }
  return out
}

export function validateCustomObjectParams(def: CustomObjectDef, params: Record<string, number>): string | null {
  const entry = customDefToCatalogEntry(def)
  for (const field of entry.fields) {
    const val = params[field.key]
    if (typeof val !== 'number' || !Number.isFinite(val)) {
      return `Укажите корректное число для поля «${field.label}»`
    }
    if (field.integer && !Number.isInteger(val)) {
      return `Поле «${field.label}» должно быть целым числом`
    }
    if (val < field.min || val > field.max) {
      return `Поле «${field.label}» должно быть в диапазоне ${field.min}…${field.max}`
    }
    if (field.options && !field.options.some((option) => option.value === val)) {
      return `Выберите вариант для поля «${field.label}»`
    }
  }
  return null
}

// ── Mirror Helpers for Local Custom Evaluation ───────────────────────────────
const cleanDeg = (deg: number) => {
  const n = Math.round(deg * 1e5) / 1e5
  return Math.abs(n) < 1e-6 ? 0 : n
}

function quatFromRot(rot: Coord): T.Quaternion {
  return new T.Quaternion().setFromEuler(new T.Euler(rot[0] * DEG, rot[1] * DEG, rot[2] * DEG, 'XYZ'))
}

function rotFromQuat(q: T.Quaternion): Coord {
  const e = new T.Euler().setFromQuaternion(q, 'XYZ')
  return [cleanDeg(e.x * RAD), cleanDeg(e.y * RAD), cleanDeg(e.z * RAD)]
}

function mirrorSubItem(item: SceneObject, axis: 0 | 1 | 2): SceneObject {
  const pos: Coord = [...item.pos]
  pos[axis] = -pos[axis]
  const s = new T.Matrix4().makeScale(axis === 0 ? -1 : 1, axis === 1 ? -1 : 1, axis === 2 ? -1 : 1)
  const m = new T.Matrix4().makeRotationFromQuaternion(quatFromRot(item.rot))
  const rot = rotFromQuat(new T.Quaternion().setFromRotationMatrix(s.clone().multiply(m).multiply(s)))
  const params = { ...item.params }
  if (item.type === 'wheel' && axis === 1 && params.offset) params.offset *= -1
  if (item.type === 'a_arm' && axis === 1) params.side = params.side === 1 ? 0 : 1
  if (item.type === 'kart_pedal' && axis === 1) params.mirror = params.mirror === 1 ? 0 : 1
  return { ...item, pos, rot, params }
}

// ── Parametric Evaluation ────────────────────────────────────────────────────
export type EvaluatedCustomObject = {
  items: SceneObject[]
  parts: Part[]
  snapPoints: CustomSnapPoint[]
  params: Record<string, number>
}

export function evaluateCustomObject(
  def: CustomObjectDef,
  rawParams: Record<string, number> | undefined,
  accentColor: string,
  mirrorFlip?: [boolean, boolean, boolean],
): EvaluatedCustomObject {
  const params = normalizeCustomParams(def, rawParams)
  const defaults = new Map(def.paramDefs.map((d) => [d.key, d.kind === 'toggle' ? (d.defaultValue >= 0.5 ? 1 : 0) : d.defaultValue]))

  const itemState = new Map<string, { item: CustomSubObject; visible: boolean }>()
  for (const it of def.items) {
    itemState.set(it.id, {
      item: {
        ...it,
        pos: [...it.pos],
        rot: [...it.rot],
        params: { ...it.params },
      },
      visible: !it.hidden,
    })
  }

  const partState = new Map<string, { part: CustomPart; visible: boolean }>()
  for (const pt of def.parts) {
    partState.set(pt.id, {
      part: {
        ...pt,
        pts: pt.pts.map((c) => [...c] as Coord),
        knots: pt.knots?.map((k) => ({
          ...k,
          ...(k.in ? { in: [...k.in] as Coord } : {}),
          ...(k.out ? { out: [...k.out] as Coord } : {}),
          ...(k.cut ? { cut: { ...k.cut } } : {}),
        })),
        corners: pt.corners?.map((c) => ({ ...c, origin: [...c.origin] as Coord })),
        ...(pt.up ? { up: [...pt.up] as Coord } : {}),
      },
      visible: !pt.hidden,
    })
  }

  const snapState = new Map<string, { sp: CustomSnapPoint; visible: boolean }>()
  for (const sp of def.snapPoints ?? []) {
    snapState.set(sp.id, { sp: { ...sp, pos: [...sp.pos] }, visible: true })
  }

  const computeBindingValue = (b: ParamBinding, baseVal: number): number | null => {
    const val = params[b.paramKey]
    if (typeof val !== 'number' || !Number.isFinite(val)) return null
    const scale = typeof b.scale === 'number' && Number.isFinite(b.scale) ? b.scale : 1
    const offset = typeof b.offset === 'number' && Number.isFinite(b.offset) ? b.offset : 0
    let out: number
    if (b.mode === 'expr' && b.expr?.trim()) {
      try {
        out = evalBindingExpr(b.expr, { ...params, val })
      } catch {
        return null
      }
    } else if (b.mode === 'delta') {
      const defVal = defaults.get(b.paramKey) ?? 0
      out = baseVal + (val - defVal) * scale + offset
    } else {
      out = val * scale + offset
    }
    if (typeof b.min === 'number' && Number.isFinite(b.min)) out = Math.max(b.min, out)
    if (typeof b.max === 'number' && Number.isFinite(b.max)) out = Math.min(b.max, out)
    return Number.isFinite(out) ? out : null
  }

  for (const b of def.bindings) {
    if (b.targetKind === 'item') {
      const entry = itemState.get(b.targetId)
      if (!entry) continue
      const it = entry.item
      if (b.targetProp === 'visible') {
        const v = computeBindingValue(b, entry.visible ? 1 : 0)
        if (v === null) continue
        if (b.visibleMode === 'falsy') entry.visible = entry.visible && v < 0.5
        else if (b.visibleMode === 'equals') entry.visible = entry.visible && Math.abs(v - (b.equalsValue ?? 1)) < 1e-4
        else entry.visible = entry.visible && v >= 0.5
        continue
      }
      if (b.targetProp === 'posX' || b.targetProp === 'posY' || b.targetProp === 'posZ') {
        const idx = b.targetProp === 'posX' ? 0 : b.targetProp === 'posY' ? 1 : 2
        const v = computeBindingValue(b, it.pos[idx])
        if (v !== null) it.pos[idx] = v
      } else if (b.targetProp === 'rotX' || b.targetProp === 'rotY' || b.targetProp === 'rotZ') {
        const idx = b.targetProp === 'rotX' ? 0 : b.targetProp === 'rotY' ? 1 : 2
        const v = computeBindingValue(b, it.rot[idx])
        if (v !== null) it.rot[idx] = v
      } else if (b.targetProp.startsWith('param:')) {
        const key = b.targetProp.slice(6)
        const baseVal = typeof it.params[key] === 'number' ? it.params[key] : 0
        const v = computeBindingValue(b, baseVal)
        if (v !== null) it.params[key] = v
      }
    } else if (b.targetKind === 'part') {
      const entry = partState.get(b.targetId)
      if (!entry) continue
      const pt = entry.part
      if (b.targetProp === 'visible') {
        const v = computeBindingValue(b, entry.visible ? 1 : 0)
        if (v === null) continue
        if (b.visibleMode === 'falsy') entry.visible = entry.visible && v < 0.5
        else if (b.visibleMode === 'equals') entry.visible = entry.visible && Math.abs(v - (b.equalsValue ?? 1)) < 1e-4
        else entry.visible = entry.visible && v >= 0.5
        continue
      }
      if (b.targetProp === 'partW') {
        const v = computeBindingValue(b, pt.w)
        if (v !== null && v > 0.5) {
          pt.w = v
          if (pt.round) pt.h = v
        }
      } else if (b.targetProp === 'partH') {
        const v = computeBindingValue(b, pt.h)
        if (v !== null && v > 0.5) {
          pt.h = v
          if (pt.round) pt.w = v
        }
      } else if (b.targetProp === 'partT') {
        const v = computeBindingValue(b, pt.t)
        if (v !== null && v > 0.1) pt.t = v
      } else if (b.targetProp === 'allPtsX' || b.targetProp === 'allPtsY' || b.targetProp === 'allPtsZ') {
        const idx = b.targetProp === 'allPtsX' ? 0 : b.targetProp === 'allPtsY' ? 1 : 2
        const shift = computeBindingValue(b, 0)
        if (shift !== null) {
          pt.pts = pt.pts.map((c) => {
            const nc: Coord = [...c]
            nc[idx] += shift
            return nc
          })
          if (pt.corners) {
            pt.corners = pt.corners.map((c) => {
              const no: Coord = [...c.origin]
              no[idx] += shift
              return { ...c, origin: no }
            })
          }
        }
      } else if (b.targetProp.startsWith('pt:')) {
        const [, idxStr, axisChar] = b.targetProp.split(':')
        const ptIdx = Number(idxStr)
        const axIdx = axisChar === 'x' ? 0 : axisChar === 'y' ? 1 : axisChar === 'z' ? 2 : undefined
        if (Number.isInteger(ptIdx) && ptIdx >= 0 && ptIdx < pt.pts.length && axIdx !== undefined) {
          const v = computeBindingValue(b, pt.pts[ptIdx][axIdx])
          if (v !== null) pt.pts[ptIdx][axIdx] = v
        }
      }
    } else if (b.targetKind === 'snapPoint') {
      const entry = snapState.get(b.targetId)
      if (!entry) continue
      if (b.targetProp === 'visible') {
        const v = computeBindingValue(b, entry.visible ? 1 : 0)
        if (v === null) continue
        if (b.visibleMode === 'falsy') entry.visible = entry.visible && v < 0.5
        else if (b.visibleMode === 'equals') entry.visible = entry.visible && Math.abs(v - (b.equalsValue ?? 1)) < 1e-4
        else entry.visible = entry.visible && v >= 0.5
      } else if (b.targetProp === 'posX' || b.targetProp === 'posY' || b.targetProp === 'posZ') {
        const idx = b.targetProp === 'posX' ? 0 : b.targetProp === 'posY' ? 1 : 2
        const v = computeBindingValue(b, entry.sp.pos[idx])
        if (v !== null) entry.sp.pos[idx] = v
      }
    }
  }

  const resolveColor = (c: string) => (c === 'accent' || !/^#[a-f0-9]{6}$/i.test(c) ? accentColor : c)

  let items: SceneObject[] = []
  for (const { item, visible } of itemState.values()) {
    if (!visible) continue
    items.push({ ...objectInScene(item, accentColor), hidden: undefined })
  }

  let parts: Part[] = []
  for (const { part, visible } of partState.values()) {
    if (!visible) continue
    const minDim = part.round ? part.w : Math.min(part.w, part.h)
    const safeT = Math.min(part.t, Math.max(0.15, minDim * 0.48))
    const resolved: Part = {
      ...part,
      t: safeT,
      color: resolveColor(part.color),
      hidden: undefined,
    }
    if (validPart(resolved)) parts.push(resolved)
  }

  let snapPoints: CustomSnapPoint[] = []
  for (const { sp, visible } of snapState.values()) {
    if (visible) snapPoints.push(sp)
  }

  if (def.pins?.length || def.links?.length || def.parts.some((part) => part.mirror) || def.items.some((item) => item.mirror)) {
    const baseItems = def.items.map((item) => objectInScene(item, accentColor))
    const changedParts = new Set(def.bindings.filter((b) => b.targetKind === 'part').map((b) => b.targetId))
    const changedItems = new Set(def.bindings.filter((b) => b.targetKind === 'item').map((b) => b.targetId))
    parts = syncAll(parts, def.parts, def.pins, changedParts)
    items = syncObjectMirrors(items, changedItems)
    const links = sanitizeObjectLinks(items, parts, def.links)
    items = syncObjectLinks(items, baseItems, parts, def.parts, links, changedItems, changedParts)
    parts = syncLinkedEndpoints(parts, items, links)
  }
  items = sanitizeObjectSourceParts(items, parts)

  if (mirrorFlip) {
    for (const axis of [0, 1, 2] as const) {
      if (!mirrorFlip[axis]) continue
      items = items.map((it) => mirrorSubItem(it, axis))
      parts = parts.map((pt) => ({ ...pt, ...mirrorGeometry(pt, axis, [0, 0, 0]) }))
      snapPoints = snapPoints.map((sp) => {
        const pos: Coord = [...sp.pos]
        pos[axis] = -pos[axis]
        return { ...sp, pos }
      })
    }
  }

  return { items, parts, snapPoints, params }
}

// ── Definition Validation & Serialization ────────────────────────────────────
export function validCustomObjectDef(d: unknown): d is CustomObjectDef {
  if (!d || typeof d !== 'object') return false
  const o = d as CustomObjectDef
  const coord = (pt: Coord) =>
    Array.isArray(pt) && pt.length === 3 && pt.every((n) => typeof n === 'number' && Number.isFinite(n))
  if (typeof o.id !== 'string' || !o.id || !Number.isFinite(o.date)) return false
  if (typeof o.name !== 'string' || !o.name.trim()) return false
  if (typeof o.defaultColor !== 'string' || !/^#[a-f0-9]{6}$/i.test(o.defaultColor)) return false
  if (!Array.isArray(o.items) || !Array.isArray(o.parts) || !Array.isArray(o.paramDefs) || !Array.isArray(o.bindings))
    return false
  for (const it of o.items) {
    if (!it || typeof it.id !== 'string' || typeof it.name !== 'string') return false
    if (!BUILTIN_OBJECT_TYPES.includes(it.type)) return false
    if (!coord(it.pos) || !coord(it.rot)) return false
    if (typeof it.color !== 'string' || (it.color !== 'accent' && !/^#[a-f0-9]{6}$/i.test(it.color))) return false
    if (!it.params || typeof it.params !== 'object' || Array.isArray(it.params) || Object.values(it.params).some((v) => typeof v !== 'number' || !Number.isFinite(v)))
      return false
    if (it.opacity !== undefined && (!Number.isFinite(it.opacity) || it.opacity < 0 || it.opacity > 1)) return false
  }
  for (const pt of o.parts) {
    if (!pt) return false
    const checkPt: Part = { ...pt, color: pt.color === 'accent' ? '#ffbe18' : pt.color }
    if (!validPart(checkPt)) return false
  }
  for (const pd of o.paramDefs) {
    if (!pd || typeof pd.key !== 'string' || !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(pd.key)) return false
    if (typeof pd.label !== 'string' || !pd.label.trim()) return false
    if (!['number', 'toggle', 'choice'].includes(pd.kind)) return false
    if (![pd.defaultValue, pd.min, pd.max].every((n) => typeof n === 'number' && Number.isFinite(n))) return false
    if (pd.step !== undefined && (!Number.isFinite(pd.step) || pd.step <= 0)) return false
    if (pd.options !== undefined && (!Array.isArray(pd.options) || !pd.options.every((option) =>
      option && Number.isInteger(option.value) && typeof option.label === 'string'))) return false
  }
  if (o.snapPoints !== undefined && (!Array.isArray(o.snapPoints) || !o.snapPoints.every((point) =>
    point && typeof point.id === 'string' && typeof point.label === 'string' && coord(point.pos)))) return false
  if (!o.bindings.every((binding) =>
    binding && ['id', 'paramKey', 'targetId', 'targetProp'].every((key) =>
      typeof binding[key as keyof ParamBinding] === 'string') &&
    ['item', 'part', 'snapPoint'].includes(binding.targetKind) &&
    (binding.mode === undefined || ['set', 'delta', 'expr'].includes(binding.mode)) &&
    (binding.visibleMode === undefined || ['truthy', 'falsy', 'equals'].includes(binding.visibleMode)) &&
    (binding.expr === undefined || typeof binding.expr === 'string') &&
    [binding.scale, binding.offset, binding.min, binding.max, binding.equalsValue].every((n) =>
      n === undefined || Number.isFinite(n)))) return false
  return validProject(customObjectProject(o))
}

export function validateCustomObjectDefDetailed(def: CustomObjectDef): string | null {
  if (!def.name.trim()) return 'Укажите название объекта'
  if (!def.items.length && !def.parts.length) return 'Добавьте хотя бы одну деталь, трубу или узел в состав объекта'
  const keys = new Set<string>()
  for (const pd of def.paramDefs) {
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(pd.key)) {
      return `Ключ параметра «${pd.key}» должен содержать только латиницу, цифры и «_»`
    }
    if (keys.has(pd.key) || ['val', 'pi', 'true', 'false', '__proto__', 'constructor', 'prototype'].includes(pd.key)) {
      return `Ключ параметра «${pd.key}» занят`
    }
    keys.add(pd.key)
    if (pd.min > pd.max) return `Для параметра «${pd.label}» минимум больше максимума`
  }
  if (!validCustomObjectDef(def)) return 'Проверьте состав, параметры и формат привязок объекта'
  const targets = {
    item: new Map(def.items.map((item) => [item.id, item])),
    part: new Map(def.parts.map((part) => [part.id, part])),
    snapPoint: new Map((def.snapPoints ?? []).map((point) => [point.id, point])),
  }
  const snapLabels = (def.snapPoints ?? []).map((point) => point.label.trim())
  if (targets.item.size !== def.items.length || targets.part.size !== def.parts.length ||
    targets.snapPoint.size !== snapLabels.length || new Set(snapLabels).size !== snapLabels.length ||
    snapLabels.some((label) => !label) || new Set(def.bindings.map((b) => b.id)).size !== def.bindings.length) {
    return 'Проверьте уникальность элементов, точек крепления и привязок'
  }
  const testVars = customDefToCatalogEntry(def).defaults
  for (const b of def.bindings) {
    if (!keys.has(b.paramKey)) return `Привязка ссылается на неизвестный параметр «${b.paramKey}»`
    if (!targets[b.targetKind].has(b.targetId)) return `Не найдена цель привязки «${b.targetId}»`
    const pointIndex = /^pt:(\d+):[xyz]$/.exec(b.targetProp)?.[1]
    const allowed = b.targetKind === 'item'
      ? /^(?:pos[XYZ]|rot[XYZ]|param:[a-zA-Z_][a-zA-Z0-9_]*)$/.test(b.targetProp)
      : b.targetKind === 'part'
        ? /^(?:part[WHT]|allPts[XYZ])$/.test(b.targetProp) ||
          (pointIndex !== undefined && Number(pointIndex) < targets.part.get(b.targetId)!.pts.length)
        : /^pos[XYZ]$/.test(b.targetProp)
    if (b.targetProp !== 'visible' && !allowed) return `Недопустимое свойство привязки «${b.targetProp}»`
    if (b.min !== undefined && b.max !== undefined && b.min > b.max) return 'Минимум привязки больше максимума'
    if (b.mode === 'expr') {
      try {
        evalBindingExpr(b.expr ?? '', { ...testVars, val: testVars[b.paramKey] })
      } catch (e) {
        return `Ошибка в формуле (${b.paramKey}): ${e instanceof Error ? e.message : String(e)}`
      }
    }
  }
  return null
}

export function parseCustomObjectJson(json: string): CustomObjectDef {
  const parsed = JSON.parse(json) as CustomObjectDef
  if (!validCustomObjectDef(parsed)) throw Error('Файл объекта повреждён или имеет неверный формат')
  const error = validateCustomObjectDefDetailed(parsed)
  if (error) throw Error(error)
  return { ...parsed, star: false }
}

export function exportCustomObjectJson(def: CustomObjectDef): string {
  return JSON.stringify(def, null, 2)
}

// ── Starters & Selection Extractor ───────────────────────────────────────────
export function createEmptyCustomObjectDef(name = 'Новый объект'): CustomObjectDef {
  return {
    id: uid(),
    name,
    shortDesc: 'Пользовательский узел',
    defaultColor: '#ffbe18',
    date: Date.now(),
    items: [],
    parts: [],
    paramDefs: [],
    bindings: [],
    snapPoints: [{ id: uid(), label: 'Центр', pos: [0, 0, 0] }],
    autoJoints: true,
  }
}

export function createSampleSuspensionDef(): CustomObjectDef {
  const idLower = 'lower_arm'
  const idUpper = 'upper_arm'
  const idShock = 'shock'
  const idWheel = 'wheel'
  const idBrake = 'brake'
  const idSnapLower = 'snap_lower'
  const idSnapUpper = 'snap_upper'
  const idSnapWheel = 'snap_wheel'

  return {
    id: uid(),
    name: 'Передняя подвеска (А-рычаг)',
    shortDesc: 'Два А-рычага, стойка, колесо, тормоз с настраиваемой геометрией',
    defaultColor: '#ffbe18',
    date: Date.now(),
    items: [
      {
        id: idLower,
        name: 'Нижний рычаг',
        type: 'a_arm',
        pos: [0, 0, 0],
        rot: [0, 0, 0],
        params: {
          mode: 0,
          reach: 290,
          upperReach: 255,
          armSpacing: 125,
          pivotWidth: 260,
          tubeDiameter: 25,
          shockOffset: 165,
          withHub: 1,
          hubLength: 55,
          side: 0,
          frameMounts: 2,
          mountDepth: 28,
        },
        color: 'accent',
      },
      {
        id: idUpper,
        name: 'Верхний рычаг',
        type: 'a_arm',
        pos: [0, 0, 125],
        rot: [0, 0, 0],
        params: {
          mode: 1,
          reach: 255,
          upperReach: 255,
          armSpacing: 125,
          pivotWidth: 220,
          tubeDiameter: 22,
          shockOffset: 0,
          withHub: 0,
          hubLength: 55,
          side: 0,
          frameMounts: 2,
          mountDepth: 28,
        },
        color: 'accent',
      },
      {
        id: idShock,
        name: 'Амортизатор',
        type: 'shock',
        pos: [0, 150, 158],
        rot: [-22, 0, 0],
        params: {
          length: 310,
          springDiameter: 64,
          wireDiameter: 8,
          coils: 9,
          bodyDiameter: 40,
          rodDiameter: 14,
          eyeDiameter: 26,
          eyeWidth: 24,
          mounts: 3,
        },
        color: '#f2543e',
      },
      {
        id: idBrake,
        name: 'Тормозной диск и суппорт',
        type: 'brake',
        pos: [0, 312, 42],
        rot: [0, 0, 0],
        params: {
          discDiameter: 185,
          discThickness: 5,
          boreDiameter: 55,
          caliperSize: 66,
          caliperAngle: 145,
        },
        color: '#57627a',
      },
      {
        id: idWheel,
        name: 'Колесо',
        type: 'wheel',
        pos: [0, 365, 42],
        rot: [0, 0, 0],
        params: {
          diameter: 410,
          width: 175,
          rimDiameter: 190,
          hubDiameter: 95,
          offset: 10,
          bolts: 4,
        },
        color: '#c7d0de',
      },
    ],
    parts: [],
    paramDefs: [
      {
        key: 'reach',
        label: 'Вылет рычага (колея)',
        kind: 'number',
        unit: 'мм',
        defaultValue: 290,
        min: 180,
        max: 450,
        step: 5,
        hint: 'Меняет вылет обоих рычагов, сдвигает тормоз, колесо и стойку',
      },
      {
        key: 'tubeDiameter',
        label: 'Диаметр труб рычагов',
        kind: 'number',
        unit: 'мм',
        defaultValue: 25,
        min: 14,
        max: 40,
        step: 1,
      },
      {
        key: 'shockLength',
        label: 'Длина амортизатора',
        kind: 'number',
        unit: 'мм',
        defaultValue: 310,
        min: 200,
        max: 480,
        step: 5,
      },
      {
        key: 'hasWheel',
        label: 'Колесо и тормоз',
        kind: 'toggle',
        defaultValue: 1,
        min: 0,
        max: 1,
        step: 1,
        integer: true,
        hint: 'Включает или скрывает колесо и тормозной узел',
      },
      {
        key: 'hasMounts',
        label: 'Кронштейны к раме',
        kind: 'toggle',
        defaultValue: 1,
        min: 0,
        max: 1,
        step: 1,
        integer: true,
        hint: 'Приварные П-кронштейны на осях рычагов',
      },
    ],
    bindings: [
      { id: uid(), paramKey: 'reach', targetKind: 'item', targetId: idLower, targetProp: 'param:reach', mode: 'set', scale: 1 },
      { id: uid(), paramKey: 'reach', targetKind: 'item', targetId: idUpper, targetProp: 'param:reach', mode: 'set', scale: 0.88 },
      { id: uid(), paramKey: 'reach', targetKind: 'item', targetId: idWheel, targetProp: 'posY', mode: 'delta', scale: 1 },
      { id: uid(), paramKey: 'reach', targetKind: 'item', targetId: idBrake, targetProp: 'posY', mode: 'delta', scale: 1 },
      { id: uid(), paramKey: 'reach', targetKind: 'item', targetId: idShock, targetProp: 'posY', mode: 'delta', scale: 0.52 },
      { id: uid(), paramKey: 'reach', targetKind: 'snapPoint', targetId: idSnapWheel, targetProp: 'posY', mode: 'delta', scale: 1 },
      { id: uid(), paramKey: 'tubeDiameter', targetKind: 'item', targetId: idLower, targetProp: 'param:tubeDiameter', mode: 'set', scale: 1 },
      { id: uid(), paramKey: 'tubeDiameter', targetKind: 'item', targetId: idUpper, targetProp: 'param:tubeDiameter', mode: 'set', scale: 0.88 },
      { id: uid(), paramKey: 'shockLength', targetKind: 'item', targetId: idShock, targetProp: 'param:length', mode: 'set', scale: 1 },
      { id: uid(), paramKey: 'hasWheel', targetKind: 'item', targetId: idWheel, targetProp: 'visible', mode: 'set', visibleMode: 'truthy' },
      { id: uid(), paramKey: 'hasWheel', targetKind: 'item', targetId: idBrake, targetProp: 'visible', mode: 'set', visibleMode: 'truthy' },
      { id: uid(), paramKey: 'hasWheel', targetKind: 'snapPoint', targetId: idSnapWheel, targetProp: 'visible' },
      { id: uid(), paramKey: 'hasMounts', targetKind: 'item', targetId: idLower, targetProp: 'param:frameMounts', mode: 'set', scale: 2 },
      { id: uid(), paramKey: 'hasMounts', targetKind: 'item', targetId: idUpper, targetProp: 'param:frameMounts', mode: 'set', scale: 2 },
    ],
    snapPoints: [
      { id: idSnapLower, label: 'Крепление низ', pos: [0, 0, 0] },
      { id: idSnapUpper, label: 'Крепление верх', pos: [0, 0, 125] },
      { id: idSnapWheel, label: 'Ось колеса', pos: [0, 365, 42] },
    ],
    autoJoints: true,
  }
}

export function createCustomObjectFromSelection(
  name: string,
  parts: Part[],
  objects: SceneObject[],
  source?: Pick<Project, 'groups' | 'joints' | 'pins' | 'links'>,
): CustomObjectDef {
  const box = new T.Box3()
  for (const part of parts) for (const point of part.pts) box.expandByPoint(vec(point))
  for (const object of objects) box.expandByPoint(vec(object.pos))
  const offset = box.getCenter(new T.Vector3()).negate()
  const partIds = new Set(parts.map((part) => part.id))
  const objectIds = new Set(objects.map((object) => object.id))
  const localMirror = (mirror: Part['mirror'], ids: Set<string>) => mirror && ids.has(mirror.peer)
    ? { ...mirror, origin: vec(mirror.origin).add(offset).toArray() }
    : undefined
  const localParts = transform(parts, partIds, offset).map((part) => ({
    ...part,
    mirror: localMirror(part.mirror, partIds),
  }))
  const localItems: CustomSubObject[] = objects.flatMap(({ type, category: _category, ...item }) =>
    type === 'custom' ? [] : [{
      ...item,
      type,
      pos: vec(item.pos).add(offset).toArray(),
      mirror: localMirror(item.mirror, objectIds),
    }],
  )
  const groups = new Set([...localParts, ...localItems].map((item) => item.group))
  const localObjects = localItems.map((item) => objectInScene(item, '#ffbe18'))
  return {
    ...createEmptyCustomObjectDef(name),
    shortDesc: `Из выделения (${localParts.length + localItems.length} эл.)`,
    defaultColor: localItems[0]?.color ?? localParts[0]?.color ?? '#ffbe18',
    parts: localParts,
    items: localItems,
    groups: Object.fromEntries(Object.entries(source?.groups ?? {}).filter(([id]) => groups.has(id))),
    joints: source?.joints?.map((rule) => rule.ids ? { ...rule, ids: rule.ids.filter((id) => partIds.has(id)) } : rule)
      .filter((rule) => !rule.ids || rule.ids.length >= (rule.caps ? 1 : 2)),
    pins: sanitizePins(localParts, source?.pins),
    links: sanitizeObjectLinks(localObjects, localParts, source?.links),
  }
}
