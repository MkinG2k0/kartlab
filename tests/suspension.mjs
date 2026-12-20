import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { Group, Vector2, Vector3 } from 'three'

const server = await createServer({
  configFile: false,
  resolve: { alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) } },
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
try {
  const { solveSuspensionKinematics, defaultKinematicsConfig } = await server.ssrLoadModule('/src/features/inspect-project/model/inspection.ts')
  const { createSceneObject, objectSnapPoints, objectQuaternion } = await server.ssrLoadModule('/src/entities/project/catalog/sceneObjects.ts')
  const { autoBindObjectLinks, syncLinkedEndpoints } = await server.ssrLoadModule('/src/entities/project/model/objectLinks.ts')
  const { previewPose } = await server.ssrLoadModule('/src/entities/project/geometry/suspension.ts')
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
    for (const shift of [-12.7, 0, 12.7]) {
      const shifted = { ...arm, params: { ...arm.params, upperMountOffsetX: shift } }
      for (const label of ['Крепление верх', 'База к раме верх', 'Крепление низ', 'База к раме низ', 'Ступица 4×110', 'Ухо аморта']) {
        const delta = snap(shifted, label).clone().sub(snap(arm, label))
        close(delta.x, label.endsWith('верх') ? shift : 0)
        close(delta.y, 0)
        close(delta.z, 0)
      }
    }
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
  // Stable custom links are preserved on disk even when their point is
  // hidden or removed; the suspension graph must ignore those constraints.
  {
    const { setCustomObjectRegistry } =
      await server.ssrLoadModule('/src/entities/project/catalog/customObjectRegistry.ts')
    const deckPoint = { id: 'deck', label: 'Крепление к площадке', pos: [0, 0, 0] }
    const framePoint = { id: 'frame', label: 'Крепление к раме', pos: [0, 0, 10] }
    const def = {
      id: 'payload', name: 'Шаблон груза', date: 1, defaultColor: '#ffbe18', items: [], parts: [],
      paramDefs: [{ key: 'visible', label: 'Видимость', kind: 'toggle', defaultValue: 1, min: 0, max: 1 }],
      bindings: [{ id: 'deck-visible', paramKey: 'visible', targetKind: 'snapPoint', targetId: deckPoint.id, targetProp: 'visible' }],
      snapPoints: [deckPoint, framePoint],
    }
    const swingarm = createSceneObject('rear_swingarm', [], { pos: [500, 0, 240], params: { length: 510 } })
    setCustomObjectRegistry([def])
    const payload = createSceneObject('custom', [], {
      name: 'Груз на маятнике', customId: def.id, pos: snap(swingarm, 'Площадка (верх)').toArray(),
    })
    const frame = line('frame', [[200, 0, 200], [400, 0, 200]])
    const deckLink = {
      id: 'custom-deck',
      a: { kind: 'object', id: swingarm.id, node: 'Площадка (верх)' },
      b: { kind: 'object', id: payload.id, node: deckPoint.label, snapId: 'point:deck' },
    }
    const frameLink = {
      id: 'custom-frame',
      a: { kind: 'part', id: frame.id, node: 'mid' },
      b: { kind: 'object', id: payload.id, node: framePoint.label, snapId: 'point:frame' },
    }
    const cfg = { ...defaultKinematicsConfig(), enabled: true, rearLeft: 85, rearRight: 85 }
    const movedAlong = (template, obj, links) => {
      setCustomObjectRegistry([template])
      const before = JSON.stringify({ obj, links })
      const { objects, telemetry } = solveSuspensionKinematics([swingarm, obj], [frame], links, cfg)
      assert.notDeepEqual(objects[0].rot, swingarm.rot)
      assert.equal(JSON.stringify({ obj, links }), before, 'inspection must not modify the stored graph')
      const moved = distance(objects[1].pos, obj.pos) > 1
      assert.equal(Boolean(telemetry[0].attachedNames?.includes(obj.name)), moved)
      return moved
    }
    try {
      assert.equal(movedAlong(def, payload, [deckLink]), true)
      assert.equal(movedAlong(def, { ...payload, params: { visible: 0 } }, [deckLink]), false)
      assert.equal(movedAlong({
        ...def, bindings: [], snapPoints: [{ ...deckPoint, id: 'replacement' }, framePoint],
      }, payload, [deckLink]), false, 'a new point with the same label does not restore the old constraint')
      assert.equal(movedAlong(def, payload, [deckLink, frameLink]), false, 'an active frame link anchors its payload')
      assert.equal(movedAlong({ ...def, snapPoints: [deckPoint] }, payload, [deckLink, frameLink]), true,
        'an unavailable frame point does not anchor a valid moving payload')
    } finally {
      setCustomObjectRegistry([])
    }
  }

  // A zero-motion handle click used to disconnect both shocks. Exercise the
  // real pointer calculation and commit path without creating a WebGL context.
  const { View } = await server.ssrLoadModule('/src/widgets/editor/lib/view.ts')
  const shock = createSceneObject('shock', [], { params: { length: 330 } })
  let result
  const view = Object.assign(Object.create(View.prototype), {
    state: {
      selected: new Set([shock.id]), parts: [], objects: [shock], plane: 'XZ', snap: false,
      links: [], status() {}, edit(_parts, objects) { result = objects[0] },
    },
    motion: { rotate: false, point: 1, delta: new Vector3(), axis: 2, start: new Vector2() },
    rig: { pixelsPerUnit: () => 1 }, pos: new Vector2(), moveGuide: new Group(), snapGuide: new Group(), marker: {},
    clear() {}, rebuild() {}, screen: (v) => new Vector2(v.x, v.z),
  })
  view.finish()
  assert.equal(result, undefined)
  view.motion.value = '35'
  view.apply()
  view.finish()
  close(result.params.length, 365)
  close(snap(result, 'Нижн. ухо').distanceTo(snap(shock, 'Нижн. ухо')), 0)

  const { buildAssemblyParts, rearSwingarmLayout } = await server.ssrLoadModule('/src/entities/project/catalog/assemblies.ts')
  const { getCatalogEntry, sliderBounds, validateObjectParams } = await server.ssrLoadModule('/src/entities/project/catalog/sceneObjects.ts')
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

  // Parametric node handles for a_arm: YZ-only (no X axis), independent base/pivot dragging & View integration
  const { objectHasNodeHandles, objectNodeHandles, applyObjectNodeDrag, projectDeltaOntoHandle } =
    await server.ssrLoadModule('/src/entities/project/geometry/objectHandles.ts')
  for (const side of [0, 1]) {
    const sign = side === 1 ? -1 : 1
    const baseArm = createSceneObject('a_arm', [], {
      pos: [-920, sign * 125, 315],
      params: {
        mode: 2, side, reach: 240, upperReach: 220, pivotWidth: 160, armSpacing: 100,
        armAngle: -15, tubeDiameter: 25, shockOffset: 120, withHub: 1, hubLength: 60,
        frameMounts: 2, mountDepth: 30, upperMountDepth: 0, upperMountOffsetY: 0,
      },
    })
    assert.equal(objectHasNodeHandles(baseArm), true)
    const handles = objectNodeHandles(baseArm)
    assert.ok(handles.length >= 6)
    for (const h of handles) {
      assert.ok(h.axes.length >= 1 && h.axes.length <= 2)
      for (const a of h.axes) {
        assert.ok(Math.abs(a.x) < 1e-6, `Expected no X axis on ${h.label}, got ${a.x}`)
      }
      const xOnly = projectDeltaOntoHandle(h, new Vector3(42, 0, 0))
      close(xOnly.length(), 0)
    }

    // 1. Lower weld base & pivot move lower arm + bracket rigidly in Y/Z with ZERO metal stretching
    const lowerBase0 = snap(baseArm, 'База к раме низ')
    const upperBase0 = snap(baseArm, 'База к раме верх')
    const upPivot0 = snap(baseArm, 'Крепление верх')
    const lowPivot0 = snap(baseArm, 'Крепление низ')
    const lowBaseDrag = applyObjectNodeDrag(baseArm, 'База к раме низ', new Vector3(0, -sign * 25, 0))
    assert.ok(lowBaseDrag)
    close(lowBaseDrag.obj.params.mountDepth, 30)
    close(lowBaseDrag.obj.params.upperMountDepth, 0)
    close(lowBaseDrag.obj.params.reach, 240)
    close(lowBaseDrag.obj.params.upperReach, 220)
    close(lowBaseDrag.obj.params.armAngle, -15)
    close(snap(lowBaseDrag.obj, 'База к раме низ').distanceTo(lowerBase0.clone().add(new Vector3(0, -sign * 25, 0))), 0)
    close(snap(lowBaseDrag.obj, 'Крепление низ').distanceTo(lowPivot0.clone().add(new Vector3(0, -sign * 25, 0))), 0)
    close(snap(lowBaseDrag.obj, 'База к раме верх').distanceTo(upperBase0), 0)
    close(snap(lowBaseDrag.obj, 'Крепление верх').distanceTo(upPivot0), 0)

    // 2. Upper weld base & pivot move upper arm + bracket rigidly in Y/Z with ZERO metal stretching
    const upBaseDrag = applyObjectNodeDrag(baseArm, 'База к раме верх', new Vector3(0, -sign * 20, 0))
    assert.ok(upBaseDrag)
    close(upBaseDrag.obj.params.mountDepth, 30)
    close(upBaseDrag.obj.params.upperMountDepth, 0)
    close(upBaseDrag.obj.params.reach, 240)
    close(upBaseDrag.obj.params.upperReach, 220)
    close(upBaseDrag.obj.params.armAngle, -15)
    close(snap(upBaseDrag.obj, 'База к раме верх').distanceTo(upperBase0.clone().add(new Vector3(0, -sign * 20, 0))), 0)
    close(snap(upBaseDrag.obj, 'Крепление верх').distanceTo(upPivot0.clone().add(new Vector3(0, -sign * 20, 0))), 0)
    close(snap(upBaseDrag.obj, 'База к раме низ').distanceTo(lowerBase0), 0)
    close(snap(upBaseDrag.obj, 'Крепление низ').distanceTo(lowPivot0), 0)

    // 3. Lower pivot outward along Y -> arm + bracket move rigidly, metal lengths UNCHANGED, upper arm stays fixed
    const lowPivotDrag = applyObjectNodeDrag(baseArm, 'Крепление низ', new Vector3(0, sign * 20, 0))
    assert.ok(lowPivotDrag)
    close(lowPivotDrag.obj.params.mountDepth, 30)
    close(lowPivotDrag.obj.params.upperMountDepth, 0)
    close(lowPivotDrag.obj.params.reach, 240)
    close(lowPivotDrag.obj.params.upperReach, 220)
    close(lowPivotDrag.obj.params.armAngle, -15)
    close(snap(lowPivotDrag.obj, 'Крепление низ').distanceTo(lowPivot0.clone().add(new Vector3(0, sign * 20, 0))), 0)
    close(snap(lowPivotDrag.obj, 'База к раме низ').distanceTo(lowerBase0.clone().add(new Vector3(0, sign * 20, 0))), 0)
    close(snap(lowPivotDrag.obj, 'Крепление верх').distanceTo(upPivot0), 0)
    close(snap(lowPivotDrag.obj, 'База к раме верх').distanceTo(upperBase0), 0)

    // 4. Upper pivot outward along Y & up along Z -> upper arm + bracket move rigidly, ALL steel lengths (including knuckle spine!) UNCHANGED, lower stays fixed
    const upPivotDrag = applyObjectNodeDrag(baseArm, 'Крепление верх', new Vector3(0, sign * 15, 20))
    assert.ok(upPivotDrag)
    close(upPivotDrag.obj.params.upperMountOffsetY, 15)
    close(upPivotDrag.obj.params.armSpacing, 120)
    close(upPivotDrag.obj.params.upperMountDepth, 0)
    close(upPivotDrag.obj.params.mountDepth, 30)
    close(upPivotDrag.obj.params.reach, 240)
    close(upPivotDrag.obj.params.upperReach, 220)
    close(upPivotDrag.obj.params.armAngle, -15)
    close(upPivotDrag.obj.params.knuckleHeight, 100)
    close(upPivotDrag.obj.params.knuckleDeltaY, -20)
    close(snap(upPivotDrag.obj, 'Крепление верх').y - upPivot0.y, sign * 15)
    close(snap(upPivotDrag.obj, 'Крепление верх').z - upPivot0.z, 20)
    close(snap(upPivotDrag.obj, 'База к раме верх').y - upperBase0.y, sign * 15)
    close(snap(upPivotDrag.obj, 'Крепление низ').distanceTo(lowPivot0), 0)

    // 4b. Lower pivot dragged DOWN by 40 mm -> armSpacing grows to 140, gold knuckle height stays locked at 100 mm!
    const lowDownDrag = applyObjectNodeDrag(baseArm, 'Крепление низ', new Vector3(0, 0, -40))
    assert.ok(lowDownDrag)
    close(lowDownDrag.obj.params.armSpacing, 140)
    close(lowDownDrag.obj.params.knuckleHeight, 100)
    close(lowDownDrag.obj.params.knuckleDeltaY, -20)
    close(lowDownDrag.obj.params.reach, 240)
    close(lowDownDrag.obj.params.upperReach, 220)
    close(lowDownDrag.obj.params.mountDepth, 30)
    close(snap(lowDownDrag.obj, 'Крепление низ').z, lowPivot0.z - 40)
    close(snap(lowDownDrag.obj, 'Крепление верх').z, upPivot0.z)

    // 5. Move lower base/pivot up along Z -> lower moves up, upper stays at same Z
    const lowZDrag = applyObjectNodeDrag(baseArm, 'База к раме низ', new Vector3(0, 0, 15))
    assert.ok(lowZDrag)
    close(lowZDrag.obj.params.armSpacing, 85)
    close(snap(lowZDrag.obj, 'Крепление верх').z, upPivot0.z)
    close(snap(lowZDrag.obj, 'База к раме низ').z, lowerBase0.z + 15)

    // 6. Move shock ear along lower arm
    const rad = (-15 * Math.PI) / 180
    const armDir = new Vector3(0, sign * Math.cos(rad), Math.sin(rad))
    const shockDrag = applyObjectNodeDrag(baseArm, 'Ухо аморта', armDir.clone().multiplyScalar(25))
    assert.ok(shockDrag)
    close(shockDrag.obj.params.shockOffset, 145)

    // 7. Move kingpin outward along Y & upward along Z -> pure rigid 4-bar arc (armAngle only, ZERO steel stretching!)
    const kpDrag = applyObjectNodeDrag(baseArm, 'Ось кулака', new Vector3(0, sign * 30, 0))
    assert.ok(kpDrag)
    close(kpDrag.obj.params.reach, 240)
    close(kpDrag.obj.params.upperReach, 220)
    close(kpDrag.obj.params.mountDepth, 30)
    close(kpDrag.obj.params.hubLength, 60)
    assert.ok(kpDrag.obj.params.armAngle > baseArm.params.armAngle)
    const kpZ = applyObjectNodeDrag(baseArm, 'Ось кулака', new Vector3(0, 0, 30))
    assert.ok(kpZ && kpZ.obj.params.armAngle > baseArm.params.armAngle)
    close(kpZ.obj.params.reach, 240)
    close(kpZ.obj.params.upperReach, 220)

    // 8. Move hub along spindle
    const hubH = handles.find((h) => h.label === 'Ступица 4×110')
    assert.ok(hubH)
    const hubDrag = applyObjectNodeDrag(baseArm, 'Ступица 4×110', hubH.axes[0].clone().multiplyScalar(15))
    assert.ok(hubDrag)
    close(hubDrag.obj.params.hubLength, 75)

    // 9. Kinematics still holds with non-zero upperMountOffsetY
    const offsetArm = { ...baseArm, params: { ...baseArm.params, upperMountOffsetY: 20, upperMountDepth: 50 } }
    assert.equal(validateObjectParams('a_arm', offsetArm.params), null)
    const hubOff0 = snap(offsetArm, 'Ступица 4×110')
    for (const bump of [-35, 0, 45]) {
      const res = solveSuspensionKinematics([offsetArm], [], [], {
        ...defaultKinematicsConfig(), enabled: true, frontLeft: bump, frontRight: bump, rearLeft: bump, rearRight: bump,
      })
      close(snap(res.objects[0], 'Ступица 4×110').z - hubOff0.z, bump)
      close(snap(res.objects[0], 'База к раме верх').distanceTo(snap(offsetArm, 'База к раме верх')), 0)
    }
  }

  // 10. View integration check: dragging a linked base node does NOT drag the whole object or linked bracket
  const testArm = createSceneObject('a_arm', [], {
    pos: [-900, 120, 300],
    params: { mode: 2, side: 0, reach: 220, upperReach: 200, armSpacing: 100, mountDepth: 30, frameMounts: 2, withHub: 1 },
  })
  const basePt = snap(testArm, 'База к раме низ')
  const testBracket = createSceneObject('bracket', [], { pos: basePt.toArray() })
  const testLinks = [{
    id: 'lnk-base',
    a: { kind: 'object', id: testArm.id, node: 'База к раме низ' },
    b: { kind: 'object', id: testBracket.id, node: 'База сварки' },
  }]
  const baseIdx = objectNodeHandles(testArm).findIndex((h) => h.label === 'База к раме низ')
  let committedObjects
  const armView = Object.assign(Object.create(View.prototype), {
    state: {
      selected: new Set([testArm.id]), parts: [], objects: [testArm, testBracket],
      plane: 'YZ', snap: false, moveTarget: 'node', active: baseIdx, links: testLinks,
      status() {}, message() {},
      edit(_parts, objects) { committedObjects = objects },
    },
    motion: {
      rotate: false, point: baseIdx, delta: new Vector3(), axis: -1,
      customAxis: new Vector3(0, 1, 0), axisLabel: 'Лок. Y', value: '-20',
      start: new Vector2(),
    },
    rig: { pixelsPerUnit: () => 1 }, pos: new Vector2(), moveGuide: new Group(), snapGuide: new Group(), marker: {},
    clear() {}, rebuild() {}, screen: (v) => new Vector2(v.y, v.z),
  })
  assert.equal(armView.moveAxes().axes.length, 2)
  assert.ok(armView.moveAxes().axes.every((a) => Math.abs(a.x) < 1e-6))
  armView.apply()
  armView.finish()
  assert.ok(committedObjects)
  close(committedObjects[0].params.mountDepth, 30)
  close(committedObjects[0].params.reach, 220)
  close(committedObjects[0].params.upperReach, 200)
  close(committedObjects[0].pos[1], 100)
  close(committedObjects[0].params.upperMountOffsetY, 20)
  close(new Vector3(...committedObjects[1].pos).distanceTo(new Vector3(...testBracket.pos)), 0)

  console.log('Suspension linkage OK')
} finally {
  await server.close()
}
