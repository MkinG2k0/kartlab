import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const server = await createServer({
  configFile:false, resolve:{ alias:{ '@':fileURLToPath(new URL('../src',import.meta.url)) } },
  server:{ middlewareMode:true, hmr:false, watch:null }, optimizeDeps:{noDiscovery:true},
})
try {
  const { spiderCartsArachnidV1: base } = await server.ssrLoadModule('/src/entities/project/repository/presets/spiderCartsArachnidV1.ts')
  const { buildCombinedFrameModel, extractSwingarmFrame, solveFrameStiffness } = await server.ssrLoadModule('/src/features/frame-stiffness/index.ts')
  const p = { ...base, parts:base.parts.filter(({name}) => !name.startsWith('Стойка рулевой колонки')) }
  const before = JSON.stringify(p)
  const arm = p.objects.find((object) => object.type === 'rear_swingarm')
  const frame = extractSwingarmFrame(arm,2)
  function model(rate) {
    const m = buildCombinedFrameModel(p,true,{arm,frame,rate,approximate:false})
    assert.equal(m.ok,true,m.error)
    assert.deepEqual(m.disconnectedParts,[])
    assert.equal(m.rig.connectors.filter((c) => c.kind === 'hinge').length,2)
    assert.equal(m.rig.connectors.filter((c) => c.kind === 'spring').length,2)
    assert.deepEqual(m.rig.axle.map((id) => m.nodes.find((n) => n.id===id).position),frame.markers.axleCenters)
    return m
  }
  function run(m,forceN) {
    const front = [82.63,-82.63].map((y) => m.nodes.find(({position:[x,y0,z]}) =>
      Math.abs(x+1052.44)<1e-4 && Math.abs(y0-y)<1e-4 && Math.abs(z-313.61)<1e-4).id)
    const result = solveFrameStiffness({ nodes:m.nodes,beams:m.beams,connectors:m.rig.connectors,
      rear:m.rig.axle,front,forceN,elasticModulusMPa:210000,shearModulusMPa:81000 })
    assert.equal(result.ok,true,result.error)
    for (const id of m.rig.axle) assert.deepEqual(result.displacements[id],[0,0,0])
    return result
  }
  const m = model(20)
  const r = run(m,100), r2 = run(m,200), hard = run(model(100),100)
  assert.ok(Math.abs(r.torqueNm-16.526)<1e-5)
  assert.ok(Math.abs(r2.twistDeg-2*r.twistDeg)<1e-8)
  assert.ok(hard.stiffnessNmPerDeg>r.stiffnessNmPerDeg)
  assert.equal(JSON.stringify(p),before)
  assert.match(buildCombinedFrameModel({...p,links:[]},true,{arm,frame,rate:20,approximate:false}).error,/нижние уши/)
  assert.match(buildCombinedFrameModel(p,true,{arm,frame,rate:0,approximate:false}).error,/жёсткость/)
  console.log('Combined axle fixture, hinges and spring response verified')
} finally { await server.close() }
