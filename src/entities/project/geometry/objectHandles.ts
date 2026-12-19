import * as T from 'three'
import { fmt, type Part, type SceneObject } from '../model/model'
import {
  getCatalogEntry,
  normalizeObjectParams,
  objectBasis,
  objectQuaternion,
  objectSnapPoints,
  sliderBounds,
  validateObjectParams,
} from '../catalog/sceneObjects'
import { wishbonePoseAt, wishboneStaticPose } from './suspension'

export type ObjectNodeHandle = {
  label: string
  shortLabel: string
  point: T.Vector3
  axes: T.Vector3[]
  axisLabels: string[]
  axisColors: string[]
  hint?: string
}

const DEG = Math.PI / 180
const round1 = (v: number) => Math.round(v * 10) / 10
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export function objectHasNodeHandles(obj: SceneObject): boolean {
  return obj.type === 'a_arm'
}

export function objectNodeHandles(obj: SceneObject, parts?: Part[]): ObjectNodeHandle[] {
  if (obj.type !== 'a_arm') return []
  const p = normalizeObjectParams(obj.type, obj.params, obj.customId)
  const snaps = objectSnapPoints(obj, parts)
  const snapMap = new Map(snaps.map((s) => [s.label, s.point]))
  const [, basisY, basisZ] = objectBasis(obj)
  const q = objectQuaternion(obj.rot)
  const sign = p.side === 1 ? -1 : 1
  const mode = Math.round(p.mode)
  const yzAxes = [basisY.clone(), basisZ.clone()]
  const yzLabels = ['Лок. Y', 'Лок. Z']
  const yzColors = ['#61cf94', '#73aaff']

  const handles: ObjectNodeHandle[] = []
  const add = (
    label: string,
    shortLabel: string,
    axes: T.Vector3[],
    axisLabels: string[],
    axisColors: string[],
    hint: string,
  ) => {
    const point = snapMap.get(label)
    if (!point) return
    handles.push({ label, shortLabel, point: point.clone(), axes, axisLabels, axisColors, hint })
  }

  if (mode === 0 || mode === 1) {
    add('Ось к раме', 'Ось к раме', yzAxes, yzLabels, yzColors, 'Перемещение рычага в YZ (без X) без изменения длины металла')
    if (p.frameMounts >= 1) {
      const baseLbl = mode === 0 ? 'База к раме низ' : 'База к раме верх'
      add(baseLbl, 'База рамы', yzAxes, yzLabels, yzColors, 'Перемещение базы вместе с рычагом в YZ (без X)')
    }
    if (mode === 0 && p.shockOffset > 0) {
      const rad = (p.armAngle ?? 0) * DEG
      const armDir = new T.Vector3(0, sign * Math.cos(rad), Math.sin(rad)).applyQuaternion(q).normalize()
      add('Ухо аморта', 'Ухо аморта', [armDir], ['Вдоль рычага'], ['#ffca28'], 'Ухо амортизатора скользит вдоль рычага')
    }
    add('Внешняя ось', 'Внеш. ось', yzAxes, yzLabels, yzColors, 'Поворот рычага по дуге в YZ (без X) без растяжения металла')
    return handles
  }

  // mode === 2 (full double wishbone)
  add('Крепление низ', 'Рычаг низ', yzAxes, yzLabels, yzColors, 'Перемещение нижнего рычага в YZ (без X) без изменения длины металла')
  add('Крепление верх', 'Рычаг верх', yzAxes, yzLabels, yzColors, 'Перемещение верхнего рычага в YZ (без X) без изменения длины металла')
  if (p.frameMounts >= 1) {
    add('База к раме низ', 'База низ', yzAxes, yzLabels, yzColors, 'Перемещение нижней базы вместе с рычагом в YZ (без X)')
    add('База к раме верх', 'База верх', yzAxes, yzLabels, yzColors, 'Перемещение верхней базы вместе с рычагом в YZ (без X)')
  }
  if (p.shockOffset > 0) {
    const rad = (p.armAngle ?? 0) * DEG
    const armDir = new T.Vector3(0, sign * Math.cos(rad), Math.sin(rad)).applyQuaternion(q).normalize()
    add('Ухо аморта', 'Ухо аморта', [armDir], ['Вдоль рычага'], ['#ffca28'], 'Ухо амортизатора скользит вдоль рычага')
  }
  add('Ось кулака', 'Кулак', yzAxes, yzLabels, yzColors, 'Поворот кулака по дуге в YZ (без X) без растяжения металла')
  if (p.withHub >= 1) {
    const pose = wishboneStaticPose(p)
    const spindleLocal = new T.Vector3(0, sign, 0)
    if (pose?.upright) {
      spindleLocal.transformDirection(pose.upright)
    }
    const spindleDir = spindleLocal.applyQuaternion(q).normalize()
    add('Ступица 4×110', 'Ступица', [spindleDir], ['Вдоль цапфы'], ['#61cf94'], 'Ступица выдвигается вдоль оси цапфы')
  }
  return handles
}

export function projectDeltaOntoHandle(handle: ObjectNodeHandle, worldDelta: T.Vector3): T.Vector3 {
  if (!handle.axes.length) return new T.Vector3()
  if (handle.axes.length === 1) {
    const a = handle.axes[0]
    return a.clone().multiplyScalar(worldDelta.dot(a))
  }
  // Assume handle.axes are orthonormal (e.g., [basisY, basisZ])
  const out = new T.Vector3()
  for (const a of handle.axes) {
    out.addScaledVector(a, worldDelta.dot(a))
  }
  return out
}

function fieldByKey(key: string) {
  return getCatalogEntry('a_arm').fields.find((f) => f.key === key)!
}

export function applyObjectNodeDrag(
  obj: SceneObject,
  handleLabel: string,
  worldDelta: T.Vector3,
): { obj: SceneObject; summary: string } | null {
  if (obj.type !== 'a_arm') return null
  const p = normalizeObjectParams(obj.type, obj.params, obj.customId)
  const [, basisY, basisZ] = objectBasis(obj)
  const q = objectQuaternion(obj.rot)
  const sign = p.side === 1 ? -1 : 1
  const mode = Math.round(p.mode)
  const dy = worldDelta.dot(basisY)
  const dz = worldDelta.dot(basisZ)
  const prevUpperOff = p.upperMountOffsetY ?? 0

  const nextPos = new T.Vector3(...obj.pos)
  let nextParams: Record<string, number> = { ...p }
  const summaryParts: string[] = []

  const isLowerBase =
    handleLabel === 'Крепление низ' ||
    handleLabel === 'База к раме низ' ||
    (mode === 0 && handleLabel === 'Ось к раме')
  const isUpperBase =
    handleLabel === 'Крепление верх' ||
    handleLabel === 'База к раме верх' ||
    (mode === 1 && handleLabel === 'Ось к раме')

  const latchKnuckle = (params: Record<string, number>): Record<string, number> => {
    if ((params.knuckleHeight ?? 0) > 0) return params
    return {
      ...params,
      knuckleHeight: round1(params.armSpacing),
      knuckleDeltaY: round1(params.upperReach + (params.upperMountOffsetY ?? 0) - params.reach),
    }
  }
  const solveReachableAngle = (params: Record<string, number>): Record<string, number> | null => {
    const cur = params.armAngle ?? 0
    if (wishbonePoseAt(params, cur * DEG)) return params
    const af = fieldByKey('armAngle')
    for (let step = 0.5; step <= 90; step += 0.5) {
      for (const sgn of [1, -1]) {
        const deg = round1(cur + sgn * step)
        if (deg < af.min || deg > af.max) continue
        if (wishbonePoseAt(params, deg * DEG)) return { ...params, armAngle: deg }
      }
    }
    return null
  }

  if (isLowerBase) {
    if (mode === 2) {
      // Rigidly move lower arm + its bracket in YZ; keep ALL steel dimensions
      // (reach, upperReach, mountDepth, upperMountDepth, AND knuckleHeight/knuckleDeltaY) unchanged!
      const latched = latchKnuckle(p)
      const offField = fieldByKey('upperMountOffsetY')
      const spField = fieldByKey('armSpacing')
      const buildLower = (t: number) => {
        const dY = dy * t
        const dZ = dz * t
        const nextOff = round1(prevUpperOff - sign * dY)
        const nextSpacing = round1(p.armSpacing - dZ)
        if (nextOff < offField.min || nextOff > offField.max) return null
        if (nextSpacing < spField.min || nextSpacing > spField.max) return null
        const cand = solveReachableAngle({ ...latched, upperMountOffsetY: nextOff, armSpacing: nextSpacing })
        if (!cand || validateObjectParams('a_arm', cand)) return null
        return { params: cand, dY, dZ }
      }
      let chosen = buildLower(1)
      if (!chosen) {
        let lo = 0
        let hi = 1
        for (let i = 0; i < 16; i++) {
          const mid = (lo + hi) * 0.5
          const trial = buildLower(mid)
          if (trial) {
            chosen = trial
            lo = mid
          } else {
            hi = mid
          }
        }
      }
      if (chosen) {
        nextParams = chosen.params
        nextPos.addScaledVector(basisY, chosen.dY).addScaledVector(basisZ, chosen.dZ)
        if (Math.abs(chosen.dY) > 1e-3) summaryParts.push(`Низ Y ${fmt(chosen.dY)} мм`)
        if (Math.abs(chosen.dZ) > 1e-3) summaryParts.push(`Разнос ${fmt(nextParams.armSpacing)} мм`)
      }
    } else {
      nextPos.addScaledVector(basisY, dy).addScaledVector(basisZ, dz)
      if (Math.abs(dy) > 1e-3) summaryParts.push(`Сдвиг Y ${fmt(dy)} мм`)
      if (Math.abs(dz) > 1e-3) summaryParts.push(`Сдвиг Z ${fmt(dz)} мм`)
    }
  } else if (isUpperBase) {
    if (mode === 2) {
      // Rigidly move upper arm + its bracket in YZ; keep ALL steel dimensions
      // (reach, upperReach, mountDepth, upperMountDepth, AND knuckleHeight/knuckleDeltaY) unchanged!
      const latched = latchKnuckle(p)
      const offField = fieldByKey('upperMountOffsetY')
      const spField = fieldByKey('armSpacing')
      const buildUpper = (t: number) => {
        const dY = dy * t
        const dZ = dz * t
        const nextOff = round1(prevUpperOff + sign * dY)
        const nextSpacing = round1(p.armSpacing + dZ)
        if (nextOff < offField.min || nextOff > offField.max) return null
        if (nextSpacing < spField.min || nextSpacing > spField.max) return null
        const cand = solveReachableAngle({ ...latched, upperMountOffsetY: nextOff, armSpacing: nextSpacing })
        if (!cand || validateObjectParams('a_arm', cand)) return null
        return cand
      }
      let settled = buildUpper(1)
      if (!settled) {
        let lo = 0
        let hi = 1
        for (let i = 0; i < 16; i++) {
          const mid = (lo + hi) * 0.5
          const trial = buildUpper(mid)
          if (trial) {
            settled = trial
            lo = mid
          } else {
            hi = mid
          }
        }
      }
      if (settled) {
        nextParams = settled
        if (Math.abs(nextParams.upperMountOffsetY - prevUpperOff) > 1e-3) {
          summaryParts.push(`Верх Y ${fmt(nextParams.upperMountOffsetY)} мм`)
        }
        if (Math.abs(nextParams.armSpacing - p.armSpacing) > 1e-3) {
          summaryParts.push(`Разнос ${fmt(nextParams.armSpacing)} мм`)
        }
      }
    } else {
      nextPos.addScaledVector(basisY, dy).addScaledVector(basisZ, dz)
      if (Math.abs(dy) > 1e-3) summaryParts.push(`Сдвиг Y ${fmt(dy)} мм`)
      if (Math.abs(dz) > 1e-3) summaryParts.push(`Сдвиг Z ${fmt(dz)} мм`)
    }
  } else if (handleLabel === 'Ухо аморта') {
    const rad = (p.armAngle ?? 0) * DEG
    const armDir = new T.Vector3(0, sign * Math.cos(rad), Math.sin(rad)).applyQuaternion(q).normalize()
    const along = worldDelta.dot(armDir)
    const b = sliderBounds('a_arm', fieldByKey('shockOffset'), p)
    const nextShock = round1(clamp(p.shockOffset + along, Math.max(10, b.min), b.max))
    nextParams.shockOffset = nextShock
    summaryParts.push(`Ухо аморта ${fmt(nextShock)} мм`)
  } else if (handleLabel === 'Ось кулака' || handleLabel === 'Внешняя ось') {
    // Pure rigid 4-bar arc movement: NEVER stretch reach, upperReach, mountDepth, or knuckle!
    // Find the reachable armAngle whose handle position is closest to current + (dy, dz).
    const snaps = objectSnapPoints(obj)
    const curSnap = snaps.find((s) => s.label === handleLabel)?.point
    if (curSnap && (Math.abs(dy) > 1e-5 || Math.abs(dz) > 1e-5)) {
      const targetWorld = curSnap.clone().addScaledVector(basisY, dy).addScaledVector(basisZ, dz)
      const b = sliderBounds('a_arm', fieldByKey('armAngle'), p)
      const curAngle = p.armAngle ?? 0
      const evalDist = (deg: number): number => {
        const trial: SceneObject = { ...obj, params: { ...p, armAngle: deg } }
        const pt = objectSnapPoints(trial).find((s) => s.label === handleLabel)?.point
        return pt ? pt.distanceToSquared(targetWorld) : Infinity
      }
      let bestDeg = curAngle
      let bestErr = evalDist(curAngle)
      const step = 1
      for (let deg = Math.ceil(b.min); deg <= Math.floor(b.max); deg += step) {
        if (mode === 2 && !wishbonePoseAt(p, deg * DEG)) continue
        const err = evalDist(deg)
        if (err < bestErr) {
          bestErr = err
          bestDeg = deg
        }
      }
      // Fine local refinement to 0.1°
      for (const s of [0.5, 0.2, 0.1]) {
        for (const dir of [-1, 1]) {
          const deg = round1(clamp(bestDeg + dir * s, b.min, b.max))
          if (mode === 2 && !wishbonePoseAt(p, deg * DEG)) continue
          const err = evalDist(deg)
          if (err < bestErr) {
            bestErr = err
            bestDeg = deg
          }
        }
      }
      nextParams.armAngle = round1(bestDeg)
    }
    summaryParts.push(`Угол ${fmt(nextParams.armAngle)}°`)
  } else if (handleLabel === 'Ступица 4×110') {
    const pose = wishboneStaticPose(p)
    const spindleLocal = new T.Vector3(0, sign, 0)
    if (pose?.upright) spindleLocal.transformDirection(pose.upright)
    const spindleDir = spindleLocal.applyQuaternion(q).normalize()
    const along = worldDelta.dot(spindleDir)
    const hf = fieldByKey('hubLength')
    nextParams.hubLength = round1(clamp(p.hubLength + along, hf.min, hf.max))
    summaryParts.push(`Ступица ${fmt(nextParams.hubLength)} мм`)
  } else {
    return null
  }

  const nextObj: SceneObject = {
    ...obj,
    pos: [nextPos.x, nextPos.y, nextPos.z],
    params: nextParams,
  }
  return {
    obj: nextObj,
    summary: summaryParts.length ? summaryParts.join(' · ') : handleLabel,
  }
}
