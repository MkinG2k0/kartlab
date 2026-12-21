import { Vector3 } from 'three'
import { activeObjectLinks, endpointBindings, vec, xyz, type Coord, type Project } from '@/entities/project'
import { objectQuaternion } from '@/entities/project/catalog'
import { segmentGap, tubeEnvelope, type EnvelopeSegment, type TyreEnvelope } from './clearanceEnvelope'
import { armClearanceSetup, wheelForArm } from './frontClearanceLinks'

export type FrontClearanceOptions = {
  minBumpMm?: number
  maxBumpMm?: number
  maxSteerDeg?: number
  wheelIds?: string[]
}
type Scope = 'frame' | 'tieRod' | 'outerJoint'
type Item = { id: string; name: string }
type Reading = {
  against: Item
  gapMm: number
  status: 'separated_envelopes' | 'possible_envelope_overlap'
  pose: { requestedBumpMm: number; actualBumpMm: number; geometricSteerDeg: number }
  obstacleCenterlinePointMm: Coord
  wheelCenterMm: Coord
}
type CornerResult = {
  arm: Item
  wheel?: Item
  side: 'left' | 'right'
  requestedPoses: number
  evaluatedPoses: number
  unreachableBumpsMm: number[]
  checks: Record<Scope, Reading | null>
  notChecked: string[]
}
const item = ({ id, name }: Item) => ({ id, name })
const readout = (n: number) => Math.round(n * 100) / 100 || 0
const roundGapDown = (n: number) => Math.floor(n * 100) / 100 || 0

export function analyzeFrontClearance(project: Project, options: FrontClearanceOptions = {}) {
  const { parts } = project
  const objects = project.objects ?? []
  const links = activeObjectLinks(project.links, objects, parts)
  const min = options.minBumpMm ?? 0
  const max = options.maxBumpMm ?? 75
  const steer = options.maxSteerDeg ?? 40
  if (![min, max, steer].every(Number.isFinite) || min < -120 || max > 160 || min > max || steer < 0 || steer > 65) {
    throw new Error('Use -120 ≤ minBumpMm ≤ maxBumpMm ≤ 160 and 0 ≤ maxSteerDeg ≤ 65.')
  }
  const spans = (from: number, to: number, step: number) => {
    const n = Math.max(1, Math.ceil((to - from) / step))
    const result = Array.from({ length: n + 1 }, (_, i) => readout(from + (to - from) * i / n))
    if (from <= 0 && to >= 0) result.push(0)
    return [...new Set(result)].sort((a, b) => a - b)
  }
  const bumps = spans(min, max, 25)
  const angles = spans(-steer, steer, 10)
  const requestedPoses = bumps.length * angles.length
  const wheelIds = options.wheelIds ? new Set(options.wheelIds) : undefined
  const wheelXs = objects.filter((o) => !o.hidden && o.type === 'wheel').map((o) => o.pos[0])
  const lowX = Math.min(...wheelXs)
  const highX = Math.max(...wheelXs)
  // Same -X is front convention as the existing suspension inspector.
  const midX = highX - lowX > 150 ? (lowX + highX) * 0.5 : 0
  const allArms = objects.filter((o) => !o.hidden && o.type === 'a_arm' && o.pos[0] < midX)
  const setups = allArms.map((arm) => ({
    arm, candidates: wheelForArm(arm, objects, links), setup: armClearanceSetup(arm, objects, parts, links),
  }))
  const bindings = endpointBindings(links)
  const movingPartIds = new Set(setups.flatMap(({ setup }) => [...(setup?.rodIds ?? [])]))
  for (const [partId, ends] of bindings) {
    if ([...ends.values()].some((n) => n.node === 'Сошка' || n.node === 'Левая тяга' || n.node === 'Правая тяга')) {
      movingPartIds.add(partId)
    }
  }
  const frame = parts.filter((p) => !p.hidden && !p.route && !movingPartIds.has(p.id))
    .map((part) => ({ item: item(part), segments: tubeEnvelope(part) })).filter((p) => p.segments.length > 0)

  const corners: CornerResult[] = []
  const checkedWheelIds = new Set<string>()
  for (const { arm, candidates, setup } of setups) {
    if (wheelIds && !candidates.some((wheel) => wheelIds.has(wheel.id))) continue
    const result: CornerResult = {
      arm: item(arm), side: arm.params.side === 1 || arm.pos[1] < 0 ? 'left' : 'right',
      requestedPoses, evaluatedPoses: 0, unreachableBumpsMm: [],
      checks: { frame: null, tieRod: null, outerJoint: null }, notChecked: [],
    }
    corners.push(result)
    if (candidates.length !== 1 || setups.some((entry) => entry.arm.id !== arm.id &&
        entry.candidates.some((wheel) => wheel.id === candidates[0]?.id))) {
      result.notChecked.push(candidates.length ? 'ambiguous_wheel_link' : 'missing_wheel_link')
      continue
    }
    const [wheel] = candidates
    checkedWheelIds.add(wheel.id)
    result.wheel = item(wheel)
    if (!setup || !wheel.pos.every(Number.isFinite) || !wheel.rot.every(Number.isFinite)) {
      result.notChecked.push('missing_supported_knuckle_geometry')
      continue
    }
    const { diameter, width, rimDiameter } = wheel.params
    if (![diameter, width, rimDiameter].every(Number.isFinite) || !(diameter > rimDiameter && width > 0 && rimDiameter > 0)) {
      result.notChecked.push('missing_tyre_dimensions')
      continue
    }
    const tyre: TyreEnvelope = { inner: rimDiameter / 2, outer: diameter / 2, halfWidth: width / 2 }
    if (!frame.length) result.notChecked.push('missing_frame_tubes')
    if (!setup.rods.length) result.notChecked.push('missing_supported_tie_rod')
    if (!setup.joints.length) result.notChecked.push('missing_outer_joint_proxy')
    const wheelPos = vec(wheel.pos)
    const wheelQ = objectQuaternion(wheel.rot)
    for (const bump of bumps) {
      const poseAtAngle = setup.poseAt(bump)
      if (!poseAtAngle) {
        result.unreachableBumpsMm.push(bump)
        continue
      }
      for (const angle of angles) {
        if (!frame.length && !setup.rods.length && !setup.joints.length) continue
        const { move, spin, tieSegment, actualBump } = poseAtAngle(angle * Math.PI / 180)
        const center = move(wheelPos)
        const orientationInv = spin.multiply(wheelQ).invert()
        const local = (pt: Vector3) => pt.clone().sub(center).applyQuaternion(orientationInv)
        const pose = { requestedBumpMm: bump, actualBumpMm: readout(actualBump), geometricSteerDeg: angle }
        result.evaluatedPoses++
        const compare = (key: Scope, against: Item, segment: EnvelopeSegment) => {
          const { gap, point } = segmentGap(local(segment.a), local(segment.b), segment.radius, tyre)
          if (!Number.isFinite(gap) || (result.checks[key] && gap >= result.checks[key].gapMm)) return
          result.checks[key] = {
            against, gapMm: gap,
            status: roundGapDown(gap) > 0 ? 'separated_envelopes' : 'possible_envelope_overlap',
            pose, obstacleCenterlinePointMm: xyz(point.applyQuaternion(orientationInv.clone().invert()).add(center)),
            wheelCenterMm: xyz(center),
          }
        }
        for (const entry of frame) for (const segment of entry.segments) compare('frame', entry.item, segment)
        for (const tie of setup.rods) compare('tieRod', item(tie), tieSegment(tie))
        for (const joint of setup.joints) compare('outerJoint', item(joint), tieSegment(joint))
      }
    }
    if (result.unreachableBumpsMm.length) result.notChecked.push('unreachable_bump_samples')
  }
  const found = corners.flatMap(({ wheel, checks, arm, side }) => wheel ? Object.values(checks).flatMap((check) =>
    check ? [{ ...check, wheel, arm, side }] : []) : [])
  const minimum = found.reduce<(typeof found)[number] | null>((a, b) => !a || b.gapMm < a.gapMm ? b : a, null)
  for (const corner of corners) {
    for (const reading of Object.values(corner.checks)) {
      if (reading) reading.gapMm = roundGapDown(reading.gapMm)
    }
  }
  if (minimum) minimum.gapMm = roundGapDown(minimum.gapMm)
  return {
    status: !minimum ? 'not_checked' : corners.some((c) => c.notChecked.length) ||
      [...(wheelIds ?? [])].some((id) => !checkedWheelIds.has(id)) ? 'partial' : 'sampled',
    method: 'sampled_geometric_kingpin_sweep_conservative_tyre_annulus_and_capsules',
    innerRim: { status: 'not_checked', reason: 'inner_rim_profile_not_in_catalog' },
    requestedBumpsMm: bumps,
    requestedGeometricSteerDeg: angles,
    evaluatedPoses: corners.reduce((sum, c) => sum + c.evaluatedPoses, 0),
    notChecked: corners.length ? [] : [allArms.length ? 'no_matching_linked_wheel' : 'no_front_wishbone'],
    unmatchedWheelIds: [...(wheelIds ?? [])].filter((id) => !checkedWheelIds.has(id)),
    minimum,
    corners,
  }
}
