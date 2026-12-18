import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const server = await createServer({ server: { host: '127.0.0.1', port: 0, strictPort: false, hmr: false } })
await server.listen()
let browser
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--enable-unsafe-swiftshader'],
  })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const origin = server.resolvedUrls.local[0] + '?mcpPort=0'
  const projectId = '516c7426-a7f3-485f-9070-1285ea4e6116'
  await page.goto(origin)
  await page.evaluate(async (id) => {
    const { initialize, write } = await import('/src/storage.ts')
    await initialize()
    await write({
      id, name: 'Проверка замеров', date: Date.now(), groups: {},
      parts: [{
        id: 'tube', name: 'Тестовая труба', pts: [[-200, 0, 0], [200, 0, 0]],
        w: 30, h: 30, t: 2, color: '#ffbe18', round: false,
      }],
    })
  }, projectId)
  await page.goto(origin + '#' + projectId)
  await page.reload()
  const measurements = page.getByRole('button', { name: 'Замеры', exact: true })
  const assembly = page.getByRole('button', { name: 'Сборка шаг за шагом' })
  assert.ok((await measurements.boundingBox()).x < (await assembly.boundingBox()).x)
  await measurements.click()
  const canvas = page.getByLabel('Рабочая область 3D')
  const { width, height } = await canvas.boundingBox()
  await canvas.click({ position: { x: width / 2, y: height / 2 } })
  const current = page.locator('.measure-current')
  await current.getByText('Тестовая труба', { exact: true }).waitFor()
  assert.match(await current.innerText(), /Длина по оси\s+400 мм/)
  assert.match(await current.innerText(), /X\s+400 мм/)
  assert.match(await current.innerText(), /Y\s+30 мм/)
  const pin = page.getByRole('button', { name: 'Закрепить замер' })
  await pin.click()
  await page.getByRole('button', { name: 'Замер закреплён' }).waitFor()

  await page.getByRole('button', { name: 'Две точки' }).click()
  await canvas.click({ position: { x: width / 2 - 35, y: height / 2 + 55 } })
  await canvas.click({ position: { x: width / 2 + 50, y: height / 2 + 55 } })
  await current.getByText('Расстояние', { exact: true }).waitFor()
  assert.match(await current.innerText(), /ΔX/)
  await pin.click()
  const saved = page.locator('.measure-saved-item')
  await saved.nth(1).waitFor()

  const { points, itemId } = await page.evaluate(async (id) => {
    const { initialize } = await import('/src/storage.ts')
    const { parseProject } = await import('/src/model.ts')
    const project = (await initialize()).find((p) => p.id === id)
    const pins = parseProject(JSON.stringify(project)).measurements
    return {
      points: pins.find((pin) => pin.kind === 'points').points,
      itemId: pins.find((pin) => pin.kind === 'item').itemId,
    }
  }, projectId)
  assert.equal(itemId, 'tube')
  assert.equal(points.length, 2)

  await page.reload()
  await measurements.click()
  assert.equal(await saved.count(), 2)
  await page.getByRole('button', { name: 'Снять замер «Тестовая труба»' }).click()
  await saved.nth(1).waitFor({ state: 'detached' })
  assert.equal(await saved.count(), 1)
  await page.keyboard.press('Escape')
  assert.equal(await measurements.getAttribute('aria-pressed'), 'false')
  console.log('Замеры: выбор детали в сцене, две точки, хранение в проекте и снятие проверены')
} finally {
  await browser?.close()
  await server.close()
}
