import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { preview } from 'vite'

const port = Number(process.env.KARTLAB_SURFACE_TEST_PORT || 5197)
const server = await preview({ preview: { host: '127.0.0.1', port, strictPort: true, open: false } })
let browser
try {
  const fixture = JSON.parse(await readFile(new URL('../docs/five-tubes.kart.json', import.meta.url), 'utf8'))
  fixture.groups.frame = 'Контрольная группа'
  fixture.parts[0].group = 'frame'
  fixture.parts[1].group = 'frame'
  fixture.measurements = [
    {
      id: 'check-span',
      kind: 'points',
      points: [
        [0, 0, 0],
        [100, 0, 0],
      ],
      name: 'Ширина рамы',
      plane: 'XY',
    },
  ]
  delete fixture.joints

  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--enable-unsafe-swiftshader'],
  })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  page.on('pageerror', (error) => errors.push(String(error)))
  await page.goto(server.resolvedUrls.local[0] + '?mcpPort=0')
  await page.getByLabel('Импорт проекта из JSON').setInputFiles({
    name: 'surface.kart.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(fixture)),
  })
  await page.getByLabel('Рабочая область 3D').waitFor()
  const toolbar = page.locator('.toolbar')
  const tree = page.locator('.tree')
  const grid = toolbar.getByRole('button', { name: 'Сетка', exact: true })
  const originalGrid = await grid.getAttribute('aria-pressed')
  await grid.click()
  assert.notEqual(await grid.getAttribute('aria-pressed'), originalGrid)
  await page.getByTitle('Спереди', { exact: true }).click()
  assert.match(await page.locator('.ed-foot').innerText(), /Плоскость XZ/)
  await toolbar.getByRole('button', { name: 'Симметрия', exact: true }).click()
  await page.getByRole('group', { name: 'Настройки симметрии' }).waitFor()
  await toolbar.getByRole('button', { name: 'Симметрия', exact: true }).click()
  assert.equal(await page.getByRole('group', { name: 'Настройки симметрии' }).count(), 0)
  await toolbar.getByTitle('Дерево деталей', { exact: true }).click()
  assert.equal(await tree.count(), 0)
  await toolbar.getByTitle('Дерево деталей', { exact: true }).click()
  await tree.waitFor()

  const group = tree.locator('.branch').filter({ hasText: 'Контрольная группа' })
  const fold = group.getByTitle('Свернуть или раскрыть', { exact: true })
  assert.equal(await group.locator('.leaves .tree-item').count(), 2)
  await fold.click()
  assert.equal(await group.locator('.leaves').count(), 0)
  await fold.click()
  const firstItem = group.locator('.leaves .tree-item').first()
  await firstItem.click()
  assert.match(await tree.locator('.tree-total').innerText(), /Выбрано · 1/)
  await group.getByTitle('Видимость группы', { exact: true }).click()
  assert.equal(await group.locator('.invisible-part').count(), 2)
  await group.getByTitle('Видимость группы', { exact: true }).click()
  assert.equal(await group.locator('.invisible-part').count(), 0)

  const canvas = page.getByLabel('Рабочая область 3D')
  const originalCanvas = await canvas.elementHandle()
  await group.locator('.leaves .tree-item').first().click()
  const gizmo = page.getByRole('group', { name: 'Оси перемещения' })
  await gizmo.getByRole('button', { name: 'Вдоль грани', exact: true }).click()
  assert.equal(
    await gizmo.getByRole('button', { name: 'Вдоль грани', exact: true }).getAttribute('class'),
    'on',
  )
  await toolbar.getByTitle('Вращать · R', { exact: true }).click()
  const rotation = page.getByRole('group', { name: 'Поворот детали' })
  await rotation.getByTitle('Плоскость XY · Ось Z', { exact: true }).click()
  await rotation.getByLabel('Угол поворота').fill('15')
  await rotation.getByRole('button', { name: 'Отменить поворот', exact: true }).click()
  assert.equal(await rotation.count(), 0)

  await page.getByRole('button', { name: 'Инспекция', exact: true }).click()
  const inspection = page.getByRole('region', { name: 'Режим инспекции' })
  const section = inspection.getByLabel('Разрез активен', { exact: true })
  assert.equal(await section.isChecked(), false)
  await inspection.getByRole('button', { name: 'Y (XZ)', exact: true }).click()
  assert.equal(await section.isChecked(), true)
  await inspection.getByLabel('Угол 1 ползунок', { exact: true }).fill('15')
  await inspection.getByRole('button', { name: 'Обратная', exact: true }).click()
  assert.equal(
    await inspection.getByRole('button', { name: 'Обратная', exact: true }).getAttribute('class'),
    'on',
  )
  await inspection.getByRole('tab', { name: 'Кинематика', exact: true }).click()
  await page.getByLabel('Таймлайн кинематики', { exact: true }).waitFor()
  const timeline = page.getByLabel('Таймлайн кинематики', { exact: true })
  const timelineBeforeResize = await timeline.inputValue()
  const resizeHandle = page.getByRole('separator', { name: 'Изменить ширину панели деталей' })
  const widthBeforeResize = Number(await resizeHandle.getAttribute('aria-valuenow'))
  await resizeHandle.press('ArrowRight')
  assert.equal(Number(await resizeHandle.getAttribute('aria-valuenow')), widthBeforeResize + 16)
  assert.equal(await timeline.inputValue(), timelineBeforeResize, 'handled resize arrows must not scrub the timeline')
  await resizeHandle.press('ArrowLeft')
  await inspection.getByRole('button', { name: 'Диагоналка', exact: true }).click()
  await inspection.getByRole('button', { name: 'Сброс 0', exact: true }).click()
  await inspection.getByRole('button', { name: 'Готово', exact: true }).click()
  assert.equal(await inspection.count(), 0)
  assert.ok(await canvas.evaluate((current, created) => current === created, originalCanvas))
  await originalCanvas.dispose()

  await tree.getByRole('tab', { name: /^Замеры/ }).click()
  await tree.getByText('Ширина рамы', { exact: true }).click()
  assert.equal(await tree.locator('.tree-measure-item.is-selected').count(), 1)
  assert.equal(await toolbar.isVisible(), false)
  await tree.getByRole('button', { name: 'Снять замер «Ширина рамы»' }).click()
  assert.equal(await tree.locator('.tree-measure-item').count(), 0)

  await page.getByRole('button', { name: 'Сборка шаг за шагом' }).click()
  await page.locator('.assembly-panel').waitFor()
  assert.equal(await tree.locator('.asm-row.asm-current').count(), 1)
  assert.equal(await toolbar.isVisible(), false)
  const toggleAll = tree.getByRole('button', { name: 'Свернуть или раскрыть все группы' })
  await toggleAll.click()
  assert.equal(await tree.locator('.asm-row').count(), 0)
  await toggleAll.click()
  assert.equal(await tree.locator('.asm-row').count(), fixture.parts.length)
  await tree.locator('.asm-group-row .asm-check-btn').first().click()
  assert.equal(await tree.locator('.asm-group-done').count(), 1)
  await page.getByLabel('Закрыть режим сборки', { exact: true }).click()
  assert.equal(await toolbar.isVisible(), true)

  assert.deepEqual(errors, [])
  console.log(
    'Editor surface OK: toolbars, views, symmetry, group selection/folding/visibility, viewport rotation and inspection, saved measurements and assembly.',
  )
} finally {
  await browser?.close()
  await new Promise((resolve) => server.httpServer.close(resolve))
}
