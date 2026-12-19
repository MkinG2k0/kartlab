import assert from 'node:assert/strict'
import { createServer } from 'vite'

const store = new Map()
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k,v) => store.set(k,v) }
const server = await createServer({ optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true }, appType: 'custom' })
try {
  const { loadRig, restoreRigPicks, saveRig } = await server.ssrLoadModule('/src/pages/frame-stiffness/model/rigMemory.ts')
  const nodes = [[0,0,0], [1,2,3], [4,5,6], [8,8,8]].map((position,i) => ({ id: 'n'+i, position }))
  const settings = { autoJoin:false, scale:25, force:'1500', elastic:'200000', shear:'80123' }
  const picks = ['n2','','n0','']
  saveRig('project-a', settings, picks, nodes)
  const saved = loadRig('project-a')
  assert.deepEqual(restoreRigPicks(saved.sites,nodes), picks)
  assert.deepEqual(restoreRigPicks(saved.sites, [{ ...nodes[2], id:'new' }]), ['new','','',''])
  assert.deepEqual(restoreRigPicks(saved.sites, [{ ...nodes[2], id:'new' },{ ...nodes[2], id:'other' }]), ['','','',''])
  assert.deepEqual(loadRig('project-b'), {})
  const arm = 'project-a:rear-swingarm:A'
  saveRig(arm, { ...settings, force:'800' }, ['n3','n1','n0','n2'], nodes)
  assert.equal(loadRig('project-a').force, '1500')
  assert.equal(loadRig(arm).force, '800')
  saveRig('project-a', { ...settings, force:'', shear:'NaN' }, picks, nodes)
  const { sites, ...rest } = loadRig('project-a')
  assert.deepEqual(rest, settings)
  store.clear()
  console.log('Frame rig settings, selections, validation and scope isolation passed')
} finally { await server.close() }
