import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { preview } from 'vite'

const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
let browser
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--enable-unsafe-swiftshader'],
  })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  page.on('pageerror', e => errors.push(String(e)))
  page.setDefaultTimeout(10000)
  const click = text => page.getByText(text, { exact: true }).first().click()
  const key = text => page.keyboard.press(text)
  const readProject = async () => {
    await click('Экспорт')
    const pending = page.waitForEvent('download')
    await click('JSON')
    return JSON.parse(await readFile(await (await pending).path(), 'utf8'))
  }
  const placeXYZ = async (x, y, z) => {
    const row = page.locator('.inspector .triple').last()
    for (const [label, value] of [['X',x],['Y',y],['Z',z]]) {
      const field = row.getByLabel(label, { exact: true })
      await field.fill(String(value))
      await field.press('Enter')
    }
    await click('Поставить точку')
  }
  await page.goto(server.resolvedUrls.local[0] + '?mcpPort=0')
  await click('Создать карт')
  await page.getByLabel('Название', { exact: true }).fill('Placement regression')
  await click('Создать')
  await page.waitForSelector('.stage canvas')
  await key('l')
  await placeXYZ(0, 100, 0)
  await placeXYZ(300, 100, 0)
  let p = await readProject()
  assert.deepEqual(p.parts[0].pts, [[0, 100, 0], [300, 100, 0]])
  await click('Симметрия')
  await key('o')
  const modal = page.locator('.modal')
  await modal.getByRole('tab', { name: /Объекты/ }).click()
  await modal.locator('.catalog-card').getByText('Колесо', { exact: true }).click()
  await modal.getByText('Указать в сцене', { exact: true }).click()
  await placeXYZ(0, 200, 200)
  p = await readProject()
  assert.equal(p.objects.length, 2)
  assert.deepEqual(p.objects[0].pos, [0, 200, 200])
  assert.deepEqual(p.objects[1].pos, [0, -200, 200])
  assert.equal(p.objects[0].mirror.peer, p.objects[1].id)
  await click('Симметрия')
  await key('o')
  await modal.getByRole('tab', { name: /Магистрали/ }).click()
  await modal.locator('.catalog-card').getByText('Тормозной шланг', { exact: true }).click()
  await modal.getByLabel('Диаметр Ø ползунок', { exact: true }).fill('12')
  await modal.getByText('Добавить отрезок в центр', { exact: true }).click()
  p = await readProject()
  assert.equal(p.parts.length, 2)
  assert.equal(p.parts[1].route, 'brake_hose')
  assert.equal(p.parts[1].w, 12)
  await key('Control+z')
  assert.equal((await readProject()).parts.length, 1)
  await key('Control+y')
  assert.equal((await readProject()).parts.length, 2)
  await page.reload()
  await page.waitForSelector('.stage canvas')
  p = await readProject()
  assert.equal(p.parts.length, 2)
  assert.equal(p.objects.length, 2)
  assert.deepEqual(errors, [])
  console.log('Editor placement UI OK: numeric drawing, mirrored object placement, route creation, undo/redo and reload')
} finally {
  await browser?.close()
  await new Promise(resolve => server.httpServer.close(resolve))
}
