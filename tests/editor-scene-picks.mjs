import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const server = await createServer({
  configFile: false,
  resolve: {
    alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) },
  },
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})

try {
  const { linkScenePick, toggleSkidPlateBoundary } = await server.ssrLoadModule(
    '/src/features/edit-project/model/scenePickCommands.ts',
  )
  const { driveTarget, base, resolveLinkNodePos } = await server.ssrLoadModule(
    '/src/entities/project/index.ts',
  )
  const {
    centers,
    createSceneObject,
    setCustomObjectRegistry,
    shockEndpoints,
  } = await server.ssrLoadModule('/src/entities/project/catalog.ts')
  const { resolveSkidPlateFrame } = await server.ssrLoadModule(
    '/src/entities/project/geometry.ts',
  )
  const pick = (kind, id) => ({ kind, id })
  const beam = (id, name, pts) => ({ ...base, id, name, pts })

  const chain = createSceneObject('chain', [])
  const first = createSceneObject('sprocket', [])
  const second = createSceneObject('rear_axle', [])
  const items = [chain, first, second]
  const beforeItems = structuredClone(items)
  const firstLink = linkScenePick(
    { parts: [] },
    items,
    chain,
    pick('object', first.id),
    { keepPosition: false },
  )
  assert.equal(
    firstLink.change.objects,
    undefined,
    'chain geometry is recalculated by the project commit',
  )
  assert.equal(
    driveTarget(firstLink.change.links, chain.id, centers[0]).id,
    first.id,
  )
  const linked = { parts: [], links: firstLink.change.links }
  assert.deepEqual(
    linkScenePick(linked, items, chain, pick('object', first.id), {
      keepPosition: false,
    }),
    {
      notice: 'Выберите другую звезду для второго центра',
    },
  )
  const secondLink = linkScenePick(
    linked,
    items,
    chain,
    pick('object', second.id),
    { keepPosition: true },
  ).change.links
  assert.equal(driveTarget(secondLink, chain.id, centers[0]).id, first.id)
  assert.equal(
    driveTarget(secondLink, chain.id, centers[1]).node,
    'Звезда (центр)',
  )
  assert.deepEqual(
    items,
    beforeItems,
    'pick commands must not mutate scene objects',
  )

  const template = {
    id: 'template',
    name: 'Шаблон',
    date: 1,
    defaultColor: '#ffbe18',
    items: [],
    parts: [],
    paramDefs: [],
    bindings: [],
    snapPoints: [{ id: 'anchor', label: 'Точка', pos: [20, 50, 100] }],
  }
  setCustomObjectRegistry([template])
  const custom = createSceneObject('custom', [], { customId: template.id })
  const box = createSceneObject('box', [], { pos: [20, 50, 100] })
  const fixed = linkScenePick(
    { parts: [] },
    [custom, box],
    custom,
    pick('object', box.id),
    { keepPosition: true },
  )
  assert.match(fixed.notice, /Закреплено без сдвига/)
  assert.equal(fixed.change.objects, undefined)
  assert.equal(
    [fixed.change.links[0].a, fixed.change.links[0].b].find(
      (end) => end.id === custom.id,
    ).snapId,
    'point:anchor',
  )

  const paired = (item) => {
    const peer = item.id + '-mirror'
    const mirror = { axis: 1, origin: [0, 0, 0] }
    return [{ ...item, mirror: { ...mirror, peer } }, {
      ...item, id: peer, mirror: { ...mirror, peer: item.id },
    }]
  }
  const [left, right] = paired(custom)
  const [socket, otherSocket] = paired(createSceneObject('custom', [], { customId: template.id }))
  const pairedObjects = [left, right, socket, otherSocket]
  const mirroredSnap = linkScenePick({ parts: [] }, pairedObjects, left, pick('object', socket.id), { keepPosition: true })
  const twinLink = mirroredSnap.change.links.find(l => l.a.id === right.id)
  assert.deepEqual(twinLink.a, { kind: 'object', id: right.id, node: 'Точка', snapId: 'point:anchor' })
  assert.deepEqual(twinLink.b, { kind: 'object', id: otherSocket.id, node: 'Точка', snapId: 'point:anchor' })
  setCustomObjectRegistry([{ ...template, snapPoints: [{ ...template.snapPoints[0], label: 'Другая подпись' }] }])
  for (const end of [twinLink.a, twinLink.b])
    assert.deepEqual(resolveLinkNodePos(end, pairedObjects, []).toArray(), [20, 50, 100])
  setCustomObjectRegistry([template])

  for (const [node, from, to] of [
    [0, [20, 50, 100], [220, 50, 100]],
    [1, [-180, 50, 100], [20, 50, 100]],
    ['mid', [-80, 50, 100], [120, 50, 100]],
  ]) {
    const [frame, framePeer] = paired(beam('frame', 'Рама', [from, to]))
    const bound = linkScenePick({ parts: [frame, framePeer] }, [left, right], left, pick('part', frame.id), { keepPosition: true })
    const mirrored = bound.change.links.find(l => l.a.id === right.id)
    assert.equal(mirrored.a.snapId, 'point:anchor')
    assert.deepEqual(mirrored.b, { kind: 'part', id: framePeer.id, node })
  }

  const shock = createSceneObject('shock', [])
  const [unmoved, top] = shockEndpoints(shock)
  const rail = beam('rail', 'Рама', [
    top
      .clone()
      .setX(top.x - 100)
      .toArray(),
    top
      .clone()
      .setX(top.x + 120)
      .toArray(),
  ])
  const old = structuredClone(shock)
  const fitted = linkScenePick(
    { parts: [rail] },
    [shock],
    shock,
    pick('part', rail.id),
    { keepPosition: false, activeNode: 1 },
  )
  assert.match(fitted.notice, /Верх. ухо/)
  assert.deepEqual(shock, old)
  const [bottomNow] = shockEndpoints(fitted.change.objects[0])
  assert.ok(
    bottomNow.distanceTo(unmoved) < 1e-3,
    'linking one eye does not move the opposite eye',
  )
  const [link] = fitted.change.links
  assert.ok(
    resolveLinkNodePos(link.a, fitted.change.objects, [rail]).distanceTo(
      resolveLinkNodePos(link.b, fitted.change.objects, [rail]),
    ) < 0.1,
  )

  const contour = {
    ...beam('contour', 'Контур', [
      [-300, -120, 0],
      [300, -220, 0],
      [300, 220, 0],
      [-300, 120, 0],
    ]),
    closed: true,
    knots: [{}, {}, {}, {}],
  }
  const plate = createSceneObject('skid_plate', [], { pos: [101, 202, 303] })
  const added = toggleSkidPlateBoundary(plate, contour.id, [contour], [plate])
  assert.equal(added.notice, 'Добавлена граница «Контур» (1)')
  assert.deepEqual(added.change.objects[0].sourcePartIds, [contour.id])
  assert.deepEqual(
    added.change.objects[0].pos,
    resolveSkidPlateFrame(added.change.objects[0], [contour]).origin,
  )
  const removed = toggleSkidPlateBoundary(
    added.change.objects[0],
    contour.id,
    [contour],
    added.change.objects,
  )
  assert.equal(removed.notice, 'Убрана граница «Контур» (0)')
  assert.equal(removed.change.objects[0].sourcePartIds, undefined)
  assert.deepEqual(
    removed.change.objects[0].pos,
    added.change.objects[0].pos,
    'removing last source leaves the last placement unchanged',
  )
  assert.deepEqual(plate.pos, [101, 202, 303])
  console.log(
    'Команды 3D-сцены: выбор звёзд, стабильная привязка без сдвига, ушко амортизатора и граница пластины проверены',
  )
} finally {
  await server.close()
}
