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
  const { extractSwingarmFrame } = await server.ssrLoadModule('/src/features/frame-stiffness/model/extractSwingarmFrame.ts')
  const { buildFrameModel } = await server.ssrLoadModule('/src/features/frame-stiffness/model/buildFrameModel.ts')
  const { solveFrameStiffness } = await server.ssrLoadModule('/src/features/frame-stiffness/model/solveFrameStiffness.ts')
  const object = { type:'rear_swingarm', id:'pivot', name:'Задний маятник', pos:[900,120,420], rot:[0,0,90], params:{}, color:'#ffaa22' }
  function frame(params = {}) {
    const f = extractSwingarmFrame({...object,params}, 2)
    const result = buildFrameModel({ id:'fixture',name:'test',date:0,parts:f.parts,pins:f.pins,groups:{} }, false)
    assert.equal(result.ok,true, result.error)
    assert.deepEqual(result.disconnectedParts,[])
    for (const pt of [...f.markers.axleFrameSites,...f.markers.pivotFrameSites]) {
      assert.ok(f.parts.some(p => p.pts.some(v => Math.hypot(...v.map((n,i) => n-pt[i])) < 1e-6)))
    }
    const ids = [...f.markers.pivotFrameSites, ...f.markers.axleFrameSites].map((pt) =>
      result.nodes.find((node) => node.position.every((n, i) => Math.abs(n - pt[i]) < 1e-6)).id)
    const solve = solveFrameStiffness({ nodes: result.nodes, beams: result.beams, rear: ids.slice(0, 2), front: ids.slice(2),
      forceN: 100, elasticModulusMPa: 210000, shearModulusMPa: 81000 })
    assert.equal(solve.ok, true, solve.error)
    assert.ok(f.parts.every(p => p.t === 2 && !p.round && p.id.includes('pivot')))
    return f
  }
  const f = frame()
  assert.equal(f.parts.length,5)
  assert.ok(Math.abs(f.markers.pivotCenters[0][0]-1110)<1e-6)
  assert.ok(Math.abs(f.markers.pivotCenters[0][1]-120)<1e-6)
  assert.equal(frame({rearClose:0}).parts.length,4)
  assert.equal(frame({rearClose:2,dropZ:-100,trussStyle:1,bushingInset:30,extraCrossOffset:290}).parts.length,14)
  frame({rearClose:2, frontChamferDeg:40, bushingInset:30, dropZ:-65})
  frame({rearClose:0, frontChamferDeg:40})
  assert.throws(() => extractSwingarmFrame(object, 0),/толщину/)
  console.log('Swingarm extraction OK')
} finally { await server.close() }
