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
  const {
    buildSceneObjectMesh,
    createAssemblyPresets,
    evaluateCustomObject,
    exportCustomObjectJson,
    parseCustomObjectJson,
    validateCustomObjectDefDetailed,
    validateObjectParams,
  } = await server.ssrLoadModule('/src/entities/project/catalog.ts')

  const presets = createAssemblyPresets()
  assert.equal(presets.length, 6)
  assert.equal(new Set(presets.map(({ id }) => id)).size, 6)
  assert.deepEqual(presets, createAssemblyPresets(), 'presets have stable IDs and data')
  assert.notEqual(presets[0].items, createAssemblyPresets()[0].items)
  for (const def of presets) {
    assert.equal(validateCustomObjectDefDetailed(def), null, def.name)
    const parsed = parseCustomObjectJson(exportCustomObjectJson(def))
    const defaults = evaluateCustomObject(parsed, undefined, def.defaultColor)
    assert.ok(defaults.items.length + defaults.parts.length > 1, def.name)
    assert.ok(defaults.snapPoints.length > 0, def.name)
    for (const item of defaults.items) {
      const mesh = buildSceneObjectMesh(item)
      assert.ok(mesh.children.length > 0, def.name + ': ' + item.name)
      mesh.traverse((node) => {
        if (node.geometry) {
          node.geometry.computeBoundingBox()
          assert.ok(node.geometry.boundingBox.min.toArray().every(Number.isFinite), item.name)
          assert.ok(node.geometry.boundingBox.max.toArray().every(Number.isFinite), item.name)
          node.geometry.dispose()
        }
      })
    }
    for (const pd of def.paramDefs) {
      const min = evaluateCustomObject(parsed, { [pd.key]: pd.min }, def.defaultColor)
      const max = evaluateCustomObject(parsed, { [pd.key]: pd.max }, def.defaultColor)
      assert.notDeepEqual(
        [min.items, min.parts, min.snapPoints], [max.items, max.parts, max.snapPoints], def.name + ': ' + pd.key,
      )
      for (const evaluated of [defaults, min, max])
        for (const item of evaluated.items)
          assert.equal(validateObjectParams(item.type, item.params), null, def.name + ': ' + pd.key + ': ' + item.name)
    }
  }

  const rear = evaluateCustomObject(presets[0], { axleLength: 1120, wheels: 0 }, presets[0].defaultColor)
  assert.equal(rear.items.find(({ id }) => id === 'axle').params.length, 1120)
  assert.equal(rear.items.filter(({ type }) => type === 'wheel').length, 0)
  const front = evaluateCustomObject(presets[1], { span: 540, length: 330 }, presets[1].defaultColor)
  assert.deepEqual(front.items.map(({ pos }) => pos), [[0, -270, 165], [0, 270, 165]])
  assert.deepEqual(front.parts[0].pts, [[0, -270, 350], [0, 270, 350]])
  console.log('Six editable assembly presets: JSON, meshes, parameter extremes, and snap points OK')
} finally {
  await server.close()
}
