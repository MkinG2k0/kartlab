import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { preview } from 'vite'

const port = Number(process.env.KARTLAB_VIEW_TEST_PORT || 5198)
const server = await preview({
  preview: { host: '127.0.0.1', port, strictPort: true, open: false },
})
let browser
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--enable-unsafe-swiftshader'],
  })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', (error) => errors.push(String(error)))
  // Observe actual persistence, without modifying the saved data or the pointer handlers.
  await page.addInitScript(() => {
    window.viewTestWrites = 0
    const original = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('kartlab.pending.')) window.viewTestWrites++
      return original.call(this, key, value)
    }
  })
  await page.goto(server.resolvedUrls.local[0] + '?mcpPort=0')
  const button = (name) => page.getByRole('button', { name, exact: true })
  const key = (name) => page.keyboard.press(name)
  const writes = () => page.evaluate(() => window.viewTestWrites)
  const exportProject = async () => {
    await button('Экспорт').click()
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByText('JSON', { exact: true }).click(),
    ])
    return JSON.parse(await readFile(await download.path(), 'utf8'))
  }
  await button('Создать карт').click()
  await page.getByLabel('Название', { exact: true }).fill('Viewport interactions')
  await button('Создать').click()

  const canvas = page.getByLabel('Рабочая область 3D')
  const marker = page.locator('.snap-marker')
  await canvas.waitFor()
  const bounds = await canvas.boundingBox()
  assert.ok(bounds)
  // Work in a predictable top view. All pointer coordinates are inside the actual canvas.
  const y = Math.round(bounds.y + bounds.height * 0.45)
  const start = { x: Math.round(bounds.x + bounds.width * 0.24), y }
  const end = { x: Math.round(bounds.x + bounds.width * 0.65), y }
  const join = { x: Math.round((start.x + end.x) / 2), y }
  const branch = { x: join.x, y: Math.round(bounds.y + bounds.height * 0.76) }
  const clickAt = ({ x, y }) => page.mouse.click(x, y)

  await key('l')
  await clickAt(start)
  await clickAt(end)
  await key('l')
  await clickAt(branch)
  await page.mouse.move(join.x - 3, join.y + 3)
  assert.equal(await marker.isVisible(), true)
  assert.equal(await marker.getAttribute('data-label'), 'Середина')
  await clickAt({ x: join.x - 3, y: join.y + 3 })

  const before = await exportProject()
  assert.equal(before.parts.length, 2)
  const [host, dragged] = before.parts
  const midpoint = host.pts[0].map((coord, axis) => (coord + host.pts[1][axis]) / 2)
  assert.deepEqual(dragged.pts[1], midpoint)

  // Select the branch by clicking its geometry, not by using the sidebar.
  await clickAt({ x: start.x, y: branch.y })
  assert.equal(await page.locator('.tree-row.picked').count(), 0)
  await clickAt({ x: join.x, y: Math.round((join.y + branch.y) / 2) })
  assert.equal(await page.locator('.tree-row.picked .tree-item').innerText(), dragged.name)
  const baselineWrites = await writes()

  // Starting close to the visible handle and releasing close (not exactly on) the endpoint
  // must pick a node and snap it to the host without moving the branch's other endpoint.
  const dragNode = async () => {
    await page.mouse.move(join.x, join.y)
    await page.mouse.down()
    await page.mouse.move(end.x - 5, end.y + 4, { steps: 8 })
    assert.equal(await marker.isVisible(), true)
    assert.equal(await marker.getAttribute('data-label'), 'Узел')
    assert.equal(await writes(), baselineWrites, 'pointer movement is preview only')
  }
  await dragNode()
  // Escape cancels the real mouse drag: releasing the button must not write a revision.
  await key('Escape')
  await page.mouse.up()
  assert.deepEqual((await exportProject()).parts, before.parts)
  assert.equal(await writes(), baselineWrites)

  // Escape clears selection; select the branch again before starting the committed drag.
  await clickAt({ x: join.x, y: Math.round((join.y + branch.y) / 2) })
  await dragNode()
  await page.mouse.up()
  const after = await exportProject()
  const expected = [
    host,
    { ...dragged, pts: [dragged.pts[0], host.pts[1]] },
  ]
  assert.deepEqual(after.parts, expected)
  assert.equal(await writes(), baselineWrites + 1, 'a whole drag writes one revision')
  await key('Control+z')
  assert.deepEqual((await exportProject()).parts, before.parts)
  await key('Control+y')
  assert.deepEqual((await exportProject()).parts, expected)

  await page.reload()
  await canvas.waitFor()
  assert.deepEqual((await exportProject()).parts, expected)
  assert.deepEqual(errors, [])
  console.log('View interaction OK: canvas selection, midpoint/endpoint snapping, drag cancel/commit, undo/redo and reload')
} finally {
  await browser?.close()
  await new Promise((resolve) => server.httpServer.close(resolve))
}
