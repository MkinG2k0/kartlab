import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { Group, Vector2, Vector3 } from 'three'

const server = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
try {
  const { solveSuspensionKinematics, defaultKinematicsConfig } = await server.ssrLoadModule('/src/inspection.ts')
  const { createSceneObject, objectSnapPoints, objectQuaternion } = await server.ssrLoadModule('/src/sceneObjects.ts')
  const { autoBindObjectLinks, syncLinkedEndpoints } = await server.ssrLoadModule('/src/objectLinks.ts')
  const { previewPose } = await server.ssrLoadModule('/src/suspension.ts')
  const snap = (obj, label) => objectSnapPoints(obj).find((s) => s.label === label).point
  const close = (x, y) => assert.ok(Math.abs(x - y) < 0.001, x + ' != ' + y)
  const distance = (a, b) => new Vector3(...a).distanceTo(new Vector3(...b))
  const line = (id, pts) => ({ id, name: id, pts, round: true, w: 16, h: 16, t: 2, color: '#ffffff' })
  for (const sign of [-1, 1]) {
    const rack = createSceneObject('steering', [], { pos: [-740, 0, 245], params: { rackWidth: 340 } })
    const arm = createSceneObject('a_arm', [], {
      pos: [-820, sign * 217, 175],
      params: {
        mode: 2, side: sign < 0 ? 1 : 0, reach: 220, upperReach: 195, armSpacing: 100,
        tubeDiameter: 22, withHub: 1, hubLength: 52, shockOffset: 130, frameMounts: 2,
      },
    })
    const hub = snap(arm, 'Ступица 4×110')
    const brake = createSceneObject('brake', [], { pos: hub.toArray() })
    const sw = createSceneObject('rear_swingarm', [], { pos: [500, 0, 240], params: { frameMounts: 2, length: 510 } })
    const objects = [rack, arm, brake, sw]
    const rod = line('rod', [[-740, sign * 170, 245], [-765, sign * 442.73, 220]])
    const hose = { ...line('hose', [[-848,0,242], snap(brake,'Штуцер суппорта').toArray()]), route: 'brake_hose' }
    const { links } = autoBindObjectLinks(objects, [rod, hose], [])
    const parts = syncLinkedEndpoints([rod, hose], objects, links)
    assert.equal(links.filter((l) => l.a.id === 'rod' || l.b.id === 'rod').length, 2)
    const snapshot = JSON.stringify({ objects, parts, links })
    for (const bump of [-140,-74,-60,0,60,74,140,180]) {
      const result = solveSuspensionKinematics(objects, parts, links, {
        ...defaultKinematicsConfig(), enabled: true, frontLeft: bump, frontRight: bump, rearLeft: bump, rearRight: bump,
      })
      const [, nextArm, nextBrake, nextSw] = result.objects
      const [nextRod, nextHose] = result.parts
      for (const label of ['Крепление верх','Крепление низ','База к раме верх','База к раме низ']) {
        close(snap(arm,label).distanceTo(snap(nextArm,label)), 0)
      }
      close(snap(sw,'База к раме').distanceTo(snap(nextSw,'База к раме')), 0)
      close(snap(nextArm,'Ступица 4×110').z - hub.z, bump)
      close(distance(...parts[0].pts), distance(...nextRod.pts))
      close(distance(nextRod.pts[0], rod.pts[0]), 0)
      close(distance(nextRod.pts[1], snap(nextArm, 'Сошка').toArray()), 0)
      close(distance(nextHose.pts[1], snap(nextBrake, 'Штуцер суппорта').toArray()), 0)
      const pose = previewPose.get(nextArm)
      for (const [group, y, z] of [['lower',220,0],['upper',195,100]]) {
        const pin = new Vector3(0, sign * y, z)
        close(pin.clone().applyMatrix4(pose[group]).distanceTo(pin.applyMatrix4(pose.upright)), 0)
      }
      const mount = new Vector3(-39, 200, 17)
      const moved = mount.clone()
      if (previewPose.has(nextSw)) moved.applyMatrix4(previewPose.get(nextSw).mount)
      close(moved.applyQuaternion(objectQuaternion(nextSw.rot)).distanceTo(mount),0)
      assert.equal(JSON.stringify({ objects, parts, links }), snapshot)
    }
  }
  // A zero-motion handle click used to disconnect both shocks. Exercise the
  // real pointer calculation and commit path without creating a WebGL context.
  const { View } = await server.ssrLoadModule('/src/view.ts')
  const shock = createSceneObject('shock', [], { params: { length: 330 } })
  let result
  const view = Object.assign(Object.create(View.prototype), {
    state: {
      selected: new Set([shock.id]), parts: [], objects: [shock], plane: 'XZ', snap: false,
      links: [], status() {}, edit(_parts, objects) { result = objects[0] },
    },
    motion: { rotate: false, point: 1, delta: new Vector3(), axis: 2, start: new Vector2() },
    pos: new Vector2(), moveGuide: new Group(), snapGuide: new Group(), marker: {},
    clear() {}, rebuild() {}, screen: (v) => new Vector2(v.x, v.z),
  })
  view.finish()
  assert.equal(result, undefined)
  view.motion.value = '35'
  view.apply()
  view.finish()
  close(result.params.length, 365)
  close(snap(result, 'Нижн. ухо').distanceTo(snap(shock, 'Нижн. ухо')), 0)

  const { buildAssemblyParts } = await server.ssrLoadModule('/src/assemblies.ts')
  const swBase = createSceneObject('rear_swingarm', [], { params: { length: 520, extraCrossOffset: 0 } })
  const swExtra = createSceneObject('rear_swingarm', [], { params: { length: 520, extraCrossOffset: 320 } })
  const baseParts = buildAssemblyParts('rear_swingarm', swBase.params, false)
  const extraParts = buildAssemblyParts('rear_swingarm', swExtra.params, false)
  assert.equal(extraParts.length, baseParts.length + 1)
  assert.equal(objectSnapPoints(swBase).some((s) => s.label === 'Доп. поперечина'), false)
  const extraSnap = objectSnapPoints(swExtra).find((s) => s.label === 'Доп. поперечина')
  assert.ok(extraSnap)
  close(extraSnap.point.x, 320)

  console.log('Suspension linkage OK')
} finally {
  await server.close()
}
