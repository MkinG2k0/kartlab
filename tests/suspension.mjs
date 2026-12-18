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

  const { buildAssemblyParts, rearSwingarmLayout } = await server.ssrLoadModule('/src/assemblies.ts')
  const { getCatalogEntry, sliderBounds, validateObjectParams } = await server.ssrLoadModule('/src/sceneObjects.ts')
  const swBase = createSceneObject('rear_swingarm', [], { params: { length: 520, extraCrossOffset: 0 } })
  const swExtra = createSceneObject('rear_swingarm', [], { params: { length: 520, extraCrossOffset: 320 } })
  const baseParts = buildAssemblyParts('rear_swingarm', swBase.params, false)
  const extraParts = buildAssemblyParts('rear_swingarm', swExtra.params, false)
  assert.equal(extraParts.length, baseParts.length + 1)
  assert.equal(objectSnapPoints(swBase).some((s) => s.label === 'Доп. поперечина'), false)
  const extraSnap = objectSnapPoints(swExtra).find((s) => s.label === 'Доп. поперечина')
  assert.ok(extraSnap)
  close(extraSnap.point.x, 320)

  const moved = { ...swBase, params: { ...swBase.params, bushingInset: 40 } }
  const legacy = { ...swBase, params: { ...swBase.params } }
  delete legacy.params.bushingInset
  for (const [label, expectedY] of [['Втулка рамы лев.', -170], ['Втулка рамы прав.', 170]]) {
    close(snap(moved, label).y, expectedY)
    close(snap(legacy, label).y, Math.sign(expectedY) * 210)
  }
  for (const label of ['Ось шарнира (к раме)', 'База к раме', 'Ось заднего вала', 'Левая опора оси', 'Ухо аморта лев.']) {
    close(snap(moved, label).distanceTo(snap(swBase, label)), 0)
  }
  const layout = rearSwingarmLayout(moved.params)
  const leftArm = layout.sideArmPath(-1)
  close(leftArm[0][1], -rearSwingarmLayout(swBase.params).beamAtX(layout.frontCrossX).y)
  close(layout.frontCrossHalfY, Math.max(Math.abs(leftArm[0][1]) + layout.tubeR, layout.halfBushing + layout.tubeR))
  for (const side of [-1, 1]) {
    const block = layout.bushingBlockPath(side)
    assert.ok(block)
    close(block[0][1], side * 170)
    close(block[1][1], side * 170)
    close(block[1][0], layout.frontCrossX - layout.tubeR)
  }
  const sloped = rearSwingarmLayout({ ...moved.params, dropZ: -80 })
  const slopedBlock = sloped.bushingBlockPath(1)
  const frontCenter = sloped.beamAtX(sloped.frontCrossX)
  assert.ok(slopedBlock)
  close(slopedBlock[1][1], 170)
  close(sloped.frontCrossX - slopedBlock[1][0], sloped.tubeR * sloped.cosP)
  close(frontCenter.z - slopedBlock[1][2], sloped.tubeR * sloped.sinP)
  assert.equal(rearSwingarmLayout(legacy.params).bushingBlockPath(1), undefined)
  const movedMeshes = buildAssemblyParts('rear_swingarm', moved.params, false)
  assert.ok(movedMeshes.some((mesh) => mesh.motion === 'mount' && mesh.position?.[1] === -170))
  assert.ok(movedMeshes.some((mesh) => mesh.motion === 'mount' && mesh.position?.[1] === 170))
  const field = getCatalogEntry('rear_swingarm').fields.find((field) => field.key === 'bushingInset')
  const { max } = sliderBounds('rear_swingarm', field, moved.params)
  assert.equal(validateObjectParams('rear_swingarm', { ...moved.params, bushingInset: max }), null)
  assert.match(validateObjectParams('rear_swingarm', { ...moved.params, bushingInset: max + 1 }), /Уменьшите смещение втулок/)

  // Static armAngle support on a_arm (modes 0, 1, 2) + kinematics starting from angled static pose
  for (const side of [0, 1]) {
    const sign = side === 1 ? -1 : 1
    const arm0 = createSceneObject('a_arm', [], {
      pos: [-820, sign * 217, 175],
      params: { mode: 2, side, reach: 220, upperReach: 195, armSpacing: 100, shockOffset: 130, withHub: 1, hubLength: 52, frameMounts: 2, armAngle: 0 },
    })
    const armDown = createSceneObject('a_arm', [], {
      pos: [-820, sign * 217, 175],
      params: { mode: 2, side, reach: 220, upperReach: 195, armSpacing: 100, shockOffset: 130, withHub: 1, hubLength: 52, frameMounts: 2, armAngle: -15 },
    })
    const armUp = createSceneObject('a_arm', [], {
      pos: [-820, sign * 217, 175],
      params: { mode: 2, side, reach: 220, upperReach: 195, armSpacing: 100, shockOffset: 130, withHub: 1, hubLength: 52, frameMounts: 2, armAngle: 15 },
    })
    for (const label of ['Крепление верх', 'Крепление низ', 'База к раме верх', 'База к раме низ']) {
      close(snap(arm0, label).distanceTo(snap(armDown, label)), 0)
      close(snap(arm0, label).distanceTo(snap(armUp, label)), 0)
    }
    assert.ok(snap(armDown, 'Ступица 4×110').z < snap(arm0, 'Ступица 4×110').z - 40)
    assert.ok(snap(armUp, 'Ступица 4×110').z > snap(arm0, 'Ступица 4×110').z + 40)
    close(snap(armDown, 'Ухо аморта').distanceTo(armDown.pos ? new Vector3(...armDown.pos) : new Vector3()), snap(arm0, 'Ухо аморта').distanceTo(new Vector3(...arm0.pos)))

    // Kinematics from static armAngle = -15 deg
    const rack = createSceneObject('steering', [], { pos: [-740, 0, 245], params: { rackWidth: 340 } })
    const staticTip = snap(armDown, 'Сошка')
    const rod = line('rod-ang', [[-740, sign * 170, 245], staticTip.toArray()])
    const { links } = autoBindObjectLinks([rack, armDown], [rod], [])
    const parts = syncLinkedEndpoints([rod], [rack, armDown], links)
    const hubDown = snap(armDown, 'Ступица 4×110')
    for (const bump of [-40, 0, 60]) {
      const res = solveSuspensionKinematics([rack, armDown], parts, links, {
        ...defaultKinematicsConfig(), enabled: true, frontLeft: bump, frontRight: bump, rearLeft: bump, rearRight: bump,
      })
      const [, nextArm] = res.objects
      const [nextRod] = res.parts
      close(snap(nextArm, 'Ступица 4×110').z - hubDown.z, bump)
      close(distance(...parts[0].pts), distance(...nextRod.pts))
      close(distance(nextRod.pts[1], snap(nextArm, 'Сошка').toArray()), 0)
    }

    // Single lower (mode 0) and upper (mode 1) armAngle
    const singleLower = createSceneObject('a_arm', [], { params: { mode: 0, side, reach: 200, armAngle: 20 } })
    close(snap(singleLower, 'Внешняя ось').y, sign * 200 * Math.cos((20 * Math.PI) / 180))
    close(snap(singleLower, 'Внешняя ось').z, 200 * Math.sin((20 * Math.PI) / 180))
    const singleUpper = createSceneObject('a_arm', [], { params: { mode: 1, side, upperReach: 180, armAngle: -10 } })
    close(snap(singleUpper, 'Внешняя ось').y, sign * 180 * Math.cos((-10 * Math.PI) / 180))
    close(snap(singleUpper, 'Внешняя ось').z, 180 * Math.sin((-10 * Math.PI) / 180))
  }

  // Unreachable extreme angle validation on mode 2
  const extremeParams = { mode: 2, reach: 200, upperReach: 100, armSpacing: 100, pivotWidth: 185, tubeDiameter: 22, shockOffset: 0, withHub: 0, hubLength: 48, side: 0, frameMounts: 1, mountDepth: 26, armAngle: -45 }
  assert.match(validateObjectParams('a_arm', extremeParams) ?? '', /Угол рычагов недостижим/)
  const angleField = getCatalogEntry('a_arm').fields.find((f) => f.key === 'armAngle')
  const angleBounds = sliderBounds('a_arm', angleField, { ...extremeParams, armAngle: 0 })
  assert.ok(angleBounds.min > -45 && angleBounds.min <= 0)
  assert.equal(validateObjectParams('a_arm', { ...extremeParams, armAngle: angleBounds.min }), null)
  assert.match(validateObjectParams('a_arm', { ...extremeParams, armAngle: angleBounds.min - 1 }) ?? '', /Угол рычагов недостижим/)

  console.log('Suspension linkage OK')
} finally {
  await server.close()
}
