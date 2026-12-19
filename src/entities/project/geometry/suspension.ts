import { Matrix4, Vector3 } from 'three'
import type { SceneObject } from '../model/model'

// Local transforms are preview-only. Meshes and snap points must use the same pose.
export type MovingGroup = 'lower' | 'upper' | 'upright' | 'mount'
export type Pose = Partial<Record<MovingGroup, Matrix4>>
export const previewPose = new WeakMap<SceneObject, Pose>()

export function snapGroup(label: string): MovingGroup | undefined {
  switch (label) {
    case 'Ступица 4×110':
    case 'Ось кулака':
    case 'Сошка':
    case 'Внешняя ось':
      return 'upright'
    case 'Ухо аморта':
      return 'lower'
    case 'База к раме':
      return 'mount'
  }
}

export function wishboneKnuckleDims(p: Record<string, number>): { kH: number; kDY: number } {
  const upperOffsetY = p.upperMountOffsetY ?? 0
  if ((p.knuckleHeight ?? 0) > 0) {
    return { kH: p.knuckleHeight, kDY: p.knuckleDeltaY ?? 0 }
  }
  return { kH: p.armSpacing, kDY: p.upperReach + upperOffsetY - p.reach }
}

export function steeringTip(p: Record<string, number>) {
  const sign = p.side === 1 ? -1 : 1
  const { kH, kDY } = wishboneKnuckleDims(p)
  const upperY = p.reach + kDY
  const y = p.reach * 0.64 + upperY * 0.36 + p.tubeDiameter * 0.59 + 4
  return new Vector3(68, sign * (y - 16), kH * 0.36)
}

export function lowerEye(p: Record<string, number>) {
  const r = p.tubeDiameter / 2
  const y = Math.min(Math.max(p.shockOffset, r * 1.8), p.reach - r * 1.18 * 1.4)
  return new Vector3(0, p.side === 1 ? -y : y, r * 0.82 + 18)
}

const xAxis = new Vector3(1, 0, 0)
function around(axis: Vector3, angle: number, pivot: Vector3) {
  return new Matrix4().makeTranslation(pivot)
    .multiply(new Matrix4().makeRotationAxis(axis, angle))
    .multiply(new Matrix4().makeTranslation(pivot.clone().negate()))
}

// Rotate the upright about the line through its ball joints until the tie rod
// reaches the rack. Choose the root nearest the straight-ahead position.
function steer(
  upright: Matrix4,
  low: Vector3,
  axis: Vector3,
  tip: Vector3,
  rack: Vector3,
  targetSq = tip.distanceToSquared(rack),
) {
  const v = tip.clone().applyMatrix4(upright).sub(low)
  const radial = v.clone().addScaledVector(axis, -v.dot(axis))
  const center = low.clone().add(v).sub(radial)
  const d = rack.clone().sub(center)
  const a = d.dot(radial)
  const b = d.dot(axis.clone().cross(radial))
  const radius = Math.hypot(a, b)
  if (radius < 1e-8) return
  const cos = (d.lengthSq() + radial.lengthSq() - targetSq) / (2 * radius)
  if (Math.abs(cos) > 1 + 1e-8) return false
  const phase = Math.atan2(b, a)
  const shift = Math.acos(Math.max(-1, Math.min(1, cos)))
  const angle = phase - Math.sign(phase || 1) * shift
  upright.premultiply(around(axis, angle, low))
  return true
}

export function wishbonePoseAt(
  p: Record<string, number>,
  angle: number,
  rack?: Vector3,
  tieLengthSq?: number,
): { lower: Matrix4; upper: Matrix4; upright: Matrix4 } | undefined {
  const sign = p.side === 1 ? -1 : 1
  const length = p.mode === 1 ? p.upperReach : p.reach
  const upperOffsetY = p.upperMountOffsetY ?? 0
  const { kH, kDY } = wishboneKnuckleDims(p)
  const top = new Vector3(0, sign * upperOffsetY, p.armSpacing)
  const bottomPin = new Vector3(0, sign * length, 0)
  const spine = new Vector3(0, sign * kDY, kH)
  const tip = steeringTip(p)
  const lower = new Matrix4().makeRotationX(sign * angle)
  if (p.mode !== 2) return { lower, upper: lower.clone(), upright: lower.clone() }
  // Intersect the upper link circle with the upright circle, outer branch.
  const low = bottomPin.clone().applyMatrix4(lower)
  const dir = low.clone().sub(top)
  const dist = dir.length()
  if (dist < 1e-7) return
  const along = (p.upperReach ** 2 + dist ** 2 - spine.lengthSq()) / (2 * dist)
  const h2 = p.upperReach ** 2 - along ** 2
  if (h2 < -1e-7) return
  dir.divideScalar(dist)
  const normal = new Vector3(0, -dir.z * sign, dir.y * sign)
  const up = top.clone().addScaledVector(dir, along).addScaledVector(normal, Math.sqrt(Math.max(0, h2)))
  const upper = around(xAxis, Math.atan2(up.z - top.z, sign * (up.y - top.y)) * sign, top)
  const nextSpine = up.sub(low)
  const camber = Math.atan2(spine.clone().cross(nextSpine).x, spine.dot(nextSpine))
  const upright = around(xAxis, camber, bottomPin)
  upright.premultiply(new Matrix4().makeTranslation(low.clone().sub(bottomPin)))
  if (rack && steer(upright, low, nextSpine.normalize(), tip, rack, tieLengthSq) === false) return
  return { lower, upper, upright }
}

export function wishboneStaticPose(p: Record<string, number>): Pose | undefined {
  const angle = ((p.armAngle ?? 0) * Math.PI) / 180
  if (!((p.knuckleHeight ?? 0) > 0) && Math.abs(angle) < 1e-7) return undefined
  return wishbonePoseAt(p, angle)
}

export function wishbonePose(p: Record<string, number>, bump: number, hub: Vector3, rack?: Vector3) {
  const baseAngle = ((p.armAngle ?? 0) * Math.PI) / 180
  const base =
    (Math.abs(baseAngle) >= 1e-7 ? wishbonePoseAt(p, baseAngle) : undefined) ?? {
      lower: new Matrix4(),
      upper: new Matrix4(),
      upright: new Matrix4(),
    }
  const tieLengthSq = rack ? steeringTip(p).applyMatrix4(base.upright).distanceToSquared(rack) : undefined
  const baseInv = {
    lower: base.lower.clone().invert(),
    upper: base.upper.clone().invert(),
    upright: base.upright.clone().invert(),
  }
  function at(deltaAngle: number) {
    const target = wishbonePoseAt(p, baseAngle + deltaAngle, rack, tieLengthSq)
    if (!target) return
    return {
      lower: target.lower.multiply(baseInv.lower),
      upper: target.upper.multiply(baseInv.upper),
      upright: target.upright.multiply(baseInv.upright),
    }
  }

  // Solve vertical travel at the hub, stopping at the first unreachable position.
  let pose = { lower: new Matrix4(), upper: new Matrix4(), upright: new Matrix4() }
  let angle = 0
  const direction = Math.sign(bump)
  let limit = Math.max(0, Math.PI * 0.48 - direction * baseAngle)
  if (direction && limit > 0) {
    for (let i = 0; i < 24; i++) {
      const trial = (angle + limit) / 2
      const next = at(direction * trial)
      if (!next || (hub.clone().applyMatrix4(next.upright).z - hub.z) * direction > Math.abs(bump)) {
        limit = trial
      } else {
        pose = next
        angle = trial
      }
    }
  }
  return { pose, angle: direction * angle }
}
