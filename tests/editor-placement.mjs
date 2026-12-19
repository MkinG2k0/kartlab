import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const server = await createServer({
  configFile: false,
  resolve: { alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) } },
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
try {
  const { base } = await server.ssrLoadModule('/src/entities/project/model/model.ts')
  const { createSceneObject, shockEndpoints } = await server.ssrLoadModule(
    '/src/entities/project/catalog/sceneObjects.ts',
  )
  const { createRoutePart, createDrawnPart } = await server.ssrLoadModule(
    '/src/features/edit-project/model/partCreation.ts',
  )
  const { placeSceneObject, placeByEndpoints } = await server.ssrLoadModule(
    '/src/features/edit-project/model/objectPlacement.ts',
  )
  const empty = () => ({ id: 'test', name: 'Test', date: 1, parts: [], groups: {} })
  const symmetry = { enabled: true, axis: 1, origin: [0, 0, 0] }
  const noSymmetry = { ...symmetry, enabled: false }
  const route = { kind: 'wire', diameter: 4, color: '#78b9fa', name: '   ' }
  const p = empty()
  const original = JSON.stringify(p)
  const created = createRoutePart(p, symmetry, route, [0, 100, 50])
  assert.equal(created.parts.length, 2)
  assert.equal(created.id, created.parts[0].id)
  assert.equal(created.parts[0].route, 'wire')
  assert.equal(created.parts[0].mirror.peer, created.parts[1].id)
  assert.equal(created.parts[1].mirror.peer, created.parts[0].id)
  assert.equal(JSON.stringify(p), original, 'planning must not mutate committed project')

  const drawn = createDrawnPart(
    { project: p, symmetry, profile: base, continueFromStart: false, pendingRoute: null },
    [
      [0, 100, 0],
      [300, 100, 0],
    ],
  )
  assert.equal(drawn.change.parts.length, 2)
  assert.equal(drawn.change.parts[0].name, 'Линия 1')
  assert.equal(drawn.nodeIndex, 0)
  const continued = {
    ...base,
    id: 'path',
    name: 'Pinned path',
    pts: [
      [0, 100, 0],
      [100, 100, 0],
      [200, 100, 0],
    ],
    knots: [{}, {}, {}],
  }
  const pinned = {
    ...p,
    parts: [continued],
    pins: [
      {
        id: 'pin',
        nodes: [
          { part: 'path', index: 0 },
          { part: 'path', index: 2 },
        ],
      },
    ],
  }
  const pinnedBefore = JSON.stringify(pinned)
  const extended = createDrawnPart(
    {
      project: pinned,
      symmetry: noSymmetry,
      profile: base,
      continuing: continued,
      continueFromStart: true,
      pendingRoute: null,
    },
    [
      [200, 100, 0],
      [100, 100, 0],
      [0, 100, 0],
      [-100, 100, 0],
    ],
    [{}, {}, {}, {}],
  )
  assert.deepEqual(extended.change.parts[0].pts, [
    [-100, 100, 0],
    [0, 100, 0],
    [100, 100, 0],
    [200, 100, 0],
  ])
  assert.deepEqual(
    extended.change.pins[0].nodes.map((n) => n.index),
    [1, 3],
  )
  assert.equal(extended.change.parts[0].id, 'path')
  assert.equal(extended.nodeIndex, 0)
  assert.equal(JSON.stringify(pinned), pinnedBefore)

  const host = {
    ...base,
    id: 'host',
    name: 'Host',
    pts: [
      [0, 100, 0],
      [100, 100, 0],
    ],
    mirror: { peer: 'host-r', axis: 1, origin: [0, 0, 0] },
  }
  const hostR = {
    ...host,
    id: 'host-r',
    mirror: { ...host.mirror, peer: 'host' },
    pts: [
      [0, -100, 0],
      [100, -100, 0],
    ],
  }
  const draft = createSceneObject('wheel', [])
  const link = {
    fromNode: 'Центр',
    fromSnapId: 'stable-source',
    to: { kind: 'part', id: 'host', node: 0 },
    toLabel: '1',
    toName: 'Host',
  }
  const placed = placeSceneObject(
    { project: { ...p, parts: [host, hostR] }, objects: [], symmetry },
    draft,
    [0, 100, 0],
    link,
  )
  assert.equal(placed.change.objects.length, 2)
  assert.equal(placed.change.links.length, 2)
  assert.deepEqual(
    placed.change.links.map((l) => l.b.id),
    ['host', 'host-r'],
  )
  assert.ok(placed.change.links.every((l) => l.a.snapId === 'stable-source'))
  assert.equal(placed.resetNode, true)
  assert.match(placed.noticeBeforeCommit, /^Привязано:/)

  const shock = createSceneObject('shock', [])
  const newShock = placeByEndpoints(
    { project: p, objects: [], symmetry, placing: shock, repositionId: null },
    [0, 100, 100],
    [200, 100, 300],
  )
  assert.equal(newShock.change.objects.length, 2)
  assert.equal(newShock.resetNode, true)
  const fitted = newShock.change.objects[0]
  const twin = newShock.change.objects[1]
  const [a, b] = shockEndpoints(fitted)
  assert.equal(fitted.params.length, 282.8, 'retain existing 0.1mm shock length rounding')
  assert.ok(a.distanceTo({ x: 0, y: 100, z: 100 }) < 0.025)
  assert.ok(b.distanceTo({ x: 200, y: 100, z: 300 }) < 0.025)
  assert.equal(twin.mirror.peer, fitted.id)
  const shifted = placeByEndpoints(
    {
      project: { ...p, objects: [fitted, twin] },
      objects: [fitted, twin],
      symmetry,
      repositionId: fitted.id,
    },
    [0, 150, 100],
    [200, 150, 300],
  )
  assert.equal(shifted.id, fitted.id)
  assert.equal(shifted.resetNode, false)
  assert.match(shifted.notice, /двум ушкам/)

  const chain = createSceneObject('chain', [])
  const chainPlaced = placeByEndpoints(
    { project: p, objects: [], symmetry: noSymmetry, placing: chain, repositionId: null },
    [0, 0, 100],
    [400, 0, 100],
  )
  assert.equal(chainPlaced.change.objects.length, 1)
  assert.equal(chainPlaced.resetNode, false)
  const badChain = placeByEndpoints(
    { project: p, objects: [], symmetry: noSymmetry, placing: chain, repositionId: null },
    [0, 0, 100],
    [1, 0, 100],
  )
  assert.equal(typeof badChain.error, 'string')
  assert.equal(
    placeByEndpoints(
      { project: p, objects: [], symmetry: noSymmetry, repositionId: null },
      [0, 0, 0],
      [1, 0, 0],
    ),
    undefined,
  )
  console.log(
    'Editor placement plans OK: route/draw, mirrored snaps, start extension pins, shocks and chain validation',
  )
} finally {
  await server.close()
}
