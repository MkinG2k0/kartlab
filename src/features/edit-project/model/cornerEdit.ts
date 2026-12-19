import {
  anchorIndices,
  sanitizePins,
  syncAll,
  validPart,
  type Coord,
  type Part,
  type PinGroup,
  type Project,
} from '@/entities/project'
import {
  chamferCorner,
  cutCornerTip,
  filletCorner,
  near,
  prepareCornerJoin,
  restoreCornerOnPart,
  sanitizeObjectSourceParts,
  type CornerMode,
} from '@/entities/project/geometry'

export type CornerEdit = {
  cleanBase: Project
  partId: string
  nodeIndex: number
  cornerId: string
  mode: CornerMode
  radius: number
  setback: number
  cutDepth: number
  cutCap: boolean
  peerId?: string
  atPoint?: Coord
}

export function buildCornerProject(draft: CornerEdit): Project | null {
  try {
    const base = draft.cleanBase
    let nextParts: Part[]
    let nextPins: PinGroup[] | undefined = base.pins

    const applyCornerOp = (part: Part, idx: number) => {
      if (draft.mode === 'chamfer') {
        const r = chamferCorner(part, idx, draft.setback, draft.cornerId)
        return { path: r.path, up: r.up, addedNodes: r.addedNodes, corners: r.corners, removedNode: true }
      }
      if (draft.mode === 'cut') {
        const r = cutCornerTip(part, idx, draft.cutDepth, draft.cutCap, draft.cornerId)
        return { path: r.path, up: undefined, addedNodes: 0, corners: r.corners, removedNode: false }
      }
      const r = filletCorner(part, idx, draft.radius, draft.cornerId)
      return { path: r.path, up: r.up, addedNodes: r.addedNodes, corners: r.corners, removedNode: true }
    }

    if (draft.peerId) {
      const a = base.parts.find((x) => x.id === draft.partId)
      const b = base.parts.find((x) => x.id === draft.peerId)
      if (!a || !b) return null
      const joinHit = prepareCornerJoin(a, b, draft.atPoint)
      if (!joinHit) return null
      const res = applyCornerOp(joinHit.joined, joinHit.nodeIndex)
      const combined: Part = {
        ...a,
        ...res.path,
        corners: res.corners,
        ...(res.up ? { up: res.up } : {}),
        mirror: undefined,
      }
      const removedMirror = new Set([a.id, b.id])
      nextParts = base.parts
        .filter((x) => x.id !== b.id)
        .map((x) => {
          if (x.id === a.id) return combined
          return x.mirror && removedMirror.has(x.mirror.peer) ? { ...x, mirror: undefined } : x
        })
      if (base.pins?.length) {
        const combinedAnchors = anchorIndices(combined)
        const remapped = base.pins.map((g) => ({
          ...g,
          nodes: g.nodes.flatMap((n) => {
            if (n.part !== a.id && n.part !== b.id) return [n]
            const origPart = n.part === a.id ? a : b
            const origCoord = origPart.pts[n.index]
            if (!origCoord) return []
            const idx = combinedAnchors.find((k) => near(combined.pts[k], origCoord))
            return idx !== undefined ? [{ part: combined.id, index: idx }] : []
          }),
        }))
        const cleaned = sanitizePins(nextParts, remapped)
        nextPins = cleaned.length ? cleaned : undefined
      }
    } else {
      const target = base.parts.find((x) => x.id === draft.partId)
      if (!target) return null
      const res = applyCornerOp(target, draft.nodeIndex)
      const updatedPart: Part = {
        ...target,
        ...res.path,
        corners: res.corners,
        ...(res.up ? { up: res.up } : {}),
      }
      const peerId = target.mirror?.peer
      const shiftedPins = base.pins?.map((g) => ({
        ...g,
        nodes: g.nodes.flatMap((n) => {
          if (n.part !== target.id && n.part !== peerId) return [n]
          if (n.index === draft.nodeIndex) return res.removedNode ? [] : [n]
          if (n.index > draft.nodeIndex) return [{ ...n, index: n.index + res.addedNodes }]
          return [n]
        }),
      }))
      const mapped = base.parts.map((x) => (x.id === target.id ? updatedPart : x))
      nextParts = syncAll(mapped, base.parts, shiftedPins, new Set([target.id]))
      const cleaned = sanitizePins(nextParts, shiftedPins)
      nextPins = cleaned.length ? cleaned : undefined
    }

    if (!nextParts.every(validPart)) return null
    const alive = new Set(nextParts.map((x) => x.id))
    const nextJoints = base.joints?.length
      ? base.joints
          .map((r) => (r.ids ? { ...r, ids: r.ids.filter((id) => alive.has(id)) } : r))
          .filter((r) => !r.ids || r.ids.length >= (r.caps ? 1 : 2))
      : base.joints
    const nextGroups = Object.fromEntries(
      Object.entries(base.groups).filter(
        ([id]) => nextParts.some((t) => t.group === id) || (base.objects ?? []).some((o) => o.group === id),
      ),
    )
    const remap = draft.peerId ? new Map<string, string>([[draft.peerId, draft.partId]]) : undefined
    const nextObjects = base.objects
      ? sanitizeObjectSourceParts(base.objects, nextParts, remap)
      : base.objects
    return {
      ...base,
      parts: nextParts,
      objects: nextObjects,
      pins: nextPins,
      joints: nextJoints,
      groups: nextGroups,
    }
  } catch {
    return null
  }
}
export function buildRestoredCornerProject(srcProject: Project, partId: string, cornerId: string) {
  const part = srcProject.parts.find((x) => x.id === partId)
  if (!part) return null
  const restored = restoreCornerOnPart(part, cornerId)
  if (!restored) return null
  const c = restored.corner
  const peerId = part.mirror?.peer
  const shiftedPins = srcProject.pins?.map((g) => ({
    ...g,
    nodes: g.nodes.flatMap((n) => {
      if (n.part !== part.id && n.part !== peerId) return [n]
      if (n.index >= c.start && n.index < c.start + c.count) return c.mode === 'cut' ? [n] : []
      if (n.index >= c.start + c.count) return [{ ...n, index: n.index - restored.removedNodes }]
      return [n]
    }),
  }))
  const mapped = srcProject.parts.map((x) => (x.id === part.id ? restored.part : x))
  const nextParts = syncAll(mapped, srcProject.parts, shiftedPins, new Set([part.id]))
  const cleaned = sanitizePins(nextParts, shiftedPins)
  const cleanProject: Project = {
    ...srcProject,
    parts: nextParts,
    pins: cleaned.length ? cleaned : undefined,
  }
  return { cleanProject, part: restored.part, nodeIndex: restored.nodeIndex, corner: c }
}
