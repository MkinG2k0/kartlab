import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

const server = await createServer({
  configFile: false,
  resolve: { alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) } },
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})

try {
  const { splitPartBySymmetry, mirrorOrSplitParts, joinParts, simplifyCollinearPath } =
    await server.ssrLoadModule('/src/entities/project/geometry/pen.ts')
  const { syncAll, mirrorPart, validPart, transform } = await server.ssrLoadModule('/src/entities/project/model/model.ts')
  const { adaptiveMoveStep, adaptiveAngleStep } = await server.ssrLoadModule('/src/widgets/editor/lib/view.ts')
  const { createSceneObject } = await server.ssrLoadModule('/src/entities/project/catalog/sceneObjects.ts')
  const { buildParamHoverGuide, buildPartParamHoverGuide } = await server.ssrLoadModule('/src/entities/project/ui/paramGuide.ts')
  const { Vector3 } = await import('three')

  const baseProfile = { round: false, w: 31.75, h: 31.75, t: 2, color: '#3b4252' }

  // 1. Closed symmetric 8-node frame loop (like MF-BottomLoop) crossing Y = 0
  const loop = {
    id: 'loop-1',
    name: 'Нижний контур рамы MF',
    ...baseProfile,
    pts: [
      [338.21, -187.69, 313.61],
      [338.21, 187.69, 313.61],
      [168.4, 285.75, 313.61],
      [-118.4, 285.75, 313.61],
      [-747.64, 140.4, 313.61],
      [-747.64, -140.4, 313.61],
      [-118.4, -285.75, 313.61],
      [168.4, -285.75, 313.61],
    ],
    knots: Array.from({ length: 8 }, () => ({})),
    closed: true,
  }
  assert.equal(mirrorPart(loop, 1, [0, 0, 0]), null)

  // Add a post pinned to a +Y node and a skid plate referencing loop-1
  const post = {
    id: 'post-1',
    name: 'Стойка',
    ...baseProfile,
    pts: [
      [168.4, 285.75, 313.61],
      [168.4, 285.75, 600],
    ],
  }
  const pins = [{ id: 'pin-1', nodes: [{ part: 'loop-1', index: 2 }, { part: 'post-1', index: 0 }] }]
  const objects = [{ id: 'skid-1', name: 'Пол', category: 'object', type: 'skid_plate', pos: [0, 0, 0], rot: [0, 0, 0], params: {}, color: '#aaa', sourcePartIds: ['loop-1'] }]
  const joints = [{ mode: 'mitre', gap: 0, caps: false, ids: ['loop-1', 'post-1'] }]

  const splitRes = mirrorOrSplitParts([loop, post], new Set(['loop-1']), 1, [0, 0, 0], {
    pins,
    objects,
    joints,
  })
  assert.equal(splitRes.splitCount, 1)
  assert.equal(splitRes.twins.length, 1)
  const primary = splitRes.parts.find((x) => x.id === 'loop-1')
  const twin = splitRes.twins[0]
  assert.ok(primary && twin)
  assert.equal(validPart(primary), true)
  assert.equal(validPart(twin), true)
  assert.equal(primary.closed, false)
  assert.equal(twin.closed, false)
  assert.equal(primary.mirror.peer, twin.id)
  assert.equal(twin.mirror.peer, primary.id)
  // Both halves start and end on Y = 0
  assert.ok(Math.abs(primary.pts[0][1]) < 1e-6 && Math.abs(primary.pts.at(-1)[1]) < 1e-6)
  assert.ok(Math.abs(twin.pts[0][1]) < 1e-6 && Math.abs(twin.pts.at(-1)[1]) < 1e-6)
  // Moving a node on primary mirrors onto twin via syncAll
  const editedPrimary = {
    ...primary,
    pts: primary.pts.map((pt, i) => (i === 2 ? [pt[0], pt[1] + 25, pt[2]] : pt)),
  }
  const synced = syncAll(
    splitRes.parts.map((x) => (x.id === primary.id ? editedPrimary : x)),
    splitRes.parts,
    splitRes.pins,
    new Set([primary.id]),
  )
  const syncedTwin = synced.find((x) => x.id === twin.id)
  assert.ok(Math.abs(syncedTwin.pts[2][1] - (-editedPrimary.pts[2][1])) < 1e-4)
  // Pin on +Y node was preserved on primary (the +Y half)
  assert.ok(splitRes.pins[0].nodes.some((n) => n.part === primary.id && n.index === 2))
  // Skid plate & joint rule include both halves
  assert.deepEqual(splitRes.objects[0].sourcePartIds, [primary.id, twin.id])
  assert.deepEqual(splitRes.joints[0].ids, [primary.id, twin.id, 'post-1'])
  // Re-merging primary + twin restores an 8-node closed loop
  const remerged = simplifyCollinearPath(joinParts([primary, twin]))
  assert.equal(remerged.closed, true)
  assert.equal(remerged.pts.length, 8)

  // 2. Open symmetric U-contour crossing Y = 0
  const openU = {
    id: 'open-u',
    name: 'Портал',
    ...baseProfile,
    pts: [
      [-100, -200, 0],
      [0, -200, 0],
      [0, 200, 0],
      [-100, 200, 0],
    ],
    knots: [{}, {}, {}, {}],
    closed: false,
  }
  const openSplit = splitPartBySymmetry(openU, 1, [0, 0, 0])
  assert.ok(openSplit)
  assert.equal(openSplit.primary.pts.length, 3)
  assert.equal(openSplit.twin.pts.length, 3)
  assert.equal(openSplit.primary.mirror.peer, openSplit.twin.id)

  // 3. Symmetric cubic Bezier curve crossing Y = 0
  const curve = {
    id: 'curve-1',
    name: 'Дуга',
    ...baseProfile,
    pts: [
      [0, -150, 0],
      [100, 0, 0],
      [100, 0, 0],
      [0, 150, 0],
    ],
  }
  const curveSplit = splitPartBySymmetry(curve, 1, [0, 0, 0])
  assert.ok(curveSplit)
  assert.equal(validPart(curveSplit.primary), true)
  assert.equal(validPart(curveSplit.twin), true)
  assert.ok(Math.abs(curveSplit.primary.pts.at(-1)[1]) < 1e-6)
  assert.ok(curveSplit.primary.pts.at(-1)[0] > 70)

  // 4. Flat part lying inside the symmetry plane returns null
  const flatInPlane = {
    id: 'flat-1',
    name: 'Центральная балка',
    ...baseProfile,
    pts: [
      [-200, 0, 0],
      [200, 0, 0],
    ],
  }
  assert.equal(splitPartBySymmetry(flatInPlane, 1, [0, 0, 0]), null)

  // 5. Multi-node transform (translate & rotate a subset of nodes around their centroid)
  const rect = {
    id: 'rect-1',
    name: 'Рамка',
    ...baseProfile,
    pts: [
      [0, 0, 0],
      [200, 0, 0],
      [200, 100, 0],
      [0, 100, 0],
    ],
    knots: [{}, {}, {}, {}],
    closed: true,
  }
  const movedSubset = transform([rect], new Set(['rect-1']), new Vector3(10, 20, 30), undefined, 0, new Set([0, 1]))[0]
  assert.deepEqual(movedSubset.pts[0], [10, 20, 30])
  assert.deepEqual(movedSubset.pts[1], [210, 20, 30])
  assert.deepEqual(movedSubset.pts[2], [200, 100, 0])
  assert.deepEqual(movedSubset.pts[3], [0, 100, 0])
  const rotSubset = transform([rect], new Set(['rect-1']), new Vector3(), new Vector3(0, 0, 1), 90, new Set([0, 1]))[0]
  assert.ok(Math.abs(rotSubset.pts[0][0] - 100) < 1e-6 && Math.abs(rotSubset.pts[0][1] - -100) < 1e-6)
  assert.ok(Math.abs(rotSubset.pts[1][0] - 100) < 1e-6 && Math.abs(rotSubset.pts[1][1] - 100) < 1e-6)

  // 6. Adaptive zoom-based move & angle steps
  assert.equal(adaptiveMoveStep(10, 0.55), 10)
  assert.ok(adaptiveMoveStep(10, 6) < 10)
  assert.ok(adaptiveMoveStep(10, 30) < adaptiveMoveStep(10, 6))
  assert.ok(adaptiveMoveStep(10, 0.1) > 10)
  assert.equal(adaptiveAngleStep(0.55), 5)
  assert.ok(adaptiveAngleStep(12) < 5)
  assert.ok(adaptiveAngleStep(0.15) > 5)

  // 7. Hover parameter guide isolation for SceneObjects and Parts
  const swObj = createSceneObject('rear_swingarm', [], { params: { length: 520, shockOffset: 170, extraCrossOffset: 0 } })
  const extraGuide = buildParamHoverGuide(swObj, 'extraCrossOffset')
  assert.ok(extraGuide && extraGuide.group.children.length === 1)
  assert.equal(extraGuide.label, 'Доп. поперечина X')
  const shockGuide = buildParamHoverGuide(swObj, 'shockOffset')
  assert.ok(shockGuide && shockGuide.group.children.length > 0)
  assert.ok(Math.abs(shockGuide.worldFocus.x - 170) < 25)
  const partGuide = buildPartParamHoverGuide([rect], 'w')
  assert.ok(partGuide && partGuide.group.children.length >= 3)

  // Offset & rotated SceneObject hover guide must stay at the object's world position (no double transform)
  const wheelObj = createSceneObject('wheel', [], {
    pos: [-922.3, -583.2, 368.9],
    rot: [0, 0, 180],
    params: { diameter: 457.3, width: 241.5, rimDiameter: 222, hubDiameter: 110, offset: -25, bolts: 4 },
  })
  const wheelGuide = buildParamHoverGuide(wheelObj, 'diameter')
  assert.ok(wheelGuide && wheelGuide.group.children.length >= 2)
  wheelGuide.group.updateMatrixWorld(true)
  assert.ok(wheelGuide.worldFocus.distanceTo(new Vector3(-922.3, -583.2, 368.9)) < 1e-3)
  for (const child of wheelGuide.group.children) {
    const childWorld = new Vector3().setFromMatrixPosition(child.matrixWorld)
    assert.ok(childWorld.distanceTo(new Vector3(-922.3, -583.2, 368.9)) < 1e-3)
  }

  // armAngle hover guide at 0 deg uses a clearly visible angular delta
  const armObj = createSceneObject('a_arm', [], { pos: [-820, -217, 175], params: { side: 1, armAngle: 0 } })
  const armGuide = buildParamHoverGuide(armObj, 'armAngle')
  assert.ok(armGuide && armGuide.group.children.length > 0)
  assert.equal(armGuide.label, 'Угол рычагов')
  assert.ok(armGuide.worldFocus.x < -700 && armGuide.worldFocus.y < -217)

  console.log('Symmetry split tests passed')
} finally {
  await server.close()
}
