import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const server = await createServer({
  configFile:false, resolve:{ alias:{ '@':fileURLToPath(new URL('../src',import.meta.url)) } },
  server:{ middlewareMode:true, hmr:false, watch:null }, optimizeDeps:{noDiscovery:true},
})
try {
  const { straightenBetweenNodes, straightenBetweenSegments } =
    await server.ssrLoadModule('/src/features/edit-project/model/nodeAlignment.ts')
  const { base, segments, mirrorGeometry } = await server.ssrLoadModule('/src/entities/project/model/model.ts')
  const part = (pts, knots = pts.map(() => ({}))) => ({ ...base,id:'rail',name:'Боковой рельс',pts,knots })
  const project = (parts) => ({ id:'straight',name:'Тест',date:1,parts,objects:[],groups:{} })
  const profile = part([[-100,0,20],[0,20,30],[210,88,-70],[500,20,180],[600,10,200]])
  const p = project([profile])
  const result = straightenBetweenNodes(p,[],profile.id,3,1,'XZ').parts[0]
  assert.deepEqual(result.pts,profile.pts.map((v,i)=>i===2?[210,88,93]:v))
  assert.equal(straightenBetweenNodes(project([result]),[],profile.id,1,3,'XZ'),null)
  const full = straightenBetweenNodes(p,[],profile.id,1,3).parts[0]
  assert.equal(full.pts[2][1],20,'3D mode preserves the previous behavior')
  const bySegments = straightenBetweenSegments(p,[],profile.id,0,3,'XZ').parts[0]
  assert.deepEqual(bySegments.pts,result.pts)
  const alternate = part([[2,0,0],[32,85,83],[2,100,100]])
  assert.deepEqual(straightenBetweenNodes(project([alternate]),[],alternate.id,0,2,'YZ').parts[0].pts[1],[32,85,85])
  const vertical = part([[20,0,0],[-60,88,61],[20,20,100]])
  assert.deepEqual(straightenBetweenNodes(project([vertical]),[],vertical.id,0,2,'XZ').parts[0].pts[1],[20,88,61])
  for (const [pts,msg] of [
    [[[0,0,0],[50,88,20],[0,100,0]],/совпадают/],
    [[[0,0,0],[500,88,20],[100,100,0]],/назад/],
  ]) assert.throws(()=>straightenBetweenNodes(project([part(pts)]),[],'rail',0,2,'XZ'),msg)
  const curved = part(profile.pts, [{out:[20,1,11]}, {out:[85,17,9]}, {}, {out:[50,15,51]}, {}])
  const curves = straightenBetweenNodes(project([curved]),[],'rail',1,3,'XZ').parts[0]
  const before = segments(curved), after = segments(curves)
  assert.deepEqual(after[0],before[0])
  assert.deepEqual(after[3],before[3])
  for (const i of [1,2]) {
    const original = before[i].length === 4 ? before[i] : [before[i][0], before[i][1]]
    assert.deepEqual(after[i].map(([x,y])=>[x,y]),original.map(([x,y])=>[x,y]))
    assert.ok(after[i].every(([x,,z])=>Math.abs(z-(30+0.3*x))<1e-8))
  }
  const left = {...profile, mirror:{peer:'other',axis:1,origin:[0,0,0]}}
  const right = {...profile,...mirrorGeometry(left,1,[0,0,0]),id:'other',mirror:{peer:'rail',axis:1,origin:[0,0,0]}}
  const paired = straightenBetweenNodes(project([left,right]),[],'rail',1,3,'XZ')
  assert.deepEqual(paired.parts[1].pts,right.pts.map((v,i)=>i===2?[210,-88,93]:v))
  console.log('Straightening: planar, vertical, 3D, mirrored, curve handles, bounds and degeneracy')
} finally { await server.close() }
