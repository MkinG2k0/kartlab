import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import * as T from 'three'
import { createServer } from 'vite'

const server = await createServer({ server: { host: '127.0.0.1', port: 0, strictPort: false, hmr: false } })
await server.listen()
let browser
try {
  // Unit verification of plane-attached dimension layout & 3D corner/edge snapping
  const { member } = await server.ssrLoadModule('/src/entities/project/geometry/mesh.ts')
  const { findMeasurementSnap } = await server.ssrLoadModule('/src/widgets/editor/lib/guides.ts')
  const { layoutPointDimension } = await server.ssrLoadModule('/src/features/inspect-project/model/measurements.ts')

  const part = {
    id: 'raised',
    name: 'Верхняя балка',
    pts: [[-200, 0, 200], [200, 0, 200]],
    w: 30,
    h: 30,
    t: 2,
    color: '#ffbe18',
    round: false,
  }
  const mesh = member(part)
  const root = new T.Group()
  root.add(mesh)
  root.updateMatrixWorld(true)

  const cam = new T.OrthographicCamera(-400, 400, 300, -300, 0.1, 10000)
  cam.up.set(0, 0, 1)
  cam.position.set(0, -1000, 700)
  cam.lookAt(0, 0, 200)
  cam.updateMatrixWorld(true)
  const project = (pt) => {
    const p = pt.clone().project(cam)
    return new T.Vector2(((1 + p.x) * 800) / 2, ((1 - p.y) * 600) / 2)
  }

  const targetCorner = new T.Vector3(-200, -15, 215)
  const sc = project(targetCorner)
  const ray = new T.Raycaster()
  ray.setFromCamera(new T.Vector2((2 * sc.x) / 800 - 1, 1 - (2 * sc.y) / 600), cam)
  const cornerHit = findMeasurementSnap(ray, root, [part], project, sc, [], [])
  assert.equal(cornerHit?.kind, 'corner')
  assert.equal(cornerHit?.label, 'Угол')
  assert.ok(cornerHit.point.distanceTo(targetCorner) < 1e-3)

  const edgePt = new T.Vector3(40, -15, 215)
  const se = project(edgePt)
  ray.setFromCamera(new T.Vector2((2 * se.x) / 800 - 1, 1 - (2 * se.y) / 600), cam)
  const edgeHit = findMeasurementSnap(ray, root, [part], project, se, [], [])
  assert.equal(edgeHit?.kind, 'edge')
  assert.ok(Math.abs(edgeHit.point.z - 215) < 1e-3)

  const obstacle = { min: [-150, -80, 100], max: [150, 80, 320] }
  const xy = layoutPointDimension([-120, 0, 200], [120, 0, 260], 'XY', undefined, [obstacle], [0, 0.5, -0.8])
  assert.ok(Math.abs(xy.q1[2] - xy.q2[2]) < 1e-6 && xy.q1[2] > obstacle.max[2])
  const auto = layoutPointDimension([-120, 0, 200], [120, 0, 260], 'auto', undefined, [obstacle], [0, 0.5, -0.8])
  const dOrig = new T.Vector3(-120, 0, 200).distanceTo(new T.Vector3(120, 0, 260))
  const dAuto = new T.Vector3(...auto.q1).distanceTo(new T.Vector3(...auto.q2))
  assert.ok(Math.abs(dOrig - dAuto) < 1e-4)

  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--enable-unsafe-swiftshader'],
  })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const origin = server.resolvedUrls.local[0] + '?mcpPort=0'
  const projectId = '516c7426-a7f3-485f-9070-1285ea4e6116'
  await page.goto(origin)

  await page.evaluate(async (id) => {
    const { initialize, write } = await import('/src/entities/project/repository/storage.ts')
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

  // Left sidebar should switch to the Замеры tab
  const leftMeasurementsTab = page.locator('#left-tab-measurements')
  await leftMeasurementsTab.waitFor()
  assert.equal(await leftMeasurementsTab.getAttribute('aria-selected'), 'true')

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
  await page.getByRole('button', { name: 'XY', exact: true }).last().click()
  await canvas.click({ position: { x: width / 2 - 35, y: height / 2 + 55 } })
  await canvas.click({ position: { x: width / 2 + 50, y: height / 2 + 55 } })
  await current.getByText('На плоскости XY', { exact: true }).waitFor()
  assert.match(await current.innerText(), /ΔX/)
  await pin.click()
  const saved = page.locator('.tree .measure-saved-item')
  await saved.nth(1).waitFor()
  assert.equal(await page.locator('.measurement-labels span').count(), 2)

  const { points, itemId, plane } = await page.evaluate(async (id) => {
    const { initialize } = await import('/src/entities/project/repository/storage.ts')
    const { parseProject } = await import('/src/entities/project/model/model.ts')
    const project = (await initialize()).find((p) => p.id === id)
    const pins = parseProject(JSON.stringify(project)).measurements
    const ptPin = pins.find((pin) => pin.kind === 'points')
    return {
      points: ptPin.points,
      plane: ptPin.plane,
      itemId: pins.find((pin) => pin.kind === 'item').itemId,
    }
  }, projectId)
  assert.equal(itemId, 'tube')
  assert.equal(points.length, 2)
  assert.equal(plane, 'XY')

  await page.reload()
  // In normal mode (before entering Замеры), measurements must NOT be shown on the 3D scene
  assert.equal(await page.locator('.measurement-labels span').count(), 0)
  assert.equal(await page.locator('#left-tab-parts').getAttribute('aria-selected'), 'true')

  await measurements.click()
  assert.equal(await saved.count(), 2)
  assert.equal(await page.locator('.measurement-labels span').count(), 2)

  // Navigation mode inside Замеры: LMB drag orbits without picking or adding points, overlays remain visible
  const navBtn = page.getByRole('button', { name: 'Навигация', exact: true })
  await navBtn.click()
  assert.equal(await navBtn.getAttribute('aria-pressed'), 'true')
  const beforeDragLabelPos = await page.locator('.measurement-labels span').first().evaluate((el) => ({
    left: el.style.left,
    top: el.style.top,
  }))
  await page.mouse.move(width / 2, height / 2)
  await page.mouse.down()
  await page.mouse.move(width / 2 + 80, height / 2 + 40, { steps: 4 })
  await page.mouse.up()
  assert.equal(await saved.count(), 2)
  assert.equal(await page.locator('.measurement-labels span').count(), 2)
  const afterDragLabelPos = await page.locator('.measurement-labels span').first().evaluate((el) => ({
    left: el.style.left,
    top: el.style.top,
  }))
  assert.notDeepEqual(afterDragLabelPos, beforeDragLabelPos)

  // Editing a saved dimension updates its offset; choosing another plane clears that offset.
  await saved.nth(1).locator('.tree-measure-select').click()
  const offsetReset = page.getByRole('button', { name: 'Сбросить вынос', exact: true })
  assert.equal(await offsetReset.count(), 0)
  await page.getByRole('button', { name: '+20', exact: true }).click()
  await offsetReset.waitFor()
  await page.getByRole('group', { name: 'Плоскость размера', exact: true })
    .getByRole('button', { name: 'XZ', exact: true }).click()
  await offsetReset.waitFor({ state: 'detached' })
  assert.equal(await saved.nth(1).locator('.measure-plane-badge').innerText(), 'XZ')

  await page.getByRole('button', { name: 'Снять замер «Тестовая труба»' }).click()
  await saved.nth(1).waitFor({ state: 'detached' })
  assert.equal(await saved.count(), 1)

  // Undo & Redo buttons and Ctrl+Z / Ctrl+Y must work inside measurement mode
  const undoBtn = page.getByRole('button', { name: 'Назад', exact: true })
  const redoBtn = page.getByRole('button', { name: 'Вперёд', exact: true })
  await undoBtn.waitFor()
  await undoBtn.click()
  await saved.nth(1).waitFor()
  assert.equal(await saved.count(), 2)
  await redoBtn.click()
  await saved.nth(1).waitFor({ state: 'detached' })
  assert.equal(await saved.count(), 1)
  await page.keyboard.press('Control+KeyZ')
  await saved.nth(1).waitFor()
  assert.equal(await saved.count(), 2)
  await page.keyboard.press('Control+KeyY')
  await saved.nth(1).waitFor({ state: 'detached' })
  assert.equal(await saved.count(), 1)

  await page.keyboard.press('Escape')
  assert.equal(await measurements.getAttribute('aria-pressed'), 'false')
  // After closing Замеры, overlays must be hidden again in normal mode
  assert.equal(await page.locator('.measurement-labels span').count(), 0)
  console.log('Замеры: вкладка слева, привязка к углам и граням, плоскость и скрытие в обычном режиме проверены')
} finally {
  await browser?.close()
  await server.close()
}
