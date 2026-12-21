import { MathUtils, Vector3 } from 'three'
import type { Coord, SceneObject } from '@/entities/project'
import { normalizeObjectParams, objectBasis, objectQuaternion } from '@/entities/project/catalog'

export const dimensions = [
  ['thigh', 'От таза до колена', 440, 150, 750],
  ['shin', 'От колена до щиколотки', 430, 150, 750],
  ['torso', 'От таза до плеча', 520, 200, 820],
  ['shoe', 'Длина обуви', 270, 130, 430],
  ['hipWidth', 'Между тазобедренными суставами', 190, 90, 400],
  ['kneeRadius', 'Радиус контура колена', 55, 20, 120],
  ['seatFore', 'Сдвиг таза вперёд', 0, -250, 250],
  ['seatUp', 'Высота таза над подушкой', 85, 0, 250],
] as const
export type Measurements = Record<(typeof dimensions)[number][0], number>
export const defaults = Object.fromEntries(dimensions.map(([key, , value]) => [key, value])) as Measurements

export type Foot = 'left' | 'right'
export type Pedal = {
  key: string
  label: string
  object: SceneObject
  pivot: Coord
  pad: Coord
}

const rad = MathUtils.degToRad
const vec = (point: Coord) => new Vector3(...point)
const local = (object: SceneObject, point: Coord) => vec(point).applyQuaternion(objectQuaternion(object.rot)).add(vec(object.pos))
const params = (object: SceneObject) => normalizeObjectParams(object.type, object.params, object.customId)

export function findPedals(objects: SceneObject[]): Pedal[] {
  return objects.filter(object => !object.hidden && (object.type === 'pedals' || object.type === 'kart_pedal')).flatMap(object => {
    const p = params(object)
    if (object.type === 'kart_pedal') {
      const side = p.mirror >= 1 ? -1 : 1
      const pad = new Vector3(p.armWidth * 0.42, side * (p.offsetY + p.padWidth * 0.5), p.height)
        .applyAxisAngle(new Vector3(0, 1, 0), -rad(p.angleDeg))
      return [{ key: object.id + ':pad', label: object.name, object, pivot: [0, 0, 0], pad: pad.toArray() }]
    }
    if (object.type !== 'pedals') return []
    const ys = p.pedalsCount === 3 ? [-p.width * 0.3, 0, p.width * 0.3] : [-p.width * 0.22, p.width * 0.24]
    const roles = p.pedalsCount === 3 ? ['clutch', 'brake', 'throttle'] as const : ['brake', 'throttle'] as const
    const labels = { clutch: 'Сцепление', brake: 'Тормоз', throttle: 'Газ' }
    const angle = rad(p.angleDeg)
    return ys.map((y, index): Pedal => {
      const along = p.pedalHeight * (index === ys.length - 1 ? 0.78 : 0.9)
      const pivot: Coord = [p.baseDepth * 0.14, y, 32]
      return { key: object.id + ':' + roles[index], label: object.name + ' · ' + labels[roles[index]], object, pivot,
        pad: [pivot[0] - Math.sin(angle) * along + Math.cos(angle) * 9, y,
          pivot[2] + Math.cos(angle) * along + Math.sin(angle) * 9] }
    })
  })
}

export function pedalPosition(pedal: Pedal, travelDeg: number) {
  const offset = vec(pedal.pad).sub(vec(pedal.pivot))
  return local(pedal.object, offset.applyAxisAngle(new Vector3(0, 1, 0), -rad(travelDeg)).add(vec(pedal.pivot)).toArray())
}

export function cockpitBasis(seat: SceneObject) {
  const [back, lateral, up] = objectBasis(seat)
  return { back, lateral, up }
}

export function steeringRim(steering: SceneObject) {
  const p = params(steering)
  const angle = rad(p.columnAngle)
  const direction: Coord = [Math.cos(angle), 0, Math.sin(angle)]
  return { center: local(steering, direction.map(value => value * p.shaftLength) as Coord),
    normal: vec(direction).applyQuaternion(objectQuaternion(steering.rot)), radius: Math.max(20, (p.wheelDiameter - 26) / 2), tube: 13 }
}

type Rim = ReturnType<typeof steeringRim>
export function kneeClearance(knee: Vector3, kneeRadius: number, rim: Rim) {
  const offset = knee.clone().sub(rim.center)
  const along = offset.dot(rim.normal)
  const radial = offset.addScaledVector(rim.normal, -along).length()
  return Math.hypot(radial - rim.radius, along) - kneeRadius - rim.tube
}

export function solveKnee(hip: Vector3, ankle: Vector3, thigh: number, shin: number, up: Vector3) {
  const delta = ankle.clone().sub(hip)
  const distance = delta.length()
  if (distance < 1e-6 || distance > thigh + shin + 1e-6 || distance < Math.abs(thigh - shin) - 1e-6) return null
  const axis = delta.divideScalar(distance)
  const bendUp = up.clone().addScaledVector(axis, -up.dot(axis))
  if (bendUp.lengthSq() < 1e-8) return null
  const fromHip = (thigh * thigh - shin * shin + distance * distance) / (2 * distance)
  return hip.clone().addScaledVector(axis, fromHip)
    .addScaledVector(bendUp.normalize(), Math.sqrt(Math.max(0, thigh * thigh - fromHip * fromHip)))
}

export function fitDriver(seat: SceneObject, pedal: Pedal, wheel: SceneObject | undefined, measures: Measurements,
  foot: Foot, angle: number) {
  const p = params(seat)
  const { back, up } = cockpitBasis(seat)
  const baseZ = -p.backHeight * 0.28 + p.thickness * 0.08
  const baseX = p.depth * 0.92 * 0.08
  const center = local(seat, [baseX - measures.seatFore, 0, baseZ + measures.seatUp])
  const hip = local(seat, [baseX - measures.seatFore, (foot === 'left' ? -1 : 1) * measures.hipWidth / 2, baseZ + measures.seatUp])
  const recline = rad(p.reclineDeg)
  const spine = up.clone().multiplyScalar(Math.cos(recline)).addScaledVector(back, Math.sin(recline))
  const shoulder = center.clone().addScaledVector(spine, measures.torso)
  const head = shoulder.clone().addScaledVector(up, 125)
  const contact = pedalPosition(pedal, angle)
  const ankle = contact.clone().addScaledVector(back, measures.shoe * 0.64).addScaledVector(up, measures.shoe * 0.18)
  const knee = solveKnee(hip, ankle, measures.thigh, measures.shin, up)
  const rim = wheel ? steeringRim(wheel) : undefined
  return { center, hip, contact, ankle, knee, rim, shoulder, head,
    clearance: knee && rim ? kneeClearance(knee, measures.kneeRadius, rim) : undefined }
}
export type DriverPose = ReturnType<typeof fitDriver>
