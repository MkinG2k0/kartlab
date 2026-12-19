import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'

const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
let browser
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--enable-unsafe-swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', (err) => errors.push(String(err)))
  const root = server.resolvedUrls.local[0] + '?mcpPort=0'
  await page.goto(root)
  const tube = (id, name, pts) => ({ id, name, pts, knots: pts.map(() => ({})), w: 30, h: 30, t: 2, round: false, color: '#ffffff' })
  const project = {
    id: 'diagnostic-test', name: 'Проверка подсветки', date: Date.now(), groups: {},
    objects: [{ type: 'rear_swingarm', id: 'swingarm-stiffness', name: 'Тестовый маятник', category: 'object',
      color: '#ffc000', pos: [600, 0, 0], rot: [0, 0, 0], params: {} }],
    parts: [
      tube('main', 'Основная рама', [[0, 0, 0], [0, 200, 0], [300, 200, 0], [300, 0, 0]]),
      tube('diag', 'Отдельный раскос', [[300, 0, 0], [420, 50, 100]]),
      tube('extra', 'Другая труба', [[80, 40, 0], [170, 45, 50]]),
    ],
  }
  await page.getByLabel('Импорт проекта из JSON').setInputFiles({
    name: 'frame.kart.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(project)),
  })
  await page.waitForSelector('.stage canvas')
  const id = new URL(page.url()).hash.replace(/^#\/?/, '')
  await page.goto(root + '#/' + id + '/inspection/stiffness')
  const viewport = page.getByRole('region', { name: 'Схема рамы' })
  await viewport.waitFor()
  const autoJoin = page.getByRole('checkbox', { name: /Считать пересечения труб стыками/ })
  await autoJoin.waitFor()
  assert.equal(await autoJoin.isChecked(), true)
  assert.equal(await viewport.locator('[data-stiffness-problem-beam]').count(), 1)
  await autoJoin.uncheck()
  const diagnostic = page.getByRole('region', { name: 'Несоединённые участки' })
  const markers = viewport.locator('[data-stiffness-problem-beam]')
  assert.equal(await markers.count(), 2, 'highlight before calculation')
  assert.deepEqual(await markers.evaluateAll((nodes) => nodes.map((node) => node.dataset.stiffnessProblemBeam)), ['["diag",0]', '["extra",0]'])
  const focus = diagnostic.getByRole('button', { name: 'Отдельный раскос', exact: true })
  await focus.click()
  assert.equal(await focus.getAttribute('aria-pressed'), 'true')
  assert.equal(await viewport.locator('[data-stiffness-problem-beam][data-focused]').count(), 1)
  await viewport.getByRole('button', { name: 'Сверху: XY' }).click()
  assert.equal(await viewport.locator('[data-stiffness-problem-beam][data-focused]').count(), 1)
  await diagnostic.getByRole('button', { name: 'Вернуть общий вид' }).click()
  assert.equal(await focus.getAttribute('aria-pressed'), 'false')
  await page.getByText('Выбрать узлы из списка', { exact: true }).click()
  const selects = page.locator('form select')
  assert.equal(await selects.count(), 4)
  for (let index = 0; index < 4; index++) {
    await selects.nth(index).selectOption(JSON.stringify(['main', index]))
  }
  await page.getByRole('button', { name: 'Рассчитать' }).click()
  await page.getByRole('alert').getByText(/У рамы есть несоединённые участки/).waitFor()
  assert.equal(await markers.count(), 2, 'problem overlays remain visible after failed calculation')
  await page.getByRole('button', { name: 'Учебный пример' }).click()
  assert.equal(await viewport.locator('[data-stiffness-problem-beam]').count(), 0)
  await page.getByRole('button', { name: 'Рассчитать' }).click()
  await page.getByRole('region', { name: 'Результат расчёта' }).waitFor()
  const scoped = page.getByLabel('Что считать')
  await scoped.selectOption('swingarm-stiffness')
  await page.getByText('Отдельный расчёт труб заднего маятника.', { exact: true }).waitFor()
  assert.equal(await viewport.locator('[data-stiffness-problem-beam]').count(), 0)
  await page.getByRole('button', { name: 'Рассчитать' }).click()
  await page.getByRole('region', { name: 'Результат расчёта' }).waitFor()
  const wall = page.getByLabel('Стенка труб, мм')
  await wall.fill('0')
  await page.getByRole('alert').getByText(/толщину/).waitFor()
  await wall.fill('3')
  await viewport.waitFor()
  await page.getByRole('button', { name: 'Рассчитать' }).click()
  await page.getByRole('region', { name: 'Результат расчёта' }).waitFor()
  assert.deepEqual(errors, [])
  console.log('Stiffness highlights verified in 3D and XY; normal calculation still works')
} finally {
  await browser?.close()
  await new Promise((resolve) => server.httpServer.close(resolve))
}
