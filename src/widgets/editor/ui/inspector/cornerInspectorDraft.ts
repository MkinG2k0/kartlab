import type { CornerEdit } from '@/features/edit-project'
import type { CornerFilletInfo, CornerChamferInfo, CornerTipCutInfo } from '@/entities/project/geometry'

export type CornerInspectorDraft = Pick<
  CornerEdit,
  'partId' | 'cornerId' | 'mode' | 'radius' | 'setback' | 'cutCap' | 'cutDepth'
> & {
  peerName?: string
  isEditingExisting?: boolean
  cornerDeg: number
  filletInfo: CornerFilletInfo
  chamferInfo: CornerChamferInfo | null
  cutInfo: CornerTipCutInfo | null
}
export type CornerAdjustment = Partial<
  Pick<CornerEdit, 'mode' | 'radius' | 'setback' | 'cutDepth' | 'cutCap'>
>
