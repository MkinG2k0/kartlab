import { Quaternion, Vector3 } from 'three'
import {
  bezier,
  fmt,
  lengthOf,
  partLength,
  segments,
  sideAxes,
  spec,
  vec,
  xyz,
  type Coord,
  type Part,
  type Project,
  type RouteKind,
} from '@/entities/project'
import { endDirection, type CutMesh } from '@/entities/project/geometry'
import { cadCutContour, planarCutContour, type CutContour } from './cutContour'
import { cutPlanInputs, prepareCutPlan, DEFAULT_REPORT_CUT_MODE, type CutPlanningMode } from './cutPlanning'
import { cornerCutPlane, type CornerCutPlane } from '@/entities/project/geometry'
import { getRoutePreset, routeBendLimit, routeMinBendRadius } from '@/entities/project/catalog'

export type CutEndKind = 'square' | 'miter' | 'notch'
export type CutEnd = {
  kind: CutEndKind
  /** Angle between cut plane and tube axis (90 = straight square cut, 45 = 90-deg miter). */
  cutDeg: number
  /** Saw bevel angle off perpendicular (0 = straight square cut, 45 = 90-deg miter). */
  bevelDeg: number
  /** Length adjustment along the longest outer edge in mm (positive = miter extension, negative = T-joint trim). */
  deltaLen: number
  /** Cylinder radius of a straight round cutting envelope, including clearance. */
  saddleRadius?: number
  contour?: CutContour
  /** Name of the host/peer part if this cut is at a part-to-part joint. */
  note?: string
  /** Outward unit normal of the cut plane (pointing away from this piece end). */
  plane?: Coord
  /** Joint gap in mm applied at this end. */
  gap?: number
}
export type CutInstance = {
  pts: Coord[]
  up?: Coord
  startPlane?: Coord
  endPlane?: Coord
}
export type CutPiece = {
  index: number
  partId: string
  partName: string
  profile: string
  qty: number
  centerLength: number
  /** Axial length of the blank enclosing both cut contours. */
  cutLength: number
  /** Total material trimmed away by intersecting host tubes (mm). */
  trimmedMm: number
  curved: boolean
  pts: Coord[]
  up?: Coord
  extraPts?: Coord[][]
  extraInstances?: CutInstance[]
  start: CutEnd
  end: CutEnd
}
export type PartReport = {
  id: string
  peerId?: string
  symmetric?: boolean
  name: string
  profile: string
  groupId?: string
  group?: string
  pieces: CutPiece[]
  totalPieces: number
  totalLength: number
  trimmedMm: number
  angledCuts: number
}
export type ProfileSummary = {
  profile: string
  round: boolean
  parts: number
  pieces: number
  netMm: number
  withWasteMm: number
  bars6m: number
}
export type RouteReport = {
  id: string
  name: string
  kind: RouteKind
  kindLabel: string
  diameter: number
  lengthMm: number
  minBendRadiusMm: number | null
  limitBendRadiusMm: number
  tightBend: boolean
  fittingsCount: number
  fittingLabel: string
  group?: string
}
export type RouteSummary = {
  kind: RouteKind
  label: string
  diameter: number
  count: number
  totalMm: number
  withWasteMm: number
  fittingsCount: number
  fittingLabel: string
}
export type ProjectReport = {
  cutPlanningMode: CutPlanningMode
  parts: PartReport[]
  profiles: ProfileSummary[]
  totalParts: number
  hiddenParts: number
  totalPieces: number
  totalNetMm: number
  totalWithWasteMm: number
  totalBars6m: number
  totalAngledCuts: number
  totalTrimmedMm: number
  wastePct: number
  routes: RouteReport[]
  routeSummary: RouteSummary[]
  totalRoutes: number
  totalRoutesMm: number
  totalFittings: number
}

export function cleanPartName(name: string): string {
  return name.replace(/^(Контур · )+/, 'Контур · ').trim()
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

type SpanFrame = {
  pts: Coord[]
  tStart: Vector3
  tEnd: Vector3
  uStart: Vector3
  vStart: Vector3
  uEnd: Vector3
  vEnd: Vector3
  curved: boolean
  len: number
  startNode: number
  endNode: number
}

function buildFrames(part: Part): SpanFrame[] {
  const spans = segments(part)
  const firstDir = vec(spans[0][1]).sub(vec(spans[0][0])).normalize()
  let prev = firstDir.clone()
  const frame = sideAxes(part, prev)
  const transport = (axis: Vector3) => {
    const q = new Quaternion().setFromUnitVectors(prev, axis)
    frame.u.applyQuaternion(q).normalize()
    frame.v.applyQuaternion(q).normalize()
    prev = axis.clone()
  }
  return spans.map((pts, idx) => {
    const startNode = idx
    const endNode = (idx + 1) % part.pts.length
    if (pts.length === 2) {
      const a = vec(pts[0]),
        b = vec(pts[1])
      const axis = b.clone().sub(a).normalize()
      transport(axis)
      return {
        pts,
        tStart: axis.clone(),
        tEnd: axis.clone(),
        uStart: frame.u.clone(),
        vStart: frame.v.clone(),
        uEnd: frame.u.clone(),
        vEnd: frame.v.clone(),
        curved: false,
        len: a.distanceTo(b),
        startNode,
        endNode,
      }
    }
    const c = bezier(pts)
    const steps = 32
    const t0 = vec(pts[1]).sub(vec(pts[0])).normalize()
    transport(t0)
    const uStart = frame.u.clone(),
      vStart = frame.v.clone()
    for (let i = 1; i <= steps; i++) {
      const u = i / steps
      const t = (i === steps ? vec(pts[3]).sub(vec(pts[2])) : c.getTangent(u)).normalize()
      transport(t)
    }
    const t1 = vec(pts[3]).sub(vec(pts[2])).normalize()
    return {
      pts,
      tStart: t0,
      tEnd: t1,
      uStart,
      vStart,
      uEnd: frame.u.clone(),
      vEnd: frame.v.clone(),
      curved: true,
      len: lengthOf(pts),
      startNode,
      endNode,
    }
  })
}

/** Merge consecutive collinear straight spans so a straight tube with an extra node stays one piece. */
function mergeCollinear(frames: SpanFrame[], closed = false): SpanFrame[] {
  const out: SpanFrame[] = []
  const cosTol = Math.cos((0.5 * Math.PI) / 180)
  for (const f of frames) {
    const last = out.at(-1)
    if (last && !last.curved && !f.curved && last.tEnd.dot(f.tStart) >= cosTol) {
      last.pts = [last.pts[0], f.pts.at(-1)!]
      last.len += f.len
      last.tEnd = f.tEnd.clone()
      last.uEnd = f.uEnd.clone()
      last.vEnd = f.vEnd.clone()
      last.endNode = f.endNode
    } else {
      out.push({ ...f, pts: [...f.pts] })
    }
  }
  if (closed && out.length > 1) {
    const first = out[0],
      last = out.at(-1)!
    if (!first.curved && !last.curved && last.tEnd.dot(first.tStart) >= cosTol) {
      first.pts = [last.pts[0], first.pts.at(-1)!]
      first.len += last.len
      first.tStart = last.tStart.clone()
      first.uStart = last.uStart.clone()
      first.vStart = last.vStart.clone()
      first.startNode = last.startNode
      out.pop()
    }
  }
  return out
}

function mirrorCoord(c: Coord, axis: 0 | 1 | 2, origin: Coord): Coord {
  const out: Coord = [c[0], c[1], c[2]]
  out[axis] = 2 * origin[axis] - c[axis]
  return out
}

function mirrorDir(c: Coord, axis: 0 | 1 | 2): Coord {
  const out: Coord = [c[0], c[1], c[2]]
  out[axis] = -out[axis]
  return out
}

function sameProfile(a: Part, b: Part) {
  return a.round === b.round && a.w === b.w && a.t === b.t && (a.round || a.h === b.h)
}

function pieceMatchKey(pc: CutPiece): string {
  const endKey = (end: CutEnd) => [
    end.kind,
    Math.round(end.cutDeg * 2),
    (end.contour?.edges ?? []).map((d) => Math.round(d * 10)),
  ]
  const ends = JSON.stringify([endKey(pc.start), endKey(pc.end)])
  return `${pc.curved ? 'c' : 'l'}|${Math.round(pc.cutLength * 2)}|${ends}`
}

function groupIdenticalPieces(pieces: CutPiece[]): CutPiece[] {
  const out: CutPiece[] = []
  const byKey = new Map<string, CutPiece>()
  const toInstances = (pc: CutPiece): CutInstance[] => [
    { pts: pc.pts, up: pc.up, startPlane: pc.start.plane, endPlane: pc.end.plane },
    ...(pc.extraInstances ?? []),
  ]
  for (const pc of pieces) {
    const key = pieceMatchKey(pc)
    const existing = byKey.get(key)
    if (existing) {
      existing.qty += pc.qty
      existing.extraPts = [...(existing.extraPts ?? []), pc.pts, ...(pc.extraPts ?? [])]
      existing.extraInstances = [...(existing.extraInstances ?? []), ...toInstances(pc)]
    } else {
      const copy: CutPiece = { ...pc }
      byKey.set(key, copy)
      out.push(copy)
    }
  }
  out.forEach((pc, idx) => {
    pc.index = idx + 1
  })
  return out
}

function slabInterval(r0: number, d: number, half: number): [number, number] | null {
  if (Math.abs(d) < 1e-9) return Math.abs(r0) <= half ? [-Infinity, Infinity] : null
  const t1 = (-half - r0) / d
  const t2 = (half - r0) / d
  return t1 <= t2 ? [t1, t2] : [t2, t1]
}

function rayExitHostSpan(
  p0: Vector3,
  dir: Vector3,
  host: Part,
  sf: SpanFrame,
  gap: number,
  isInteriorStart: boolean,
  isInteriorEnd: boolean,
): number {
  const a = vec(sf.pts[0]),
    b = vec(sf.pts.at(-1)!)
  const hd = sf.curved ? b.clone().sub(a).normalize() : sf.tStart
  const len = a.distanceTo(b)
  const padStart = isInteriorStart ? Math.max(host.w, host.h) : 0.1
  const padEnd = isInteriorEnd ? Math.max(host.w, host.h) : 0.1
  const r0 = p0.clone().sub(a)

  let lo = -Infinity,
    hi = Infinity
  const zInt = slabInterval(r0.dot(hd) - (len + padEnd - padStart) / 2, dir.dot(hd), (len + padStart + padEnd) / 2)
  if (!zInt) return 0
  lo = Math.max(lo, zInt[0])
  hi = Math.min(hi, zInt[1])

  if (host.round) {
    const R = host.w / 2 + gap
    const rPerp = r0.clone().addScaledVector(hd, -r0.dot(hd))
    const dPerp = dir.clone().addScaledVector(hd, -dir.dot(hd))
    const A = dPerp.lengthSq()
    const B = 2 * rPerp.dot(dPerp)
    const C = rPerp.lengthSq() - R * R
    if (A < 1e-9) {
      if (C > 0) return 0
    } else {
      const disc = B * B - 4 * A * C
      if (disc < 0) return 0
      const sq = Math.sqrt(disc)
      lo = Math.max(lo, (-B - sq) / (2 * A))
      hi = Math.min(hi, (-B + sq) / (2 * A))
    }
  } else {
    const xInt = slabInterval(r0.dot(sf.uStart), dir.dot(sf.uStart), host.w / 2 + gap)
    const yInt = slabInterval(r0.dot(sf.vStart), dir.dot(sf.vStart), host.h / 2 + gap)
    if (!xInt || !yInt) return 0
    lo = Math.max(lo, xInt[0], yInt[0])
    hi = Math.min(hi, xInt[1], yInt[1])
  }
  if (hi < lo || hi <= 0) return 0
  // Only count intersections starting at or near the tube end (not a far-away tube).
  if (lo > Math.max(host.w, host.h) * 2) return 0
  return hi
}

function crossSectionSamples(part: Part, origin: Vector3, u: Vector3, v: Vector3): Vector3[] {
  const pts: Vector3[] = [origin.clone()]
  if (part.round) {
    const r = part.w / 2
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4
      pts.push(origin.clone().addScaledVector(u, r * Math.cos(a)).addScaledVector(v, r * Math.sin(a)))
    }
    return pts
  }
  const hw = part.w / 2,
    hh = part.h / 2
  pts.push(
    origin.clone().addScaledVector(u, hw).addScaledVector(v, hh),
    origin.clone().addScaledVector(u, -hw).addScaledVector(v, hh),
    origin.clone().addScaledVector(u, -hw).addScaledVector(v, -hh),
    origin.clone().addScaledVector(u, hw).addScaledVector(v, -hh),
    origin.clone().addScaledVector(u, hw),
    origin.clone().addScaledVector(u, -hw),
    origin.clone().addScaledVector(v, hh),
    origin.clone().addScaledVector(v, -hh),
  )
  return pts
}

function miterExtension(part: Part, n: Vector3, dirInto: Vector3, u: Vector3, v: Vector3, gapHalf = 0): number {
  const c = Math.max(0.05, Math.min(1, Math.abs(n.dot(dirInto))))
  if (part.round) {
    return ((part.w / 2) * Math.sqrt(Math.max(0, 1 - c * c)) - gapHalf) / c
  }
  return (Math.abs(u.dot(n)) * (part.w / 2) + Math.abs(v.dot(n)) * (part.h / 2) - gapHalf) / c
}

function outwardPlane(n: Vector3, dirInto: Vector3): Coord {
  const out = n.clone().normalize()
  if (out.dot(dirInto) > 0) out.negate()
  return xyz(out)
}

function makeMiterCut(
  part: Part,
  n: Vector3,
  dirInto: Vector3,
  u: Vector3,
  v: Vector3,
  gap = 0,
  note?: string,
  tipCut?: CornerCutPlane | null,
): CutEnd {
  const contour = planarCutContour(part, { origin: new Vector3(), inward: dirInto, u, v }, n, gap, tipCut ?? undefined)
  const c = clamp(Math.abs((contour?.normal ?? n).dot(dirInto)), 0, 1)
  const bevelDeg = (Math.acos(c) * 180) / Math.PI
  let deltaLen = miterExtension(part, n, dirInto, u, v, gap / 2)
  if (tipCut) {
    const mDir = n.clone().normalize()
    const mDenom = mDir.dot(dirInto)
    const cDenom = tipCut.normal.dot(dirInto)
    if (Math.abs(mDenom) > 1e-4 && cDenom < -1e-4) {
      const samples = crossSectionSamples(part, new Vector3(), u, v)
      deltaLen = Math.max(
        ...samples.map((r) => {
          const tMiter = r.dot(mDir) / mDenom
          const tCut = (r.dot(tipCut.normal) - tipCut.offset) / cDenom
          return Math.min(tMiter, tCut)
        }),
      )
    }
  }
  const plane = outwardPlane(n, dirInto)
  if (contour) deltaLen = -contour.inset
  if (contour && !contour.normal) return { kind: 'notch', cutDeg: 0, bevelDeg: 0, deltaLen, note, plane, gap, contour }
  if (bevelDeg < 0.5) {
    return { kind: 'square', cutDeg: 90, bevelDeg: 0, deltaLen, note, plane, gap, contour }
  }
  return {
    kind: 'miter',
    cutDeg: Math.max(1, 90 - bevelDeg),
    bevelDeg,
    deltaLen,
    note,
    plane,
    gap,
    contour,
  }
}

function makeNotchCut(
  part: Part,
  origin: Vector3,
  dirInto: Vector3,
  u: Vector3,
  v: Vector3,
  cutterIds: string[],
  gap: number,
  byId: Map<string, Part>,
  allFrames: Map<string, SpanFrame[]>,
  cutEdges: number[] | undefined,
  straightLength: number,
): CutEnd {
  const samples = crossSectionSamples(part, origin, u, v)
  let bestHost: Part | undefined
  let bestMaxExit = 0

  // Per sample point, find the maximum penetration across all cutters at this end.
  const perSampleExit = samples.map(() => 0)
  for (const cid of cutterIds) {
    const host = byId.get(cid)
    const hFrames = allFrames.get(cid)
    if (!host || !hFrames?.length) continue
    hFrames.forEach((sf, idx) => {
      const intStart = host.closed || idx > 0
      const intEnd = host.closed || idx < hFrames.length - 1
      let spanMax = 0
      samples.forEach((pt, si) => {
        const ex = rayExitHostSpan(pt, dirInto, host, sf, gap, intStart, intEnd)
        if (ex > perSampleExit[si]) perSampleExit[si] = ex
        if (ex > spanMax) spanMax = ex
      })
      if (spanMax > bestMaxExit) {
        bestMaxExit = spanMax
        bestHost = host
      }
    })
  }

  // The longest remaining fiber of the tube has the MINIMUM penetration cut away.
  const minTrim = Math.min(...perSampleExit)
  const contour = cutEdges && straightLength > 0
    ? cadCutContour(part, { origin, inward: dirInto, u, v }, cutEdges, straightLength)
    : undefined
  const saddleHost = cutterIds.length === 1 ? byId.get(cutterIds[0]) : undefined
  const hostFrames = saddleHost ? allFrames.get(saddleHost.id) : undefined
  const saddleRadius = saddleHost?.round && hostFrames?.length === 1 && !hostFrames[0].curved
    ? saddleHost.w / 2 + gap
    : undefined
  const normal = contour?.normal
  const bevelDeg = normal ? Math.acos(clamp(Math.abs(dirInto.dot(normal)), 0, 1)) * 180 / Math.PI : 0
  const host = bestHost ?? saddleHost

  return {
    kind: normal ? (bevelDeg < 0.5 ? 'square' : 'miter') : 'notch',
    cutDeg: normal ? 90 - bevelDeg : 0,
    bevelDeg,
    deltaLen: -(contour?.inset ?? minTrim),
    contour,
    saddleRadius,
    note: host ? 'в ' + cleanPartName(host.name) : undefined,
  }
}

function compoundEdgeOffsets(end: CutEnd): number[] | undefined {
  const edges = end.contour?.edges
  if (end.kind === 'miter' && edges && Math.abs(edges[0] - edges[1]) >= 0.1 && Math.abs(edges[1] - edges[2]) >= 0.1)
    return edges
}

export function formatCutAngle(end: CutEnd): string {
  const cut = Math.round(end.cutDeg * 10) / 10
  const bevel = Math.round(end.bevelDeg * 10) / 10
  if (end.kind === 'notch') {
    if (end.saddleRadius !== undefined) return `Врезка в круглую трубу · R${fmt(end.saddleRadius, 1)} мм`
    return end.plane ? 'Фигурный срез' : 'Фигурная врезка'
  }
  if (compoundEdgeOffsets(end)) return `Двойной скос · ${fmt(cut, 1)}° к оси`
  if (bevel < 0.5) return '90°'
  if (Math.abs(bevel - 45) < 0.5) return '45°'
  return `${fmt(cut, 1)}° (скос ${fmt(bevel, 1)}°)`
}

export function cutEdgeSizes(piece: CutPiece, side: 'start' | 'end'): number[] | undefined {
  if (piece.curved) return
  return compoundEdgeOffsets(piece[side])?.map((d) => side === 'start' ? d : piece.cutLength - d)
}

function formatCutMarking(piece: CutPiece, side: 'start' | 'end') {
  const end = piece[side]
  const label = formatCutAngle(end)
  const edges = cutEdgeSizes(piece, side)
  return edges
    ? `${label} · рёбра 1–4 от начала: ${edges.map((size) => fmt(size, 1)).join(' / ')} мм`
    : label
}

export function buildProjectReport(
  project: Project,
  wastePct = 10,
  cuts?: Map<string, CutMesh>,
  mode: CutPlanningMode = DEFAULT_REPORT_CUT_MODE,
): ProjectReport {
  const { contextParts, outputParts, plan } = prepareCutPlan(cutPlanInputs(project, mode))
  const visible = outputParts.filter((part) => !part.route)
  const hiddenParts = project.parts.filter((part) => part.hidden && !part.route).length
  const byId = new Map(contextParts.filter((part) => !part.route).map((part) => [part.id, part]))
  const allFrames = new Map([...byId.values()].map((part) => [part.id, buildFrames(part)]))

  const partReports: PartReport[] = []
  const profileMap = new Map<string, ProfileSummary>()

  let totalPieces = 0
  let totalNetMm = 0
  let totalAngledCuts = 0
  let totalTrimmedMm = 0
  const handled = new Set<string>()
  const cosTol = Math.cos((0.5 * Math.PI) / 180)

  for (const part of visible) {
    if (handled.has(part.id)) continue
    handled.add(part.id)

    const peer =
      part.mirror && !part.closed
        ? byId.get(part.mirror.peer)
        : undefined
    const hasNotch = (id: string) => plan.ends.get(id)?.some((e) => e.cutters?.length)
    // A suggested blank can combine mirrored parts. Authored mode needs each
    // exported member's own endpoints, even when its twin has different rules.
    const pairedPeer =
      mode === 'suggested' &&
      peer && !peer.hidden && !handled.has(peer.id) && !peer.closed &&
      sameProfile(part, peer) && !hasNotch(part.id) && !hasNotch(peer.id)
        ? peer : undefined
    if (pairedPeer) handled.add(pairedPeer.id)

    const rawFrames = allFrames.get(part.id)!
    const piecesFrames = mergeCollinear(rawFrames, Boolean(part.closed))
    const endsPlan = plan.ends.get(part.id)
    const partSpans = segments(part)
    const profKey = spec(part, 3)
    const profLabel = (part.round ? 'Круг ' : 'Профиль ') + spec(part)
    const displayName = cleanPartName(part.name)
    let pieces: CutPiece[] = []

    const mirrorLink = pairedPeer ? part.mirror : undefined
    const peerFrames = pairedPeer ? mergeCollinear(allFrames.get(pairedPeer.id)!, false) : undefined
    const mergeStartAcrossSym = Boolean(
      mirrorLink &&
        peerFrames?.length &&
        !piecesFrames[0].curved &&
        !peerFrames[0].curved &&
        vec(part.pts[0]).distanceTo(vec(pairedPeer!.pts[0])) < 0.5 &&
        Math.abs(piecesFrames[0].tStart.dot(peerFrames[0].tStart)) >= cosTol,
    )
    const mergeEndAcrossSym = Boolean(
      mirrorLink &&
        peerFrames?.length &&
        !(piecesFrames.length === 1 && mergeStartAcrossSym) &&
        !piecesFrames.at(-1)!.curved &&
        !peerFrames.at(-1)!.curved &&
        vec(part.pts.at(-1)!).distanceTo(vec(pairedPeer!.pts.at(-1)!)) < 0.5 &&
        Math.abs(piecesFrames.at(-1)!.tEnd.dot(peerFrames.at(-1)!.tEnd)) >= cosTol,
    )

    for (let i = 0; i < piecesFrames.length; i++) {
      const f = piecesFrames[i]
      const originStart = vec(f.pts[0])
      const originEnd = vec(f.pts.at(-1)!)
      const dirFromStart = f.tStart.clone()
      const dirFromEnd = f.tEnd.clone().negate()

      // Start end cut
      let startCut: CutEnd
      if (i > 0 || (part.closed && piecesFrames.length > 1)) {
        const prev = piecesFrames[i > 0 ? i - 1 : piecesFrames.length - 1]
        const n = prev.tEnd.clone().add(f.tStart)
        const tipCut = part.knots ? cornerCutPlane(part, f.startNode) : null
        if (n.lengthSq() > 1e-8) {
          startCut = makeMiterCut(
            part,
            n.normalize(),
            dirFromStart,
            f.uStart,
            f.vStart,
            0,
            tipCut ? 'излом (срез)' : 'излом',
            tipCut,
          )
        } else {
          startCut = { kind: 'square', cutDeg: 90, bevelDeg: 0, deltaLen: 0 }
        }
      } else {
        const trim = endsPlan?.[0]
        if (trim?.plane) {
          startCut = makeMiterCut(
            part,
            vec(trim.plane).normalize(),
            endDirection(partSpans, 0),
            f.uStart,
            f.vStart,
            trim.gap ?? 0,
            'стык',
          )
        } else if (trim?.cutters?.length) {
          startCut = makeNotchCut(
            part,
            originStart,
            endDirection(partSpans, 0),
            f.uStart,
            f.vStart,
            trim.cutters,
            trim.gap ?? 0,
            byId,
            allFrames,
            cuts?.get(part.id)?.cutEdges,
            f.curved ? 0 : f.len,
          )
        } else {
          startCut = { kind: 'square', cutDeg: 90, bevelDeg: 0, deltaLen: 0 }
        }
      }

      // End cut
      let endCut: CutEnd
      if (i < piecesFrames.length - 1 || (part.closed && piecesFrames.length > 1)) {
        const next = piecesFrames[i < piecesFrames.length - 1 ? i + 1 : 0]
        const n = f.tEnd.clone().add(next.tStart)
        const tipCut = part.knots ? cornerCutPlane(part, f.endNode) : null
        if (n.lengthSq() > 1e-8) {
          endCut = makeMiterCut(
            part,
            n.normalize(),
            dirFromEnd,
            f.uEnd,
            f.vEnd,
            0,
            tipCut ? 'излом (срез)' : 'излом',
            tipCut,
          )
        } else {
          endCut = { kind: 'square', cutDeg: 90, bevelDeg: 0, deltaLen: 0 }
        }
      } else {
        const trim = endsPlan?.[1]
        if (trim?.plane) {
          endCut = makeMiterCut(
            part,
            vec(trim.plane).normalize(),
            endDirection(partSpans, 1),
            f.uEnd,
            f.vEnd,
            trim.gap ?? 0,
            'стык',
          )
        } else if (trim?.cutters?.length) {
          endCut = makeNotchCut(
            part,
            originEnd,
            endDirection(partSpans, 1),
            f.uEnd,
            f.vEnd,
            trim.cutters,
            trim.gap ?? 0,
            byId,
            allFrames,
            cuts?.get(part.id)?.cutEdges,
            f.curved ? 0 : f.len,
          )
        } else {
          endCut = { kind: 'square', cutDeg: 90, bevelDeg: 0, deltaLen: 0 }
        }
      }

      if (mirrorLink && i === 0 && mergeStartAcrossSym) {
        const fullCenter = f.len * 2
        const symStart = endCut.plane
          ? makeMiterCut(part, vec(mirrorDir(endCut.plane, mirrorLink.axis)), dirFromStart, f.uStart, f.vStart, endCut.gap, endCut.note)
          : { ...endCut }
        const cutLength = Math.max(1, fullCenter + symStart.deltaLen + endCut.deltaLen)
        const trimmedMm = Math.max(0, -symStart.deltaLen) + Math.max(0, -endCut.deltaLen)
        const farEnd = f.pts.at(-1)!
        pieces.push({
          index: i + 1,
          partId: part.id,
          partName: displayName,
          profile: profLabel,
          qty: 1,
          centerLength: fullCenter,
          cutLength,
          trimmedMm,
          curved: false,
          pts: [mirrorCoord(farEnd, mirrorLink.axis, mirrorLink.origin), farEnd],
          up: xyz(f.vStart),
          start: symStart,
          end: endCut,
        })
        continue
      }

      if (mirrorLink && i === piecesFrames.length - 1 && mergeEndAcrossSym) {
        const fullCenter = f.len * 2
        const symEnd = startCut.plane
          ? makeMiterCut(part, vec(mirrorDir(startCut.plane, mirrorLink.axis)), dirFromEnd, f.uEnd, f.vEnd, startCut.gap, startCut.note)
          : { ...startCut }
        const cutLength = Math.max(1, fullCenter + startCut.deltaLen + symEnd.deltaLen)
        const trimmedMm = Math.max(0, -startCut.deltaLen) + Math.max(0, -symEnd.deltaLen)
        const farStart = f.pts[0]
        pieces.push({
          index: i + 1,
          partId: part.id,
          partName: displayName,
          profile: profLabel,
          qty: 1,
          centerLength: fullCenter,
          cutLength,
          trimmedMm,
          curved: false,
          pts: [farStart, mirrorCoord(farStart, mirrorLink.axis, mirrorLink.origin)],
          up: xyz(f.vStart),
          start: startCut,
          end: symEnd,
        })
        continue
      }

      const cutLength = Math.max(1, f.len + startCut.deltaLen + endCut.deltaLen)
      const trimmedMm = Math.max(0, -startCut.deltaLen) + Math.max(0, -endCut.deltaLen)
      const qty = mirrorLink ? 2 : 1
      const mirroredPts = mirrorLink
        ? f.pts.map((pt) => mirrorCoord(pt, mirrorLink.axis, mirrorLink.origin))
        : undefined
      const extraPts = mirroredPts ? [mirroredPts] : undefined
      const extraInstances: CutInstance[] | undefined = mirroredPts
        ? [
            {
              pts: mirroredPts,
              up: mirrorDir(xyz(f.vStart), mirrorLink!.axis),
              startPlane: startCut.plane ? mirrorDir(startCut.plane, mirrorLink!.axis) : undefined,
              endPlane: endCut.plane ? mirrorDir(endCut.plane, mirrorLink!.axis) : undefined,
            },
          ]
        : undefined

      pieces.push({
        index: i + 1,
        partId: part.id,
        partName: displayName,
        profile: profLabel,
        qty,
        centerLength: f.len,
        cutLength,
        trimmedMm,
        curved: f.curved,
        pts: f.pts,
        up: xyz(f.vStart),
        extraPts,
        extraInstances,
        start: startCut,
        end: endCut,
      })
    }

    if (part.closed && pieces.length > 2) {
      pieces = groupIdenticalPieces(pieces)
    }

    const partPiecesCount = pieces.reduce((s, x) => s + x.qty, 0)
    const partTotal = pieces.reduce((s, x) => s + x.cutLength * x.qty, 0)
    const partTrimmed = pieces.reduce((s, x) => s + x.trimmedMm * x.qty, 0)
    const partAngled = pieces.reduce(
      (s, x) =>
        s +
        ((x.start.kind !== 'square' ? 1 : 0) +
          (x.end.kind !== 'square' ? 1 : 0)) *
          x.qty,
      0,
    )

    partReports.push({
      id: part.id,
      peerId: pairedPeer?.id,
      symmetric: Boolean(pairedPeer),
      name: displayName,
      profile: profLabel,
      groupId: part.group,
      group: part.group ? project.groups[part.group] : undefined,
      pieces,
      totalPieces: partPiecesCount,
      totalLength: partTotal,
      trimmedMm: partTrimmed,
      angledCuts: partAngled,
    })

    totalPieces += partPiecesCount
    totalNetMm += partTotal
    totalAngledCuts += partAngled
    totalTrimmedMm += partTrimmed

    const partCountInc = pairedPeer ? 2 : 1
    const existing = profileMap.get(profKey)
    if (existing) {
      existing.parts += partCountInc
      existing.pieces += partPiecesCount
      existing.netMm += partTotal
    } else {
      profileMap.set(profKey, {
        profile: profLabel,
        round: part.round,
        parts: partCountInc,
        pieces: partPiecesCount,
        netMm: partTotal,
        withWasteMm: 0,
        bars6m: 0,
      })
    }
  }

  const wasteMul = 1 + wastePct / 100
  const profiles = [...profileMap.values()]
    .map((x) => {
      const withWasteMm = x.netMm * wasteMul
      return {
        ...x,
        withWasteMm,
        bars6m: Math.ceil(withWasteMm / 6000),
      }
    })
    .sort((a, b) => b.netMm - a.netMm)

  const totalWithWasteMm = totalNetMm * wasteMul
  const totalBars6m = profiles.reduce((s, x) => s + x.bars6m, 0)

  const visibleRoutes = project.parts.filter((p) => !p.hidden && Boolean(p.route))
  const routeSummaryMap = new Map<string, RouteSummary>()
  const routes: RouteReport[] = visibleRoutes.map((part) => {
    const kind = part.route!
    const preset = getRoutePreset(kind)
    const lengthMm = partLength(part)
    const minBendRadiusMm = routeMinBendRadius(part)
    const limitBendRadiusMm = routeBendLimit(kind, part.w)
    const fittingsCount = part.closed ? 0 : 2
    const key = `${kind}:${part.w}`
    const existing = routeSummaryMap.get(key)
    if (existing) {
      existing.count += 1
      existing.totalMm += lengthMm
      existing.withWasteMm += lengthMm * wasteMul
      existing.fittingsCount += fittingsCount
    } else {
      routeSummaryMap.set(key, {
        kind,
        label: preset.label,
        diameter: part.w,
        count: 1,
        totalMm: lengthMm,
        withWasteMm: lengthMm * wasteMul,
        fittingsCount,
        fittingLabel: preset.fittingLabel,
      })
    }
    return {
      id: part.id,
      name: cleanPartName(part.name),
      kind,
      kindLabel: preset.label,
      diameter: part.w,
      lengthMm,
      minBendRadiusMm,
      limitBendRadiusMm,
      tightBend: minBendRadiusMm !== null && minBendRadiusMm < limitBendRadiusMm,
      fittingsCount,
      fittingLabel: preset.fittingLabel,
      group: part.group ? project.groups[part.group] : undefined,
    }
  })

  const routeSummary = [...routeSummaryMap.values()].sort((a, b) => b.totalMm - a.totalMm)
  const totalRoutesMm = routes.reduce((s, x) => s + x.lengthMm, 0)
  const totalFittings = routes.reduce((s, x) => s + x.fittingsCount, 0)

  return {
    cutPlanningMode: mode,
    parts: partReports,
    profiles,
    totalParts: visible.length,
    hiddenParts,
    totalPieces,
    totalNetMm,
    totalWithWasteMm,
    totalBars6m,
    totalAngledCuts,
    totalTrimmedMm,
    wastePct,
    routes,
    routeSummary,
    totalRoutes: routes.length,
    totalRoutesMm,
    totalFittings,
  }
}

export function reportToText(project: Project, r: ProjectReport): string {
  const lines: string[] = []
  lines.push(`ОТЧЁТ ПО МАТЕРИАЛУ И РЕЗКЕ — ${project.name}`)
  lines.push(r.cutPlanningMode === 'authored'
    ? 'Стыки: по сохранённой модели (как в STEP).'
    : 'Стыки: автопредложение по видимым деталям; может отличаться от STEP.')
  lines.push(`Всего материала (чисто): ${fmt(r.totalNetMm / 1000, 1)} м (${fmt(r.totalNetMm, 1)} мм)`)
  lines.push(`С запасом ${r.wastePct}%: ${fmt(r.totalWithWasteMm / 1000, 1)} м (~${r.totalBars6m} хлыст. по 6 м)`)
  lines.push(`Деталей: ${r.totalParts} · Отрезков (частей): ${r.totalPieces} · Угловых и фигурных резов: ${r.totalAngledCuts}`)
  lines.push('')
  lines.push('--- ПО ПРОФИЛЯМ ---')
  for (const p of r.profiles) {
    lines.push(
      `${p.profile}: ${fmt(p.netMm / 1000, 1)} м (с запасом ${fmt(p.withWasteMm / 1000, 1)} м, ${p.bars6m}×6м) — ${p.parts} дет. / ${p.pieces} ч.`,
    )
  }
  lines.push('')
  lines.push('--- КАРТА РЕЗКИ ---')
  for (const part of r.parts) {
    const grp = part.group ? ` [${part.group}]` : ''
    const sym = part.symmetric ? ' (симметрия)' : ''
    lines.push(
      `${part.name}${sym}${grp} (${part.profile}) — ${part.totalPieces} ч., итого ${fmt(part.totalLength, 1)} мм:`,
    )
    for (const pc of part.pieces) {
      const tag = pc.curved ? ' [гиб]' : ''
      const qtyTag = pc.qty > 1 ? ` ×${pc.qty} шт.` : ''
      lines.push(
        `  #${pc.index}: ${fmt(pc.cutLength, 1)} мм${qtyTag} | рез 1: ${formatCutMarking(pc, 'start')} | рез 2: ${formatCutMarking(pc, 'end')}${tag}`,
      )
    }
  }
  if (r.routes.length) {
    lines.push('')
    lines.push('--- МАГИСТРАЛИ И ПРОВОДКА ---')
    for (const s of r.routeSummary) {
      lines.push(
        `${s.label} Ø${fmt(s.diameter, 1)} мм: ${fmt(s.totalMm / 1000, 1)} м (с запасом ${fmt(s.withWasteMm / 1000, 1)} м) · ${s.count} тр. · ${s.fittingsCount}× ${s.fittingLabel}`,
      )
    }
    for (const rt of r.routes) {
      const bend =
        rt.minBendRadiusMm !== null
          ? ` | мин. радиус ${fmt(rt.minBendRadiusMm, 1)} мм${rt.tightBend ? ` (< ${fmt(rt.limitBendRadiusMm)} мм!)` : ''}`
          : ''
      lines.push(`  • ${rt.name} (${rt.kindLabel} Ø${fmt(rt.diameter, 1)} мм): ${fmt(rt.lengthMm, 1)} мм${bend}`)
    }
  }
  return lines.join('\n')
}

export function reportToCsv(r: ProjectReport): string {
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`
  const rows = [
    ['Деталь', 'Группа', 'Профиль', 'Часть', 'Кол-во (шт)', 'Длина заготовки (мм)', 'Рез 1 (начало)', 'Рез 2 (конец)', 'Тип'],
  ]
  for (const part of r.parts) {
    for (const pc of part.pieces) {
      rows.push([
        part.name,
        part.group ?? '',
        part.profile,
        String(pc.index),
        String(pc.qty),
        (Math.round(pc.cutLength * 10) / 10).toFixed(1),
        formatCutMarking(pc, 'start'),
        formatCutMarking(pc, 'end'),
        pc.curved ? 'Гиб' : 'Прямой отрезок',
      ])
    }
  }
  for (const rt of r.routes) {
    rows.push([
      rt.name,
      rt.group ?? '',
      `${rt.kindLabel} Ø${fmt(rt.diameter, 1)}`,
      '1',
      '1',
      (Math.round(rt.lengthMm * 10) / 10).toFixed(1),
      `${rt.fittingsCount}× ${rt.fittingLabel}`,
      rt.minBendRadiusMm !== null ? `R${fmt(rt.minBendRadiusMm, 1)} мм` : 'прямая',
      'Магистраль',
    ])
  }
  return '\uFEFF' + rows.map((row) => row.map(esc).join(';')).join('\r\n')
}
