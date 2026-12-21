import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { createSceneObject } from '../src/entities/project/catalog.ts'
import { defaults, findPedals, fitDriver, kneeClearance, pedalPosition, solveKnee, steeringRim } from '../src/features/driver-fit/model/fit.ts'
import { readFitSettings } from '../src/features/driver-fit/model/settings.ts'
import { cloudWorkspaceStorage, validWorkspaceState } from '../src/entities/project/model/workspaceState.ts'

const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
const almost = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} vs ${b}`)
const seat = { ...createSceneObject('seat', []), pos: [0, 0, 0] as [number, number, number] }
const pedals = { ...createSceneObject('pedals', []), pos: [-720, 0, -180] as [number, number, number] }
const steering = { ...createSceneObject('steering', []), pos: [-780, 0, 40] as [number, number, number] }

test('leg uses both measured lengths; smaller leg can miss the same pedal', () => {
  const pedal = findPedals([pedals])[1]
  const pose = fitDriver(seat, pedal, steering, defaults, 'right', 0)
  assert.ok(pose.knee)
  almost(pose.knee.distanceTo(pose.hip), defaults.thigh)
  almost(pose.knee.distanceTo(pose.ankle), defaults.shin)
  const shorter = fitDriver(seat, pedal, steering, { ...defaults, shin: 290, thigh: 285 }, 'right', 0)
  assert.equal(shorter.knee, null)
  assert.equal(shorter.clearance, undefined)
  assert.equal(solveKnee(v(0,0,0), v(0,0,550), 500, 60, v(0,0,1)), null)
})

test('pedal pivot is stable on press; direction follows a rotated model', () => {
  const [pedal] = findPedals([pedals])
  const rest = pedalPosition(pedal, 0), end = pedalPosition(pedal, 30)
  const pivot = v(...pedals.pos).add(v(...pedal.pivot))
  almost(rest.distanceTo(pivot), end.distanceTo(pivot))
  assert.ok(end.x < rest.x)
  const rotated = { ...pedals, pos: [0,0,0] as [number,number,number], rot: [0,0,90] as [number,number,number] }
  const [second] = findPedals([rotated])
  assert.ok(pedalPosition(second, 30).y < pedalPosition(second, 0).y)
  assert.equal(findPedals([{ ...pedals, hidden: true }]).length, 0)
})

test('3D rim separation is signed and no steering means unverified', () => {
  const rim = steeringRim(steering)
  const point = rim.center.clone().add(v(0, rim.radius, 0))
  almost(kneeClearance(point, 55, rim), -68)
  almost(kneeClearance(point.clone().addScaledVector(rim.normal, 100), 55, rim), 32)
  assert.equal(fitDriver(seat, findPedals([pedals])[1], undefined, defaults, 'right', 0).clearance, undefined)
})

test('profile settings are scoped, bounded and do not infer missing travel', () => {
  const settings = readFitSettings('{"measures":{"thigh":475,"shin":-1},"pedalTravel":100,"foot":"left"}')
  assert.equal(settings.measures.thigh, 475)
  assert.equal(settings.measures.shin, defaults.shin)
  assert.equal(settings.pedalTravel, null)
  const value = JSON.stringify(settings)
  const calls: unknown[] = []
  const storage = cloudWorkspaceStorage('p1', { driverFit: value }, (slot, content) => calls.push([slot, content]))
  assert.equal(storage.read('driverFit', 'p1'), value)
  assert.equal(storage.read('driverFit', 'p2'), null)
  assert.equal(storage.write('driverFit', 'p2', value), false)
  assert.equal(storage.write('driverFit', 'p1', value), true)
  assert.deepEqual(calls, [['driverFit', value]])
  assert.equal(validWorkspaceState({ 'driverFit:other': value }), false)
})
