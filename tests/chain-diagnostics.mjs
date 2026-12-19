import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { realpathSync } from 'node:fs'
import { createServer } from 'vite'
import { Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { chromium } from 'playwright'

const server = await createServer({
  configFile: false,
  resolve: {
    alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) },
  },
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
let uiServer
let browser
try {
  const {
    createSceneObject: make,
    objectBasis,
    objectSnapPoints,
  } = await server.ssrLoadModule('/src/entities/project/catalog.ts')
  const { fitChain, sprocketNode } = await server.ssrLoadModule('/src/entities/project/index.ts')
  const { analyzeChainDiagnostics, formatChainDiagnostic, driveInfo } = await server.ssrLoadModule(
    '/src/features/inspect-project/index.ts',
  )
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`)
  const point = (o) => objectSnapPoints(o).find((s) => s.label === sprocketNode(o).node).point
  function fixture({ pos = [260, 0, 0], rot = [0, 0, 0], aParams, bParams, chainParams } = {}) {
    const a = make('sprocket', [], { pos: [0, 0, 0], params: aParams })
    const b = make('sprocket', [], { pos, rot, params: bParams })
    const c = fitChain(
      make('chain', [], { name: 'Диагностическая цепь', params: chainParams }),
      point(a),
      point(b),
      objectBasis(a)[1],
    )
    const links = [a, b].map((o, i) => ({
      id: `link-${i}`,
      a: { kind: 'object', id: c.id, node: `Центр ${i + 1}` },
      b: sprocketNode(o),
    }))
    return { a, b, c, links, objects: [a, b, c] }
  }
  function check(f, expected) {
    const before = JSON.stringify(f)
    const result = analyzeChainDiagnostics(f.c, [f.a, f.b])
    assert.deepEqual(
      result.diagnostics.map((d) => d.code),
      expected,
    )
    const mcp = driveInfo(f.objects, f.links, f.c.id).chains[0]
    assert.deepEqual(mcp.diagnostics, result.diagnostics)
    assert.deepEqual(
      mcp.warnings,
      result.diagnostics.map((d) => formatChainDiagnostic(d, 'mcp')),
    )
    near(mcp.alignment.angleDeg, result.angleDeg)
    near(mcp.alignment.offsetMm, result.offsetMm)
    assert.equal(JSON.stringify(f), before, 'Analysis must not move objects or modify params')
    return result
  }
  check(fixture(), [])
  const angular = fixture({ rot: [10, 0, 0] })
  const angle = check(angular, ['axis-angle'])
  near(angle.angleDeg, 10)
  near(angle.offsetMm, 0)
  const lateral = check(fixture({ pos: [260, 1, 0] }), ['plane-offset'])
  near(lateral.angleDeg, 0)
  near(lateral.offsetMm, 1)
  near(check(fixture({ rot: [180, 0, 0] }), []).angleDeg, 0)
  const combined = fixture({ pos: [260, 1, 0], rot: [10, 0, 0] })
  const both = check(combined, ['axis-angle', 'plane-offset'])
  const rotation = new Quaternion().setFromAxisAngle(new Vector3(1, 2, 3).normalize(), 0.73)
  const transform = (o) => ({
    ...o,
    pos: new Vector3(...o.pos)
      .applyQuaternion(rotation)
      .add(new Vector3(80, -45, 70))
      .toArray(),
    rot: new Euler()
      .setFromQuaternion(
        rotation
          .clone()
          .multiply(
            new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(...objectBasis(o))),
          ),
        'XYZ',
      )
      .toArray()
      .slice(0, 3)
      .map((value) => (value * 180) / Math.PI),
  })
  const [a, b, c] = combined.objects.map(transform)
  const transformed = check({ ...combined, a, b, c, objects: [a, b, c] }, [
    'axis-angle',
    'plane-offset',
  ])
  near(transformed.angleDeg, both.angleDeg)
  near(transformed.offsetMm, both.offsetMm)
  const mismatch = check(
    fixture({
      bParams: { pitch: 15, thickness: 9 },
      chainParams: { length: 1 },
    }),
    ['pitch-mismatch', 'sprocket-width', 'chain-too-short'],
  )
  assert.deepEqual(
    mismatch.diagnostics.map((d) => formatChainDiagnostic(d, 'mcp')),
    [
      'Центр 2 — шаг звезды отличается от шага цепи',
      'Центр 2 — проверьте ширину венца',
      'Заданная длина меньше натянутого контура',
    ],
  )
  check(fixture({ chainParams: { length: 15000 } }), ['sag-limit'])
  const free = analyzeChainDiagnostics(angular.c, [])
  assert.equal(free.angleDeg, null)
  assert.equal(free.offsetMm, null)
  assert.deepEqual(free.diagnostics, [])

  // Real editor panel uses the same codes/messages as the MCP inspection adapter.
  uiServer = await createServer({
    server: {
      host: '127.0.0.1',
      port: 0,
      strictPort: false,
      hmr: false,
      fs: { allow: [process.cwd(), realpathSync('node_modules')] },
    },
  })
  await uiServer.listen()
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(String(error)))
  page.setDefaultTimeout(10000)
  await page.goto(uiServer.resolvedUrls.local[0] + '?mcpPort=0')
  await page.getByText('Создать карт', { exact: true }).first().waitFor()
  const project = {
    id: 'chain-diagnostics',
    name: 'Диагностика цепи',
    date: Date.now(),
    parts: [],
    groups: {},
    objects: angular.objects,
    links: angular.links,
  }
  await page.evaluate(async (project) => {
    const { write } = await import('/src/entities/project/repository/storage.ts')
    await write(project)
  }, project)
  await page.goto(uiServer.resolvedUrls.local[0] + '?mcpPort=0#' + project.id)
  await page.reload()
  await page.getByLabel('Рабочая область 3D', { exact: true }).waitFor()
  await page.locator('.tree-list').getByText('Диагностическая цепь', { exact: true }).click()
  const warnings = page.locator('.drive-warning[data-code]')
  await warnings.first().waitFor()
  assert.deepEqual(await warnings.evaluateAll((items) => items.map((item) => item.dataset.code)), [
    'axis-angle',
  ])
  assert.deepEqual(
    await warnings.allTextContents(),
    angle.diagnostics.map((d) => formatChainDiagnostic(d)),
  )
  // Unbinding a center must reveal its XYZ fields; rebinding it must restore diagnostics.
  const secondMate = page.getByLabel('Привязка · Центр 2')
  const secondId = await secondMate.inputValue()
  assert.equal(secondId, angular.b.id)
  await secondMate.selectOption('')
  await page.getByRole('group', { name: 'Центр 2', exact: true }).getByLabel('X', { exact: true }).waitFor()
  await warnings.first().waitFor({ state: 'hidden' })
  await secondMate.selectOption(secondId)
  await warnings.first().waitFor()
  assert.deepEqual(await warnings.evaluateAll(items => items.map(item => item.dataset.code)), ['axis-angle'])
  const manual = page.getByRole('button', { name: /^Задать .* зв\./ })
  await manual.click()
  await page.getByRole('button', { name: 'Вернуть автоподбор длины' }).click()
  await manual.waitFor()
  assert.deepEqual(errors, [], 'Editor must not produce runtime errors')
  console.log(
    'Chain diagnostics: independent axes, plane offset, rigid transforms, legacy warnings, editor/MCP parity, re-binding and manual length passed',
  )
} finally {
  await browser?.close()
  await uiServer?.close()
  await server.close()
}
