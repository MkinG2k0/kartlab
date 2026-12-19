import { syncAll, uid, type Project } from '@/entities/project'
import {
  cornerChamferInfo,
  cornerFilletInfo,
  cornerTipCutInfo,
  type CornerChamferInfo,
  type CornerFilletInfo,
  type CornerMode,
  type CornerTipCutInfo,
} from '@/entities/project/geometry'
import {
  buildCornerProject,
  buildRestoredCornerProject,
  type CornerEdit,
  type FilletTarget,
} from '@/features/edit-project'

export type FilletDraft = CornerEdit & {
  base: Project
  peerName?: string
  isEditingExisting?: boolean
  cornerDeg: number
  filletInfo: CornerFilletInfo
  chamferInfo: CornerChamferInfo | null
  cutInfo: CornerTipCutInfo | null
  prevSel: Set<string>
  prevNode: number
}

type Context = {
  p: Project
  committedProject: Project
  sel: Set<string>
  active: number
  filletDraft: FilletDraft | null
  setFilletDraft: (draft: FilletDraft) => void
  preview: (project: Project) => void
  applyPreview: (change?: Partial<Project>) => void
  discardPreview: () => void
  commit: (change: Partial<Project>) => void
  select: (ids: Set<string>) => void
  setNode: (index: number) => void
  selectNodeTarget: () => void
  message: (text: string) => void
}

export function createCornerPreviewCommands({
  p,
  committedProject,
  sel,
  active,
  filletDraft,
  setFilletDraft,
  preview,
  applyPreview,
  discardPreview,
  commit,
  select,
  setNode,
  selectNodeTarget,
  message,
}: Context) {
  function startFillet(target: FilletTarget, initialMode: CornerMode = 'fillet') {
    const canFillet = target.info.maxRadius >= target.info.minRadius
    const canChamfer = Boolean(
      target.chamferInfo && target.chamferInfo.maxSetback >= target.chamferInfo.minSetback,
    )
    const canCut = Boolean(target.cutInfo && target.cutInfo.maxDepth >= target.cutInfo.minDepth)
    if (initialMode === 'fillet' && !canFillet) {
      message('Стороны угла слишком короткие для скругления')
      return
    }
    if (initialMode === 'chamfer' && !canChamfer) {
      message('Стороны угла слишком короткие для фаски')
      return
    }
    if (initialMode === 'cut' && !canCut) {
      message('Недостаточно длины для обрезки выступа')
      return
    }
    let cleanBase = p
    let cornerId: string = uid()
    let isEditingExisting = false
    if (!target.peerId) {
      const existing = p.parts
        .find((x) => x.id === target.partId)
        ?.corners?.find((c) => target.nodeIndex >= c.start && target.nodeIndex < c.start + c.count)
      if (existing) {
        const res = buildRestoredCornerProject(p, target.partId, existing.id)
        if (res) {
          cleanBase = res.cleanProject
          cornerId = existing.id
          isEditingExisting = true
        }
      }
    }
    const draft: FilletDraft = {
      base: p,
      cleanBase,
      partId: target.partId,
      peerId: target.peerId,
      peerName: target.peerName,
      atPoint: target.atPoint,
      nodeIndex: target.nodeIndex,
      cornerId,
      isEditingExisting,
      mode: initialMode,
      radius: target.info.defaultRadius,
      setback: target.chamferInfo?.defaultSetback ?? 10,
      cutDepth: target.cutInfo?.currentDepth ?? target.cutInfo?.defaultDepth ?? 10,
      cutCap: Boolean(target.cutInfo?.currentCap),
      cornerDeg: target.info.cornerDeg,
      filletInfo: target.info,
      chamferInfo: target.chamferInfo,
      cutInfo: target.cutInfo,
      prevSel: new Set(sel),
      prevNode: active,
    }
    const next = buildCornerProject(draft)
    if (!next) {
      message('Не удалось обработать угол с текущими параметрами')
      return
    }
    preview(next)
    setFilletDraft(draft)
    select(new Set([draft.partId]))
    selectNodeTarget()
    setNode(draft.nodeIndex)
  }
  function editExistingCorner(partId: string, cornerId: string) {
    if (filletDraft?.cornerId === cornerId) return
    const base = committedProject
    const res = buildRestoredCornerProject(base, partId, cornerId)
    if (!res) return
    const info = cornerFilletInfo(res.part, res.nodeIndex)
    if (!info) return
    const chamferInfo = cornerChamferInfo(res.part, res.nodeIndex)
    const cutInfo = res.part.route ? null : cornerTipCutInfo(res.part, res.nodeIndex)
    const c = res.corner
    const draft: FilletDraft = {
      base,
      cleanBase: res.cleanProject,
      partId,
      nodeIndex: res.nodeIndex,
      cornerId: c.id,
      isEditingExisting: true,
      mode: c.mode,
      radius: c.mode === 'fillet' ? c.value : info.defaultRadius,
      setback: c.mode === 'chamfer' ? c.value : (chamferInfo?.defaultSetback ?? 10),
      cutDepth: c.mode === 'cut' ? c.value : (cutInfo?.defaultDepth ?? 10),
      cutCap: c.mode === 'cut' ? Boolean(c.cap) : false,
      cornerDeg: info.cornerDeg,
      filletInfo: info,
      chamferInfo,
      cutInfo,
      prevSel: new Set(sel),
      prevNode: active,
    }
    const next = buildCornerProject(draft)
    if (!next) {
      message('Не удалось открыть обработку угла')
      return
    }
    preview(next)
    setFilletDraft(draft)
    select(new Set([partId]))
    selectNodeTarget()
    setNode(res.nodeIndex)
  }
  function restoreExistingCorner(partId: string, cornerId: string) {
    const src = filletDraft ? filletDraft.base : p
    const res = buildRestoredCornerProject(src, partId, cornerId)
    if (!res) return
    const change = {
      parts: res.cleanProject.parts,
      pins: res.cleanProject.pins,
    }
    if (filletDraft) applyPreview(change)
    else commit(change)
    select(new Set([partId]))
    selectNodeTarget()
    setNode(res.nodeIndex)
  }
  function updateCornerDraft(
    patchDraft: Partial<Pick<FilletDraft, 'mode' | 'radius' | 'setback' | 'cutDepth' | 'cutCap'>>,
  ) {
    if (!filletDraft) return
    const candidate: FilletDraft = { ...filletDraft, ...patchDraft }
    if (candidate.mode === 'fillet') {
      if (!Number.isFinite(candidate.radius)) return
      candidate.radius = Math.max(
        candidate.filletInfo.minRadius,
        Math.min(candidate.filletInfo.maxRadius, candidate.radius),
      )
    } else if (candidate.mode === 'chamfer') {
      if (!candidate.chamferInfo || !Number.isFinite(candidate.setback)) return
      candidate.setback = Math.max(
        candidate.chamferInfo.minSetback,
        Math.min(candidate.chamferInfo.maxSetback, candidate.setback),
      )
    } else {
      if (!candidate.cutInfo || !Number.isFinite(candidate.cutDepth)) return
      candidate.cutDepth = Math.max(
        candidate.cutInfo.minDepth,
        Math.min(candidate.cutInfo.maxDepth, candidate.cutDepth),
      )
    }
    const next = buildCornerProject(candidate)
    if (!next) {
      message('Параметр угла вне допустимого диапазона')
      return
    }
    preview(next)
    setFilletDraft(candidate)
  }
  function clearCornerCut(target: FilletTarget) {
    if (target.peerId) return
    const part = p.parts.find((x) => x.id === target.partId)
    if (!part?.knots?.[target.nodeIndex]?.cut) return
    const nextKnots = part.knots.map((k, i) => {
      if (i !== target.nodeIndex) return k
      const { cut: _removed, ...rest } = k
      return rest
    })
    commit({
      parts: syncAll(
        p.parts.map((x) => (x.id === part.id ? { ...part, knots: nextKnots } : x)),
        p.parts,
        p.pins,
        new Set([part.id]),
      ),
    })
  }
  function applyFillet() {
    if (!filletDraft) return
    applyPreview()
  }
  function cancelFillet(restoreSelection = true) {
    if (!filletDraft) return
    const draft = filletDraft
    discardPreview()
    if (restoreSelection) {
      select(draft.prevSel)
      setNode(draft.prevNode)
    }
  }
  return {
    startFillet,
    editExistingCorner,
    restoreExistingCorner,
    updateCornerDraft,
    clearCornerCut,
    applyFillet,
    cancelFillet,
  }
}
