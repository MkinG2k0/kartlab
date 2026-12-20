import assert from 'node:assert/strict'
import { EventEmitter, once } from 'node:events'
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
  page.on('pageerror', (e) => errors.push(String(e)))
  // Intercept only the loopback transport. The actual browser MCP dispatcher,
  // editor commands, saves, IndexedDB and UI run unchanged.
  let socket,
    sequence = 0
  const replies = new Map()
  const transport = new EventEmitter()
  const waitForHello = () => once(transport, 'hello', { signal: AbortSignal.timeout(15000) })
  await page.routeWebSocket('ws://127.0.0.1:4179/', (ws) => {
    ws.onMessage((raw) => {
      const msg = JSON.parse(String(raw))
      if (msg.type === 'hello') {
        socket = ws
        transport.emit('hello')
      }
      replies.get(msg.id)?.(msg)
    })
  })
  async function rpc(method, params = {}) {
    assert.ok(socket, 'MCP connection')
    const id = String(++sequence)
    const result = await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(Error('MCP timeout: ' + method)), 5000)
      replies.set(id, (msg) => {
        clearTimeout(timeout)
        replies.delete(id)
        resolve(msg)
      })
      socket.send(JSON.stringify({ id, method, params }))
    })
    if (result.error) throw Error(result.error)
    return result.result
  }
  await page.addInitScript(() => {
    window.projectWrites = 0
    const original = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('kartlab.pending.')) window.projectWrites++
      return original.call(this, key, value)
    }
  })
  const writes = () => page.evaluate(() => window.projectWrites)
  const key = (k) => page.keyboard.press(k)
  const click = (s) => page.getByText(s, { exact: true }).first().click()
  const field = (s) => page.getByLabel(s, { exact: true }).first()
  async function set(label, value) {
    await field(label).fill(String(value))
    await field(label).press('Enter')
  }
  async function addPoint(values) {
    const triple = page.locator('.inspector .triple').last()
    for (const [i, label] of ['X', 'Y', 'Z'].entries()) {
      const input = triple.getByLabel(label, { exact: true })
      await input.fill(String(values[i]))
      await input.press('Enter')
    }
    await click('Поставить точку')
  }
  const history = (id) =>
    page.evaluate((id) => {
      const { undo, redo } = JSON.parse(localStorage.getItem('kartlab.history.' + id))
      return [undo.length, redo.length]
    }, id)
  const corner = async () => {
    await click('Скруглить угол')
    await set('Радиус R', 60)
    await page.locator('.fillet-box').waitFor()
  }
  await Promise.all([waitForHello(), page.goto(server.resolvedUrls.local[0] + '?mcpPort=4179')])
  await click('Создать карт')
  await click('Создать')
  await page.waitForSelector('.stage canvas')

  // Panel resize policy and storage survive editor-controller/wiring changes.
  const leftSeparator = page.getByRole('separator', { name: 'Изменить ширину панели деталей' })
  const rightSeparator = page.getByRole('separator', { name: 'Изменить ширину панели свойств' })
  await leftSeparator.press('ArrowRight')
  assert.equal(await leftSeparator.getAttribute('aria-valuenow'), '261')
  await rightSeparator.press('Shift+ArrowLeft')
  assert.equal(await rightSeparator.getAttribute('aria-valuenow'), '326')
  await page.waitForFunction(() =>
    localStorage.getItem('kartlab.panel.leftWidth') === '261' &&
    localStorage.getItem('kartlab.panel.rightWidth') === '326',
  )
  await Promise.all([waitForHello(), page.reload()])
  await page.waitForSelector('.stage canvas')
  assert.equal(await leftSeparator.getAttribute('aria-valuenow'), '261')
  assert.equal(await rightSeparator.getAttribute('aria-valuenow'), '326')
  await leftSeparator.press('Home')
  await rightSeparator.press('Home')
  assert.equal(await leftSeparator.getAttribute('aria-valuenow'), '245')
  assert.equal(await rightSeparator.getAttribute('aria-valuenow'), '286')
  const exportDialog = page.getByRole('dialog', { name: 'Экспорт проекта' })
  const exportButton = (format) => exportDialog.getByRole('button', { name: new RegExp('^' + format) })
  async function checkExportAvailability(canExport3D) {
    for (const format of ['STEP', 'GLB', 'STL']) {
      assert.equal(await exportButton(format).isEnabled(), canExport3D, format + ' availability')
    }
    assert.ok(await exportButton('JSON').isEnabled(), 'JSON stays available')
  }
  await click('Экспорт')
  await checkExportAvailability(false)
  await exportDialog.getByRole('button', { name: 'Закрыть' }).click()
  const renamed = 'Проверка имени проекта'
  await page.getByTitle('Переименовать проект').click()
  const nameDialog = page.getByRole('dialog', { name: 'Название проекта' })
  await nameDialog.getByLabel('Название').fill(renamed)
  await nameDialog.getByRole('button', { name: 'Сохранить' }).click()
  assert.equal((await rpc('get_project')).name, renamed)

  await key('p')
  await click('Круг')
  await set('Диаметр', 30)
  await set('Стенка', 2)
  await addPoint([0, 0, 0])
  await addPoint([300, 0, 0])
  await addPoint([300, 300, 0])
  await key('Enter')
  await page.getByTitle('Предыдущий узел').click()
  let base = await rpc('get_project')
  const mcpOpener = page.getByTitle('Открыть статус и журнал команд MCP', { exact: true })
  await mcpOpener.click()
  const mcpDialog = page.getByRole('dialog', { name: 'MCP-сервер KartLab' })
  await mcpDialog.waitFor()
  await key('Delete')
  await key('Control+z')
  await key('Control+a')
  assert.deepEqual(await rpc('get_project'), base, 'dialog keys must not mutate the background project')
  const focusIsInside = () => mcpDialog.evaluate((element) => element.contains(document.activeElement))
  assert.ok(await focusIsInside())
  await mcpDialog.getByRole('button', { name: 'Закрыть', exact: true }).focus()
  await key('Shift+Tab')
  assert.ok(await focusIsInside(), 'reverse Tab wraps within the modal')
  await key('Tab')
  assert.ok(await focusIsInside(), 'Tab wraps within the modal')
  await page.getByTitle('Переименовать проект').evaluate((element) => element.focus())
  assert.ok(await focusIsInside(), 'outside focus is redirected to the top dialog')
  await key('Escape')
  assert.equal(await mcpDialog.count(), 0)
  assert.ok(await mcpOpener.evaluate((element) => element === document.activeElement), 'dialog restores opener focus')
  // The path inspector commits topology edits once and restores the original path on undo.
  await click('Вставить узел после')
  assert.equal((await rpc('get_project')).parts[0].pts.length, 4)
  await click('Разделить в узле')
  assert.equal((await rpc('get_project')).parts.length, 2)
  await key('Control+z')
  assert.equal((await rpc('get_project')).parts.length, 1)
  await key('Control+z')
  assert.deepEqual((await rpc('get_project')).parts, base.parts)
  await page.locator('.tree-list').getByText(base.parts[0].name, { exact: true }).click()
  await page.locator('.node-chip').nth(1).click()
  await click('Замкнуть контур')
  assert.equal((await rpc('get_project')).parts[0].closed, true)
  await click('Разомкнуть в узле')
  assert.ok(!(await rpc('get_project')).parts[0].closed)
  await key('Control+z')
  await key('Control+z')
  assert.deepEqual((await rpc('get_project')).parts, base.parts)
  await page.locator('.tree-list').getByText(base.parts[0].name, { exact: true }).click()
  await page.locator('.node-chip').nth(1).click()
  await click('Экспорт')
  await checkExportAvailability(true)
  await exportDialog.getByRole('button', { name: 'Закрыть' }).click()
  base = await rpc('get_project')
  const baseline = await history(base.id)
  const before = await writes()
  const target = { id: base.parts[0].id, nodeIndex: 1 }
  await corner()
  assert.ok(await page.getByText('Сохранить как свой объект', { exact: true }).isDisabled())
  assert.deepEqual(await rpc('get_project'), base)
  assert.equal((await rpc('fillet_corner', target)).applied, false)
  for (const [name, args] of [
    ['undo', {}],
    ['fillet_corner', { ...target, radius: 55 }],
    ['export', { format: 'glb' }],
    ['clear_project', {}],
    ['create_project', { name: 'Blocked' }],
    ['set_workspace', { grid: false }],
  ]) {
    await assert.rejects(() => rpc(name, args), /предварительное изменение/)
  }
  await click('Экспорт')
  await checkExportAvailability(false)
  const download = page.waitForEvent('download')
  await exportButton('JSON').click()
  const copy = JSON.parse(await readFile(await (await download).path(), 'utf8'))
  assert.deepEqual(copy.parts, base.parts)
  assert.equal(copy.date, base.date)
  assert.equal(await writes(), before)
  assert.deepEqual(await history(base.id), baseline)
  await click('Отмена')
  assert.equal(await writes(), before)
  await corner()
  await Promise.all([waitForHello(), page.reload()])
  await page.waitForSelector('.stage canvas')
  assert.equal(await page.locator('.fillet-box').count(), 0)
  assert.deepEqual(await rpc('get_project'), base)
  assert.deepEqual(await history(base.id), baseline)
  await page.locator('.tree-list .tree-item').first().click()
  await page.getByTitle('Следующий узел').click()
  await corner()
  const afterReload = await writes()
  await click('Применить')
  const applied = await rpc('get_project')
  assert.equal(applied.parts[0].pts.length, 4)
  assert.ok(applied.date > base.date)
  assert.equal(await writes(), afterReload + 1)
  assert.deepEqual(await history(base.id), [baseline[0] + 1, 0])
  await key('Control+z')
  assert.deepEqual((await rpc('get_project')).parts, base.parts)
  await key('Control+y')
  assert.deepEqual((await rpc('get_project')).parts, applied.parts)
  await key('o')
  const modal = page.locator('.modal')
  await modal.getByRole('tab', { name: /Объекты/ }).click()
  await modal.locator('.catalog-card').getByText('Амортизатор', { exact: true }).click()
  await modal.getByLabel('Длина по осям', { exact: true }).fill('320')
  await modal.getByLabel('Длина по осям', { exact: true }).press('Enter')
  await modal.getByText('Добавить в центр', { exact: true }).click()
  const shock = await rpc('get_project')
  const selectShock = () =>
    page
      .locator('.tree-list')
      .getByText(/^Амортизатор/)
      .first()
      .click()
  await selectShock()
  const range = field('Длина по осям ползунок')
  const beforeDrag = await writes()
  const sliderHistory = await history(base.id)
  await range.fill('370')
  await range.press('Escape')
  assert.equal(await field('Длина по осям').inputValue(), '320')
  assert.equal(await writes(), beforeDrag)
  await range.fill('390')
  await range.press('Control+y')
  assert.equal(await field('Длина по осям').inputValue(), '390')
  await range.press('Control+z')
  assert.equal(await field('Длина по осям').inputValue(), '320')
  assert.equal(await writes(), beforeDrag)
  await range.fill('380')
  await range.fill('420')
  assert.equal(await field('Длина по осям').inputValue(), '420')
  assert.deepEqual(await rpc('get_project'), shock)
  assert.equal(await writes(), beforeDrag)
  await range.dispatchEvent('pointerup')
  await range.blur()
  assert.equal((await rpc('get_project')).objects[0].params.length, 420)
  assert.equal(await writes(), beforeDrag + 1)
  assert.deepEqual(await history(base.id), [sliderHistory[0] + 1, 0])
  const length = field('Длина по осям')
  await length.fill('999')
  await length.press('Control+z')
  assert.equal((await rpc('get_project')).objects[0].params.length, 320)
  assert.equal(await length.inputValue(), '320')
  assert.ok(await length.evaluate((input) => input === document.activeElement))
  await length.blur()
  assert.equal((await rpc('get_project')).objects[0].params.length, 320, 'blur must not commit the stale 999 draft')
  await range.focus()
  await range.press('Control+Shift+z')
  assert.equal((await rpc('get_project')).objects[0].params.length, 420)
  assert.ok(await range.evaluate((input) => input === document.activeElement))
  assert.deepEqual(await history(base.id), [sliderHistory[0] + 1, 0])
  // The same editor inside a custom object has two boundaries: finishing a
  // slider updates the unpublished template scene; only publishing changes the library.
  const name = 'Проверка черновика амортизатора'
  const { definition: template } = await rpc('create_custom_object', {
    selection: { ids: [shock.objects[0].id] },
    definition: { name },
  })
  const published = async () => (await rpc('get_custom_object', { id: template.id })).definition
  await page.getByTitle('К проектам').click()
  await click('Конструктор объектов')
  await click(name)
  await page.locator('.builder-shell').getByLabel('Рабочая область 3D').waitFor()
  const publish = page.getByRole('button', { name: 'Сохранить шаблон', exact: true })
  assert.ok(await publish.isDisabled())
  await selectShock()
  await range.fill('450')
  assert.ok(await publish.isDisabled())
  assert.deepEqual(await published(), template)
  await range.blur()
  assert.ok(await publish.isEnabled())
  assert.deepEqual(await published(), template)
  await key('Control+z')
  await selectShock()
  assert.equal(await field('Длина по осям').inputValue(), '420')
  await key('Control+y')
  await selectShock()
  assert.equal(await field('Длина по осям').inputValue(), '450')
  assert.deepEqual(await published(), template)
  await publish.click()
  await page.getByText('Шаблон обновлён во всех проектах', { exact: true }).waitFor()
  assert.equal((await published()).items[0].params.length, 450)
  assert.deepEqual(errors, [])
  console.log(
    'Editor transactions OK: path insert/split/close/open and undo, corner reload/cancel/apply, slider cancel/finalize, MCP read/write isolation, export, undo/redo, template publish.',
  )
} finally {
  await browser?.close()
  await new Promise((resolve) => server.httpServer.close(resolve))
}
