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
  const { assembleBeam } = await server.ssrLoadModule('/src/features/frame-stiffness/model/assembleBeam.ts')
  const { solveFrameStiffness } = await server.ssrLoadModule('/src/features/frame-stiffness/model/solveFrameStiffness.ts')
  const { scaleFrameLoad } = await server.ssrLoadModule('/src/features/frame-stiffness/model/scaleFrameLoad.ts')
  const tube = (id, from, to, round = false) => ({ id, name: id, pts: [from, to], w: 30, h: 30, t: 2, round, color: '#ffffff' })
  const build = (parts, auto = true) => buildFrameModel({ id: 'test', name: 'test', date: 1, parts, groups: {} }, auto)
  const rail = tube('rail', [0, 0, 0], [300, 0, 0])
  for (const [part, beamCount] of [
    [tube('end', [300, 0, 0], [390, 100, 0]), 2],
    [tube('tee', [140, 0, 0], [140, 100, 0]), 3],
    [tube('surface tee', [190, 15, 0], [190, 120, 0]), 3],
    [tube('cross', [180, -100, 0], [180, 100, 0]), 4],
    [tube('skew round', [180, -100, 20], [180, 100, 20], true), 4],
  ]) {
    const m = build([rail, part])
    assert.equal(m.ok, true, m.error)
    assert.equal(m.autoJointCount, 1, part.name)
    assert.equal(m.beams.length, beamCount, part.name)
    assert.deepEqual(m.disconnectedParts, [], part.name)
    assert.ok(build([rail, part], false).disconnectedParts.length > 0)
  }
  for (const part of [
    tube('gap', [190, 16, 0], [190, 120, 0]),
    tube('projection only', [180, -100, 32], [180, 100, 32]),
    tube('parallel adjacent', [0, 30, 0], [300, 30, 0]),
  ]) {
    const m = build([rail, part])
    assert.equal(m.autoJointCount, 0, part.name)
    assert.equal(m.disconnectedParts.length, 2, part.name)
  }

  // A local X spring at y=2 gives torque about Z, with the corresponding
  // cross term in K and factor of four in rotational stiffness.
  const local = new Float64Array(144)
  local[0] = 100
  const K = new Float64Array(144)
  assembleBeam(K, 12, Array.from({ length: 12 }, (_, i) => i),
    [[1, 0, 0], [0, 1, 0], [0, 0, 1]], local, [[0, 2, 0], [0, 0, 0]])
  assert.equal(K[0], 100)
  assert.equal(K[5 * 12], -200)
  assert.equal(K[5 * 12 + 5], 400)

  const box = build([
    tube('left', [0, -100, 0], [600, -100, 0]), tube('right', [0, 100, 0], [600, 100, 0]),
    tube('rear', [0, -85, 0], [0, 85, 0]), tube('front', [600, -85, 0], [600, 85, 0]),
  ])
  const find = (x, y) => box.nodes.find(({ position: p }) => p[0] === x && p[1] === y).id
  assert.ok(box.beams.some(({ ends }) => ends))
  const inputs = { nodes: box.nodes, beams: box.beams, rear: [find(0, -100), find(0, 100)],
    front: [find(600, -100), find(600, 100)], forceN: 100, elasticModulusMPa: 210000, shearModulusMPa: 81000 }
  const result = solveFrameStiffness(inputs)
  assert.equal(result.ok, true, result.error)
  assert.ok(result.stiffnessNmPerDeg > 0)
  const next = scaleFrameLoad(result, 100, 250)
  const exact = solveFrameStiffness({ ...inputs, forceN: 250 })
  assert.equal(next.stiffnessNmPerDeg, result.stiffnessNmPerDeg)
  assert.equal(next.torqueNm, exact.torqueNm)
  assert.ok(Math.abs(next.twistDeg - exact.twistDeg) < 1e-10)
  for (const id of Object.keys(exact.displacements)) {
    assert.ok(next.displacements[id].every((v, i) => Math.abs(v - exact.displacements[id][i]) < 1e-10))
    assert.ok(next.rotations[id].every((v, i) => Math.abs(v - exact.rotations[id][i]) < 1e-10))
  }
  assert.equal(scaleFrameLoad(result, 100, -1).ok, false)
  assert.equal(scaleFrameLoad(result, 100, 1000000).ok, false)
  console.log('Auto joints: endpoint, T, physical overlap, 3D separations, eccentric rigidity and calculation passed')
} finally { await server.close() }
