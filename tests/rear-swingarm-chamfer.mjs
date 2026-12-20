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
  const { normalizeObjectParams, rearSwingarmLayout } =
    await server.ssrLoadModule('/src/entities/project/catalog.ts')
  const { rearSwingarmTubeFrames, tubeFrameMesh } =
    await server.ssrLoadModule('/src/entities/project/catalog/assemblies/rearSwingarmTubeFrames.ts')
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, 'expected ' + a + ' ≈ ' + b)
  for (const bushingInset of [0, 60]) {
    for (const rearClose of [0, 1, 2]) {
      const fixture = { length: 650, pivotSpan: 640, rearWidth: 640, bushingInset, rearClose,
        shockOffset: 170, axleOffset: 510, extraCrossOffset: 370, dropZ: -45 }
      const baseline = rearSwingarmLayout(normalizeObjectParams('rear_swingarm', fixture))
      for (const angle of [1, 35, 60]) {
        const p = normalizeObjectParams('rear_swingarm', { ...fixture, frontChamferDeg: angle })
        const l = rearSwingarmLayout(p)
        const [tip, bend] = l.sideArmPath(1)
        near(Math.atan2(bend[1] - tip[1], bend[0] - tip[0]) * 180 / Math.PI, angle)
        assert.deepEqual(l.sideArmPath(-1), l.sideArmPath(1).map(([x, y, z]) => [x, -y, z]))
        assert.deepEqual(l.sideArmPath(1).at(-1), baseline.sideArmPath(1).at(-1))
        for (const k of ['axlePosX', 'axleZ', 'halfBushing']) near(l[k], baseline[k])
        near(l.axPt.y, baseline.axPt.y)
        const [outer, ...others] = rearSwingarmTubeFrames(p, l)
        assert.equal(outer.closed, rearClose > 0)
        for (const frame of [outer, ...others]) {
          const geometry = tubeFrameMesh(frame)
          assert.ok(geometry.attributes.position.array.every(Number.isFinite))
          geometry.dispose()
        }
        // Inner bulkhead ends at the inner faces, not on the rails' centre lines.
        const endY = others[1].rings[1].reduce((a, v) => a + v.y / 4, 0)
        near(endY, l.beamAtX(l.extraCrossX).y - l.tubeR)
      }
    }
  }
  console.log('Swingarm: front angle, mirrored miter, fixed mounts and flush bulkheads OK')
} finally { await server.close() }
