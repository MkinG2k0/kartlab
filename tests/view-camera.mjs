import assert from 'node:assert/strict'
import { Group, Raycaster, Vector2, Vector3 } from 'three'
import { createServer } from 'vite'

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
try {
  const { CameraRig } = await server.ssrLoadModule('/src/widgets/editor/lib/CameraRig.ts')
  const rig = new CameraRig()
  const camera = rig.camera
  const ray = new Raycaster()
  const near = (a, b) => assert.ok(a.distanceTo(b) < 1e-6, `${a.toArray()} ≠ ${b.toArray()}`)

  rig.resize(1000, 800)
  rig.orient('XY')
  rig.frame(new Group(), 0.75)
  const cursor = new Vector2(740, 330)
  const anchor = rig.planeHit(ray, cursor, 'XY', 0).point
  rig.zoomAt(cursor, 2)
  near(rig.screen(anchor), cursor)
  rig.pan(new Vector2(48, 36))
  // Batch projections reuse the current matrix; a fresh screen query applies the pending translation.
  near(rig.project(anchor), cursor)
  near(rig.screen(anchor), cursor.clone().add(new Vector2(48, 36)))

  rig.orientAxis(anchor, 0, 1)
  near(camera.getWorldDirection(new Vector3()), new Vector3(-1, 0, 0))
  assert.equal(rig.planeHit(ray, cursor, 'XY', 0), null)
  // Geometry picking consumes this same ray even when the work plane is edge-on.
  near(ray.ray.direction, new Vector3(-1, 0, 0))
  const fallback = rig.planeHit(ray, cursor, 'XY', 0, anchor)
  assert.equal(fallback.planeAxis, 0)
  assert.ok(Math.abs(fallback.point.x - anchor.x) < 1e-6)
  rig.orientAxis(anchor, 0, 1)
  near(camera.getWorldDirection(new Vector3()), new Vector3(1, 0, 0))
  const center = rig.screen(anchor)
  rig.orbit(anchor, new Vector2(60, -35))
  near(rig.screen(anchor), center)
  assert.equal(rig.camera, camera)
  console.log('Camera rig OK: cursor zoom, pan, projections, edge-on picks, axis flip and orbit pivot')
} finally {
  await server.close()
}
