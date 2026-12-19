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
  const { buildFrameModel } = await server.ssrLoadModule('/src/features/frame-stiffness/model/buildFrameModel.ts')
  const tube = (id, name, pts) => ({ id, name, pts, knots: pts.map(() => ({})), w: 30, h: 30, t: 2, round: false, color: '#ffffff' })
  const a = tube('a', 'Основная рама', [[0, 0, 0], [300, 0, 0], [300, 200, 0]])
  const b = tube('b', 'Отдельный раскос', [[300, 0, 0], [400, 50, 0]])
  const c = tube('c', 'Другая труба', [[20, 50, 0], [100, 50, 0]])
  const p = { id: 'test', name: 'Test', date: 1, parts: [a, b, c], groups: {} }
  const mainOnly = buildFrameModel({ ...p, parts: [a] })
  assert.ok(mainOnly.ok)
  assert.deepEqual(mainOnly.disconnectedParts, [])
  const disconnected = buildFrameModel(p, false)
  assert.ok(disconnected.ok)
  assert.deepEqual(disconnected.disconnectedParts, [
    { id: 'b', name: 'Отдельный раскос', beamIds: ['["b",0]'] },
    { id: 'c', name: 'Другая труба', beamIds: ['["c",0]'] },
  ], 'coincident endpoints alone do not weld, with no change to beam IDs')
  const pinned = buildFrameModel({ ...p, pins: [{ id: 'weld', nodes: [{ part: 'a', index: 1 }, { part: 'b', index: 0 }] }] }, false)
  assert.ok(pinned.ok)
  assert.deepEqual(pinned.disconnectedParts.map(({ id }) => id), ['c'])
  const tie = buildFrameModel({ ...p, parts: [b, c] }, false)
  assert.ok(tie.ok)
  assert.deepEqual(tie.disconnectedParts.map(({ id }) => id), ['b', 'c'], 'do not choose a main group arbitrarily')
  console.log('Frame diagnostic: component, beam IDs, explicit welds, and tied components verified')
} finally {
  await server.close()
}
