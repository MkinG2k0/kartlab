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
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', (err) => errors.push(String(err)))
  const click = (text) => page.getByText(text, { exact: true }).first().click()
  const key = (text) => page.keyboard.press(text)
  async function readProject() {
    await click('Экспорт')
    const pending = page.waitForEvent('download')
    await click('JSON')
    return JSON.parse(await readFile(await (await pending).path(), 'utf8'))
  }

  await page.goto(server.resolvedUrls.local[0] + '?mcpPort=0')
  await click('Создать карт')
  await click('Создать')
  await page.waitForSelector('.stage canvas')
  await key('o')
  const modal = page.locator('.modal')
  await modal.getByRole('tab', { name: /Объекты/ }).click()
  await modal.locator('.catalog-card').getByText('Колесо', { exact: true }).click()
  await modal.getByText('Добавить в центр', { exact: true }).click()
  const original = (await readProject()).objects[0]
  await click(original.name)
  await key('Control+c')
  assert.equal((await readProject()).objects.length, 1)
  await key('Control+v')
  const copied = (await readProject()).objects
  assert.equal(copied.length, 2)
  assert.notEqual(copied[1].id, original.id)
  assert.notDeepEqual(copied[1].pos, original.pos)
  assert.deepEqual(copied[1].params, original.params)

  const search = page.getByLabel('Поиск деталей')
  await search.fill('clipboard text')
  await search.press('Control+a')
  await search.press('Control+x')
  assert.equal(await search.inputValue(), '')
  await search.press('Control+v')
  assert.equal(await search.inputValue(), 'clipboard text')
  await search.fill('')
  assert.deepEqual((await readProject()).objects, copied)

  await click(original.name)
  await key('Control+x')
  assert.deepEqual((await readProject()).objects.map(({ id }) => id), [copied[1].id])
  await key('Control+v')
  const restored = (await readProject()).objects.at(-1)
  assert.equal(restored.name, original.name)
  assert.deepEqual(restored.pos, original.pos)
  await key('Control+z')
  assert.equal((await readProject()).objects.length, 1, 'undo paste')
  await key('Control+z')
  assert.deepEqual((await readProject()).objects, copied, 'undo cut')
  assert.deepEqual(errors, [])
  console.log('Object clipboard UI OK: copy, paste, cut, editable fields, and undo')
} finally {
  await browser?.close()
  await new Promise((resolve) => server.httpServer.close(resolve))
}
