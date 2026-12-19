import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, Raycaster, Vector2, Vector3 } from 'three'
import { createServer } from 'vite'

const server = await createServer({
  configFile: false,
  resolve: { alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) } },
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})

try {
  const { planDrawingSnap } = await server.ssrLoadModule('/src/widgets/editor/lib/drawingSnap.ts')
  const { nearestHandleAt, partControlAt, sceneItemAtRay } = await server.ssrLoadModule(
    '/src/widgets/editor/lib/scenePicking.ts',
  )

  const screen = (value) => new Vector2(value.x, value.y)
  const options = {
    plane: 'XY',
    height: 7,
    axis: -1,
    enabled: true,
    step: 10,
    cursor: new Vector2(23, 3),
    findTarget: () => undefined,
    screen,
    cameraDirection: () => new Vector3(0, 0, -1),
    projectOnRay: () => 24,
    planeHit: (_cursor, h) => ({ point: new Vector3(26, -13, h), planeAxis: 2 }),
  }

  assert.deepEqual(planDrawingSnap(options).point.toArray(), [30, -10, 7])
  const free = planDrawingSnap({
    ...options,
    enabled: false,
    findTarget: () => assert.fail('Snap target lookup must be bypassed while free drawing'),
  })
  assert.deepEqual(free.point.toArray(), [26, -13, 7])
  assert.equal(free.marker, undefined)

  const ref = [0, 0, 12]
  const autoAxis = planDrawingSnap({
    ...options,
    draftEnd: ref,
    planeHit: () => assert.fail('A near axis must win before falling back to the workplane'),
  })
  assert.deepEqual(autoAxis.point.toArray(), [20, 0, 12])
  assert.equal(autoAxis.axisGuide.axis, 0)
  assert.deepEqual(autoAxis.elevation.to.toArray(), [0, 0, 7])

  const corner = { point: new Vector3(13.5, 65, 50), id: 'beam', label: 'Угол', kind: 'corner' }
  const guided = planDrawingSnap({
    ...options,
    draftEnd: ref,
    axis: 0,
    findTarget: () => corner,
    projectOnRay: () => assert.fail('Existing hit must be projected onto the locked axis'),
  })
  assert.deepEqual(guided.point.toArray(), [13.5, 0, 12])
  assert.equal(guided.marker.label, 'Угол · X')
  assert.deepEqual(guided.highlight, { id: 'beam', label: 'Угол' })
  assert.equal(guided.ring.point, corner.point)
  assert.equal(guided.ring.kind, 'corner')
  const direct = planDrawingSnap({ ...options, findTarget: () => corner })
  assert.notEqual(direct.point, corner.point, 'Direct hits must not reuse mutable cached coordinates')
  assert.deepEqual(direct.point.toArray(), corner.point.toArray())

  const noPlane = planDrawingSnap({
    ...options,
    draftEnd: ref,
    heightOverride: 88,
    enabled: false,
    planeHit: (_cursor, height, point) => {
      assert.equal(height, 88)
      assert.deepEqual(point.toArray(), ref)
      return null
    },
  })
  assert.equal(noPlane.point, null)
  assert.equal(noPlane.marker, undefined)
  assert.deepEqual(noPlane.elevation.to.toArray(), [0, 0, 7])

  const part = {
    pts: [
      [0, 0, 0],
      [100, 0, 0],
    ],
    corners: [{ id: 'rounded', mode: 'fillet', start: 0, count: 2, origin: [0, 0, 0] }],
  }
  assert.deepEqual(partControlAt(part, new Vector2(0, 0), screen), { kind: 'corner', id: 'rounded' })
  assert.deepEqual(partControlAt(part, new Vector2(100, 0), screen), { kind: 'control', index: 1, anchor: 1 })
  assert.equal(partControlAt(part, new Vector2(112, 0), screen), undefined)
  assert.equal(nearestHandleAt([new Vector3(-5, 0, 0), new Vector3(5, 0, 0)], new Vector2(), screen), 0)
  assert.equal(nearestHandleAt([new Vector3(14, 0, 0)], new Vector2(), screen), -1)

  const geometry = new BoxGeometry()
  const material = new MeshBasicMaterial()
  try {
    const mesh = new Mesh(geometry, material)
    mesh.userData.id = 'mesh'
    const root = new Group().add(mesh)
    const ray = new Raycaster(new Vector3(0, 0, 10), new Vector3(0, 0, -1))
    const guide = () => ({ id: 'guide' })
    assert.equal(sceneItemAtRay(ray, root, guide), 'guide')
    assert.equal(
      sceneItemAtRay(ray, root, () => assert.fail('Item measurement must prefer mesh'), 'mesh'),
      'mesh',
    )
    ray.ray.origin.x = 5
    assert.equal(sceneItemAtRay(ray, root, guide, 'mesh'), 'guide')
  } finally {
    geometry.dispose()
    material.dispose()
  }
  console.log(
    'View snap policies OK: snap guide precedence, measurements, axis guards and exact handle thresholds',
  )
} finally {
  await server.close()
}
