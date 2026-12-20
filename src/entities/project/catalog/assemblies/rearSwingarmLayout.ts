import type { Coord } from '../../model/model'
import { pivotBushingMetrics } from './pivotBushing'

export function rearSwingarmBushingSpacing(p: Record<string, number>) {
  // The sleeve, ears and fasteners share the same centre spacing on both sides.
  const hardwareExtra = p.frameMounts >= 1 ? 52 : 10
  const minSpan = Math.max(p.bushingLength / 0.45, p.bushingLength + hardwareExtra)
  const maxInset = Math.max(0, (p.pivotSpan - minSpan) / 2)
  return { hardwareExtra, minSpan, maxInset }
}

export function rearSwingarmLayout(p: Record<string, number>) {
  const m = pivotBushingMetrics(p.bushingDiameter, p.bushingLength, p.mountDepth)
  const halfPivot = p.pivotSpan / 2
  const halfBushing = halfPivot - (p.bushingInset ?? 0)
  const separateBushingBlocks = halfBushing !== halfPivot
  const halfRear = p.rearWidth / 2
  const tubeR = p.tubeSize / 2
  const a0x = m.bushR * 0.9
  const pivotClearX = Math.max(m.flangeR, m.earHalfH) + 6
  const frontCrossX = Math.min(p.length - 64, pivotClearX + tubeR)
  const axleX = Math.max(frontCrossX + p.tubeSize + 16, Math.min(p.length, p.axleOffset ?? p.length))
  const bearR = (p.bearingDiameter ?? 52) / 2
  const bearingDrop = Math.max(0, p.bearingDrop ?? 46)
  const rearClose = Math.round(p.rearClose ?? 1)
  const rawReinfX =
    p.shockOffset > 0
      ? p.shockOffset
      : frontCrossX + Math.max(p.tubeSize * 2, (axleX - frontCrossX) * 0.42)
  const reinfCrossX = Math.max(frontCrossX + p.tubeSize + 4, Math.min(p.length - p.tubeSize - 4, rawReinfX))
  const hasReinfCross =
    reinfCrossX > frontCrossX + p.tubeSize * 0.85 && reinfCrossX < p.length - p.tubeSize * 0.85
  const bendX = Math.max(
    axleX + bearR + 14,
    p.length - Math.min(110, Math.max(0, p.length - axleX) * 0.72),
  )
  const hasTaperBumper = rearClose === 2 && bendX < p.length - p.tubeSize * 0.6
  const rearTipHalf = halfRear * 0.72

  const runX = Math.max(1, p.length - a0x)
  const pitchRad = Math.atan2(p.dropZ, runX)
  const pitchDeg = (pitchRad * 180) / Math.PI
  const cosP = Math.cos(pitchRad)
  const sinP = Math.sin(pitchRad)
  const upX = -sinP
  const upZ = cosP

  const zAtX = (x: number) => p.dropZ * Math.max(0, Math.min(1, (x - a0x) / runX))
  const baseY = (x: number) => halfPivot + (halfRear - halfPivot) * (x - a0x) / runX
  const frontAngle = Math.tan((p.frontChamferDeg ?? 0) * Math.PI / 180)
  const frontStationLimit = Math.min(axleX, ...(p.shockOffset > frontCrossX ? [p.shockOffset] : []))
  // Match the rear taper's length and inset budget; yield to the axle or shock station.
  const frontRun = frontAngle > 0
    ? Math.max(0, Math.min(110, frontStationLimit - frontCrossX,
      0.28 * baseY(frontCrossX) / frontAngle))
    : 0
  const frontBendX = frontCrossX + frontRun
  const hasFrontChamfer = frontRun > 0
  const miterFront = hasFrontChamfer || separateBushingBlocks
  const frontCrossHalfY = hasFrontChamfer
    ? baseY(frontBendX) - frontRun * frontAngle
    : baseY(frontCrossX)
  const frontTip = (side: number): Coord => [frontCrossX, side * frontCrossHalfY, zAtX(frontCrossX)]

  const bushingBlockPath = (side: number): [Coord, Coord] | undefined => {
    if (!miterFront) return
    const capY = Math.min(halfBushing, frontCrossHalfY - tubeR)
    return [[a0x, side * halfBushing, 0], [frontCrossX, side * capY, zAtX(frontCrossX)]]
  }

  const sideArmPath = (side: number): Coord[] => {
    const path: Coord[] = [miterFront ? frontTip(side) : [a0x, side * halfPivot, 0]]
    if (hasFrontChamfer) path.push([frontBendX, side * baseY(frontBendX), zAtX(frontBendX)])
    if (hasTaperBumper) path.push([bendX, side * baseY(bendX), zAtX(bendX)])
    path.push([p.length, side * (hasTaperBumper ? rearTipHalf : halfRear), p.dropZ])
    return path
  }

  const rail = sideArmPath(1)
  const beamAtX = (x: number) => {
    const i = rail.findIndex((point, index) => index > 0 && x <= point[0])
    const j = i > 0 ? i : rail.length - 1
    const a = rail[j - 1], b = rail[j]
    const t = Math.max(0, Math.min(1, (x - a[0]) / (b[0] - a[0])))
    return { y: a[1] + t * (b[1] - a[1]), z: a[2] + t * (b[2] - a[2]), a, b }
  }

  const rawExtraX = p.extraCrossOffset ?? 0
  const extraCrossX = Math.max(frontCrossX + p.tubeSize + 4, Math.min(p.length - p.tubeSize - 4, rawExtraX))
  const hasExtraCross = rawExtraX > 0 && extraCrossX > frontCrossX + p.tubeSize * 0.85 &&
    extraCrossX < p.length - p.tubeSize * 0.85 &&
    (!hasReinfCross || Math.abs(extraCrossX - reinfCrossX) >= p.tubeSize * cosP)

  const axPt = beamAtX(axleX)
  return {
    m, halfBushing, tubeR, a0x, frontCrossX, frontCrossHalfY, axleX, bearR, bearingDrop,
    rearClose, reinfCrossX, hasReinfCross, extraCrossX, hasExtraCross, miterFront,
    extraCrossPt: beamAtX(extraCrossX), sideArmPath, bushingBlockPath, pitchRad, pitchDeg,
    cosP, sinP, upX, upZ, beamAtX, axPt,
    axlePosX: axleX + sinP * bearingDrop,
    axleZ: axPt.z - cosP * bearingDrop,
  }
}
