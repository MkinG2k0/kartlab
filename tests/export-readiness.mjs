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
  const { exportReadiness, assertExportReady, normalizeExportFormat } = await server.ssrLoadModule(
    '/src/features/manufacturing/model/exportReadiness.ts',
  )
  const { export3d } = await server.ssrLoadModule('/src/features/manufacturing/lib/export.ts')
  const { getCustomObjectRegistry, setCustomObjectRegistry } = await server.ssrLoadModule('/src/entities/project/catalog.ts')
  const profile = { round: false, w: 30, h: 30, t: 2, color: '#ffbe18' }
  const first = { ...profile, id: 'a', name: 'Первая', pts: [[0, 0, 0], [100, 0, 0]] }
  const second = { ...profile, id: 'b', name: 'Вторая', pts: [[100, 0, 0], [100, 100, 0]] }
  const plain = { id: 'project', name: 'Экспорт', date: 1, parts: [first], groups: {} }
  const joined = { ...plain, parts: [first, second], joints: [{ mode: 'auto', gap: 0, caps: false }] }
  const cuts = new Map()
  const state = { cuts }
  const empty = { ...plain, parts: [] }
  const mesh = {
    vertices: [0, 0, 0, 1, 0, 0, 0, 1, 0], normals: [0, 0, 1, 0, 0, 1, 0, 0, 1], triangles: [0, 1, 2],
  }
  const customObject = {
    id: 'custom-item', name: 'Рычаг из библиотеки', category: 'custom', type: 'custom',
    customId: 'missing-arm-template', pos: [0, 0, 0], rot: [0, 0, 0], params: {}, color: '#ffbe18',
  }
  const unresolved = { ...plain, objects: [customObject] }
  assert.equal(normalizeExportFormat('  STL '), 'stl')
  assert.equal(normalizeExportFormat('obj'), null)
  assert.equal(exportReadiness(plain, 'obj', state).reason, 'unsupported')
  for (const format of ['glb', 'stl', 'step']) {
    assert.equal(exportReadiness(plain, format, state).ready, true, 'uncut tubes do not require CAD meshes')
    assert.equal(exportReadiness(empty, format, state).reason, 'empty')
    assert.equal(exportReadiness(plain, format, { ...state, hasPreview: true }).reason, 'preview')
    assert.equal(exportReadiness(plain, format, { ...state, pending: true }).reason, 'pending')
    assert.equal(exportReadiness(plain, format, { ...state, warnings: ['Не построен вырез'] }).reason, 'cad-error')
  }
  assert.equal(exportReadiness(empty, 'json', { ...state, hasPreview: true, pending: true, warnings: ['Ошибка CAD'] }).ready, true)
  assert.equal(exportReadiness(plain, 'json', { ...state, busy: true }).reason, 'busy')
  for (const format of ['glb', 'stl', 'step']) {
    assert.equal(exportReadiness(unresolved, format, state).reason, 'missing-template')
    await assert.rejects(export3d(unresolved, format, cuts), /Рычаг из библиотеки.*missing-arm-template/)
    const hidden = { ...plain, objects: [{ ...customObject, hidden: true }] }
    assert.equal(exportReadiness(hidden, format, state).ready, true)
  }
  assert.equal(exportReadiness(unresolved, 'json', state).ready, true)
  const library = getCustomObjectRegistry()
  try {
    setCustomObjectRegistry([...library, {
      id: customObject.customId, name: 'Шаблон рычага', date: 1, parts: [first], items: [], paramDefs: [], bindings: [],
    }])
    assert.equal(exportReadiness(unresolved, 'glb', state).ready, true, 'registered templates remain exportable')
  } finally {
    setCustomObjectRegistry(library)
  }
  assert.equal(exportReadiness(joined, 'step', state).ready, true, 'STEP rebuilds exact solids itself')
  for (const format of ['glb', 'stl']) {
    assert.equal(exportReadiness(joined, format, state).reason, 'missing-cuts')
    assert.throws(() => assertExportReady(joined, format, state), /Первая/)
    await assert.rejects(export3d(joined, format, cuts), /Не построена подрезка/, 'low-level exporter must not fall back to a stock tube')
    await assert.rejects(export3d(plain, format, cuts, undefined, { warnings: ['Ошибка CAD'] }), /Ошибка CAD/)
    assert.equal(exportReadiness(joined, format, { cuts: new Map([['a', mesh], ['b', mesh]]) }).ready, true)
    const hiddenCutter = { ...joined, parts: [first, { ...second, hidden: true }] }
    assert.equal(exportReadiness(hiddenCutter, format, { cuts: new Map([['a', mesh]]) }).ready, true)
    assert.equal(exportReadiness(hiddenCutter, format, state).reason, 'missing-cuts')
  }
  console.log('Export readiness: shared policy, missing cut guard, empty/preview/pending/CAD errors and JSON backup verified')
} finally {
  await server.close()
}
