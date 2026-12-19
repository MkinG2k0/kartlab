export {
  crossings,
  defaults,
  endDirection,
  geometryKey,
  partGeometry,
  planJoints,
} from './geometry/joints'
export type { CadResult, CutMesh, Ends, Plan, Trim } from './geometry/joints'
export {
  buildNotchCutHighlight,
  buildPieceCutHighlight,
  cutGeometry,
  fit,
  iso,
  lighting,
  member,
  release,
  tube,
} from './geometry/mesh'
export type { PieceEndCuts } from './geometry/mesh'
export {
  applyObjectNodeDrag,
  objectHasNodeHandles,
  objectNodeHandles,
  projectDeltaOntoHandle,
} from './geometry/objectHandles'
export type { ObjectNodeHandle } from './geometry/objectHandles'
export {
  chamferCorner,
  closePath,
  cornerChamferInfo,
  cornerCutPlane,
  cornerFilletInfo,
  cornerTipCutInfo,
  cutCornerTip,
  filletCorner,
  findEndpointCornerPeer,
  insertKnot,
  joinParts,
  mirrorOrSplitParts,
  mirrored,
  near,
  openPathAt,
  prepareCornerJoin,
  restoreCornerOnPart,
  reversePath,
  shiftCornersOnInsert,
  shiftCornersOnRemove,
  simplifyCollinearPath,
  smoothKnot,
  splitPathAt,
  toPath,
} from './geometry/pen'
export type {
  CornerChamferInfo,
  CornerCutPlane,
  CornerFilletInfo,
  CornerMode,
  CornerTipCutInfo,
} from './geometry/pen'
export {
  buildLongitudinalRibIntervals,
  resolveSkidPlateFrame,
  sanitizeObjectSourceParts,
} from './geometry/skidPlate'
export {
  lowerEye,
  previewPose,
  steeringTip,
  wishboneKnuckleDims,
  wishbonePose,
  wishboneStaticPose,
} from './geometry/suspension'
export type { MovingGroup } from './geometry/suspension'

export { projectContinuousMirrors } from './geometry/continuousMirrors'
export type { ContinuousMirror, ContinuousMirrorProjection } from './geometry/continuousMirrors'
