import assert from 'node:assert/strict'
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
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', (err) => errors.push(String(err)))
  await page.goto(server.resolvedUrls.local[0] + '?mcpPort=0')
  const guideButton = page.getByRole('button', { name: 'Как подключить MCP', exact: true })
  assert.equal(await page.getByRole('link', { name: 'GitHub', exact: true }).getAttribute('href'),
    'https://github.com/MkinG2k0/kartlab')
  await guideButton.click()
  const guide = page.getByRole('dialog', { name: 'Как подключить MCP' })
  assert.match(await guide.innerText(), /codex mcp add kartlab/)
  assert.match(await guide.innerText(), /npm ci/)
  assert.equal(await guide.getByText('http://127.0.0.1:5173/', { exact: true }).getAttribute('href'),
    'http://127.0.0.1:5173/')
  await page.keyboard.press('Escape')
  await guide.waitFor({ state: 'hidden' })
  assert.equal(await guideButton.evaluate((element) => element === document.activeElement), true)

  const homeCreate = page.getByRole('button', { name: 'Создать карт', exact: true })
  await homeCreate.click()
  await page.getByRole('dialog', { name: 'Новый карт', exact: true }).waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Объекты', exact: true }).click()
  const examples = page.getByRole('region', { name: /Готовые сборки/ })
  const cards = examples.getByRole('button', { name: /Открыть копию:/ })
  assert.equal(await cards.count(), 6)
  assert.equal(await page.getByRole('region', { name: /Мои объекты/ }).count(), 0)
  const search = page.getByRole('textbox', { name: 'Поиск объектов' })
  await search.fill('объект которого здесь нет')
  await page.getByText('По запросу ничего не найдено', { exact: true }).waitFor()
  await search.fill('')
  await page.getByRole('button', { name: 'Список', exact: true }).click()
  assert.equal(await examples.locator('.cards.rows').count(), 1)
  await page.getByRole('button', { name: 'Сетка', exact: true }).click()
  await page.setViewportSize({ width: 390, height: 844 })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true)
  await guideButton.click()
  await guide.getByRole('button', { name: 'Закрыть', exact: true }).click()
  await page.setViewportSize({ width: 1440, height: 900 })
  const label = await cards.first().getAttribute('aria-label')
  await cards.first().click()
  const input = page.getByLabel('Название пользовательского объекта')
  await input.waitFor()
  assert.equal(await input.inputValue(), label.slice('Открыть копию: '.length))
  await input.fill('Копия для проверки')
  await page.getByRole('button', { name: 'Сохранить шаблон', exact: true }).click()
  await page.getByText('Шаблон обновлён во всех проектах', { exact: true }).waitFor()
  await page.getByTitle('Выйти из конструктора').click()
  await page.getByRole('region', { name: /Мои объекты/ }).getByText('Копия для проверки', { exact: true }).waitFor()
  assert.equal(await cards.count(), 6)
  assert.deepEqual(errors, [])
  console.log('Home library UI OK: GitHub, MCP guide, six examples, filtering, mobile layout and editable copies')
} finally {
  await browser?.close()
  await new Promise((resolve) => server.httpServer.close(resolve))
}
