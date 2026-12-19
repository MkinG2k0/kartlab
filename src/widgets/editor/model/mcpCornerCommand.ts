import {
  anchorIndices,
  syncAll,
  uid,
  type ObjectLinkNode,
  type Part,
  type Project,
} from '@/entities/project'
import {
  cornerChamferInfo,
  cornerFilletInfo,
  cornerTipCutInfo,
  near,
  prepareCornerJoin,
  type CornerMode,
} from '@/entities/project/geometry'
import {
  buildCornerProject,
  buildRestoredCornerProject,
} from '@/features/edit-project'
import type { McpEditorApi } from './mcpEditorApi'

function withRemappedCornerLinks(
  previous: Project,
  next: Project,
  part: Part,
  peerId: string | undefined,
  linkError: string,
): Project {
  const remap = (n: ObjectLinkNode): ObjectLinkNode => {
    if (
      n.kind !== 'part' ||
      (n.id !== part.id && n.id !== (peerId ?? part.mirror?.peer))
    )
      return n
    const id = n.id === peerId ? part.id : n.id
    if (n.node === 'mid') return { ...n, id }
    const before = previous.parts.find((t) => t.id === n.id)!.pts[
      Number(n.node)
    ]
    const after = next.parts.find((t) => t.id === id)!
    const index = anchorIndices(after).find((i) => near(after.pts[i], before))
    if (index === undefined) throw Error(linkError)
    return { ...n, id, node: index }
  }
  return {
    ...next,
    links: previous.links?.map((l) => ({ ...l, a: remap(l.a), b: remap(l.b) })),
  }
}

/** Geometry command; the caller owns the preview guard and persistence boundary. */
export function createMcpCornerCommand(
  p: Project,
  assertNoPreview: () => void,
  commit: (change: Partial<Project>) => void,
): McpEditorApi['fillet'] {
  return (part, nodeIndex, peerId, radius, opts) => {
    if (
      radius !== undefined ||
      opts?.depth !== undefined ||
      opts?.distance !== undefined ||
      opts?.clear
    )
      assertNoPreview()
    const mode: CornerMode = opts?.mode ?? 'fillet'
    const atPoint = part.pts[nodeIndex]
    const peer = peerId
      ? p.parts.find((t) => t.id === peerId && t.id !== part.id)
      : undefined
    if (!atPoint || (peerId && !peer))
      throw Error('Узел или вторая деталь не найдены')
    const join = peer ? prepareCornerJoin(part, peer, atPoint) : null
    const existingCorner = !peer
      ? part.corners?.find(
          (c) => nodeIndex >= c.start && nodeIndex < c.start + c.count,
        )
      : undefined
    const restored = existingCorner
      ? buildRestoredCornerProject(p, part.id, existingCorner.id)
      : null
    const cleanBase = restored ? restored.cleanProject : p
    const refPart = peer ? join?.joined : restored ? restored.part : part
    const refIdx = join?.nodeIndex ?? restored?.nodeIndex ?? nodeIndex
    const cornerId = existingCorner?.id ?? uid()
    if (peer && !refPart)
      throw Error(
        'Нужен внутренний угол или общий конец двух труб одинакового профиля',
      )

    if (mode === 'cut') {
      if (refPart!.route)
        throw Error('Обрезка выступа доступна только для труб')
      if (opts?.clear) {
        if (!part.knots?.[nodeIndex]?.cut)
          return { applied: false, mode: 'cut', id: part.id, cleared: false }
        const nextKnots = part.knots.map((k, i) => {
          if (i !== nodeIndex) return k
          const { cut: _c, ...rest } = k
          return rest
        })
        const nextCorners = part.corners?.filter(
          (c) => !(c.mode === 'cut' && c.start === nodeIndex),
        )
        const mapped = p.parts.map((x) =>
          x.id === part.id
            ? {
                ...part,
                knots: nextKnots,
                corners: nextCorners?.length ? nextCorners : undefined,
              }
            : x,
        )
        const nextParts = syncAll(mapped, p.parts, p.pins, new Set([part.id]))
        commit({ parts: nextParts })
        return { applied: true, mode: 'cut', id: part.id, cleared: true }
      }
      const info = cornerTipCutInfo(refPart!, refIdx)
      if (!info)
        throw Error(
          'Нужен внутренний угол или общий конец двух труб одинакового профиля',
        )
      const depth = opts?.depth ?? opts?.distance ?? radius
      if (depth === undefined) return { ...info, mode: 'cut', applied: false }
      if (depth < info.minDepth || depth > info.maxDepth)
        throw Error('Глубина обрезки вне допустимого диапазона')
      const cap = Boolean(opts?.cap)
      const next = buildCornerProject({
        cleanBase,
        partId: part.id,
        nodeIndex: refIdx,
        peerId,
        atPoint,
        cornerId,
        mode: 'cut',
        radius: 0,
        setback: 0,
        cutDepth: depth,
        cutCap: cap,
      })
      if (!next) throw Error('Не удалось обрезать выступ угла')
      commit(
        withRemappedCornerLinks(p, next, part, peerId, 'Сначала отвяжите узел'),
      )
      return { ...info, mode: 'cut', applied: true, id: part.id, depth, cap }
    }

    if (mode === 'chamfer') {
      const info = cornerChamferInfo(refPart!, refIdx)
      if (!info)
        throw Error(
          'Нужен внутренний угол или общий конец двух труб одинакового профиля',
        )
      const distance = opts?.distance ?? radius
      if (distance === undefined)
        return { ...info, mode: 'chamfer', applied: false }
      if (distance < info.minSetback || distance > info.maxSetback)
        throw Error('Отступ фаски вне допустимого диапазона')
      const next = buildCornerProject({
        cleanBase,
        partId: part.id,
        nodeIndex: refIdx,
        peerId,
        atPoint,
        cornerId,
        mode: 'chamfer',
        radius: 0,
        setback: distance,
        cutDepth: 0,
        cutCap: false,
      })
      if (!next) throw Error('Не удалось выполнить фаску угла')
      commit(
        withRemappedCornerLinks(
          p,
          next,
          part,
          peerId,
          'Сначала отвяжите узел фаски',
        ),
      )
      return { ...info, mode: 'chamfer', applied: true, id: part.id, distance }
    }

    const info = peer ? join?.info : cornerFilletInfo(refPart!, refIdx)
    if (!info)
      throw Error(
        'Нужен внутренний угол или общий конец двух труб одинакового профиля',
      )
    if (radius === undefined) return { ...info, applied: false }
    if (radius < info.minRadius || radius > info.maxRadius)
      throw Error('Радиус вне допустимого диапазона')
    const next = buildCornerProject({
      cleanBase,
      partId: part.id,
      nodeIndex: refIdx,
      peerId,
      atPoint,
      cornerId,
      mode: 'fillet',
      radius,
      setback: 0,
      cutDepth: 0,
      cutCap: false,
    })
    if (!next) throw Error('Не удалось скруглить угол')
    commit(
      withRemappedCornerLinks(
        p,
        next,
        part,
        peerId,
        'Сначала отвяжите узел скругления',
      ),
    )
    return { ...info, applied: true, id: part.id, radius }
  }
}
