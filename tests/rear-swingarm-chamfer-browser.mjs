import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { preview } from 'vite'

const server = process.env.KARTLAB_URL ? null : await preview({ preview: { host: '127.0.0.1', port: 0 } })
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  page.on('pageerror', (error) => errors.push(String(error)))
  const source = await readFile(new URL('../src/entities/project/repository/presets/spiderCartsArachnidV1.ts', import.meta.url), 'utf8')
  const template = JSON.parse(source.split('Project = ')[1])
  const arm = template.objects.find(({ type }) => type === 'rear_swingarm')
  const project = { id: 'swingarm-miter-smoke', name: 'Проверка скоса', date: Date.now(),
    parts: [], groups: {}, objects: [{ ...arm, group: null, pos: [0, 0, 0] }] }
  await page.goto((process.env.KARTLAB_URL || server.resolvedUrls.local[0]) + '?mcpPort=0')
  await page.getByLabel('Импорт проекта из JSON').setInputFiles({
    name: 'maiatnik.kart.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(project)),
  })
  const select = () => page.getByText(arm.name, { exact: true }).first().click()
  await select()
  const field = page.getByLabel('Угол переднего скоса', { exact: true }).first()
  assert.equal(await field.inputValue(), '0')
  await field.fill('40')
  await field.press('Enter')
  assert.equal(await field.inputValue(), '40')
  await page.reload()
  await select()
  assert.equal(await field.inputValue(), '40')
  await page.getByRole('button', { name: 'Экспорт', exact: true }).click()
  const promise = page.waitForEvent('download', { timeout: 45000 })
  await page.getByRole('button', { name: /^STEP / }).click()
  const step = await readFile(await (await promise).path(), 'utf8')
  assert.match(step, /ISO-10303-21/)
  assert.match(step, /MANIFOLD_SOLID_BREP/)
  assert.deepEqual(errors, [])
  console.log('Swingarm: edit angle, reload and STEP export OK')
} finally {
  await browser.close()
  if (server) await new Promise((resolve) => server.httpServer.close(resolve))
}
