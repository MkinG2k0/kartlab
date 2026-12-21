import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { preview } from 'vite'

const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
let browser
try {
  const src = await readFile(new URL('../src/entities/project/repository/presets/spiderCartsArachnidV1.ts', import.meta.url), 'utf8')
  const project = JSON.parse(src.split('Project = ')[1])
  project.id = 'driver-fit-browser'
  const seat = project.objects.find(({ type }) => type === 'seat')
  const pedals = project.objects.filter(({ type }) => type === 'kart_pedal' || type === 'pedals')
  const wheel = project.objects.find(({ type }) => type === 'steering')
  assert.ok(seat && pedals.length && wheel, 'fixture has cockpit')
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1360, height: 900 } })
  page.setDefaultTimeout(45000)
  const errors = []
  page.on('pageerror', error => errors.push(String(error)))
  await page.route(/\/api\/auth(?:[/?]|$)/, req => req.fulfill({ json: { user: null, providers: [] } }))
  await page.goto(server.resolvedUrls.local[0] + '?mcpPort=0')
  await page.getByLabel('Импорт проекта из JSON').setInputFiles({
    name: 'driver.kart.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(project)),
  })
  await page.getByRole('button', { name: 'Инспекция', exact: true }).click()
  await page.getByRole('button', { name: 'Посадка', exact: true }).click()
  await page.getByRole('heading', { name: 'Примерка водителя', exact: true }).waitFor()
  assert.match(page.url(), /\/inspection\/driver$/)
  const candidate = await page.getByLabel('Педаль', { exact: true }).locator('option').nth(1).getAttribute('value')
  await page.getByLabel('Педаль', { exact: true }).selectOption(candidate)
  assert.equal(await page.getByRole('button', { name: 'До упора' }).isDisabled(), true)
  const travel = page.getByLabel('Ход педали, °')
  await travel.fill('24')
  await page.getByLabel('От таза до колена', { exact: true }).fill('470')
  await page.getByRole('button', { name: 'До упора' }).click()
  assert.equal(await page.getByRole('button', { name: 'До упора' }).getAttribute('aria-pressed'), 'true')
  await page.getByRole('button', { name: '3D', exact: true }).click()
  await page.getByRole('button', { name: 'Сбоку', exact: true }).click()
  await page.locator('canvas[aria-label="3D-примерка водителя"]').waitFor()
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click()
  await page.getByText('Настройки примерки записаны в проект.').waitFor()
  await page.reload()
  await page.getByRole('heading', { name: 'Примерка водителя', exact: true }).waitFor()
  assert.equal(await travel.inputValue(), '24')
  assert.equal(await page.getByLabel('Педаль', { exact: true }).inputValue(), candidate)
  assert.equal(await page.getByLabel('От таза до колена', { exact: true }).inputValue(), '470')
  await page.setViewportSize({ width: 370, height: 780 })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true)
  await page.getByRole('button', { name: 'В редактор', exact: true }).click()
  await page.getByRole('button', { name: 'Инспекция', exact: true }).waitFor()
  assert.deepEqual(errors, [])
  console.log('Driver fit: actual editor entry, 3D views, pedal travel, save/reload and mobile width')
} finally {
  await browser?.close()
  await new Promise(resolve => server.httpServer.close(resolve))
}
