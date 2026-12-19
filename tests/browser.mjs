import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { chromium } from 'playwright'
import { preview } from 'vite'
import init from 'replicad-opencascadejs'
import { importSTEP, measureVolume, setOC } from 'replicad'
import { CubicBezierCurve3, Vector3 } from 'three'

if (!existsSync('dist/index.html')) throw Error('Сначала выполните npm run build')
const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
let browser
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--enable-unsafe-swiftshader'],
  })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.setDefaultTimeout(5000)
  await page.goto(server.resolvedUrls.local[0] + '?mcpPort=0')
  const click = (t) => page.getByText(t, { exact: true }).first().click()
  const key = (k) => page.keyboard.press(k)
  const toolbar = page.locator('.toolbar')
  const toolSettings = toolbar.getByRole('button', { name: 'Настройки инструментов', exact: true })
  const selectToolSetting = async (label, closesPanel = false) => {
    await toolSettings.click()
    await toolbar.getByRole('button', { name: label, exact: true }).click()
    if (!closesPanel) await toolSettings.click()
  }
  const showParameterGroups = async (scope) => {
    const search = scope.getByRole('textbox', { name: 'Найти параметр', exact: true })
    if (!await search.isVisible()) return
    const groups = search.locator('xpath=../..')
    const collapsed = groups.locator('button[aria-expanded="false"][aria-controls]')
    while (await collapsed.count()) await collapsed.first().click()
  }
  const field = (label, i = 0) => page.getByLabel(label, { exact: true }).nth(i)
  const set = async (label, val, i = 0) => {
    const l = field(label, i)
    if (!await l.isVisible()) {
      const modal = page.locator('.modal:visible')
      await showParameterGroups(await modal.count() ? modal.last() : page.locator('.inspector'))
    }
    await l.fill(String(val))
    await l.press('Enter')
  }
  const point = async (x, y) => {
    await page.mouse.move(x, y)
    await page.mouse.click(x, y)
  }
  const placeXYZ = async (x, y, z) => {
    const ins = page.locator('.inspector .triple').last()
    for (const [lbl, val] of [
      ['X', x],
      ['Y', y],
      ['Z', z],
    ]) {
      const inp = ins.getByLabel(lbl, { exact: true })
      await inp.fill(String(val))
      await inp.press('Enter')
    }
    await click('Поставить точку')
  }
  async function file(key) {
    await click('Экспорт')
    const d = page.waitForEvent('download', { timeout: 45000 })
    await click(key)
    const download = await d
    return readFile(await download.path())
  }
  await click('Создать карт')
  await field('Название').fill('Контрольный образец')
  await click('Создать')
  await page.waitForSelector('.stage canvas')
  await key('l')
  await point(480, 460)
  await point(830, 460)
  assert.equal(await field('Стенка').inputValue(), '2')
  assert.equal(await field('Длина стороны').inputValue(), '30')
  const x0 = Number(await field('X').last().inputValue())
  await set('Длина', '518,35')
  assert.equal(await field('Длина').inputValue(), '518,4')
  await set('Высота', 42)
  await key('g')
  await key('x')
  await page.keyboard.type('125.5')
  await key('Enter')
  assert.equal(Number((await field('X').last().inputValue()).replace(',', '.')), x0 + 125.5)
  // The rotation plane is independent of the current camera and drawing grid.
  const component = async (label, i) => Number((await field(label, i).inputValue()).replace(',', '.'))
  const span = async (label) => {
    const inputs = page.locator('.point-row').getByLabel(label, { exact: true })
    return (
      Number((await inputs.last().inputValue()).replace(',', '.')) -
      Number((await inputs.first().inputValue()).replace(',', '.'))
    )
  }
  const turn = async (axis, degrees) => {
    await key('r')
    await key(axis)
    await page.keyboard.type(String(degrees))
    await key('Enter')
  }
  await click('Поворот')
  await page.getByTitle('Плоскость XY · Ось Z').click()
  await field('Угол поворота').fill('90')
  await page.getByLabel('Применить поворот').click()
  assert.ok(Math.abs((await span('Y')) - 518.35) <= 0.1)
  await turn('x', 90)
  assert.ok(Math.abs((await span('Z')) - 518.35) <= 0.1)
  await turn('x', -90)
  await turn('z', -90)
  await click('Поворот')
  await page.getByTitle('Плоскость XZ · Ось Y').click()
  await page.mouse.move(550, 400)
  await page.mouse.down()
  await page.mouse.move(650, 400, { steps: 5 })
  await page.mouse.up()
  assert.equal(await component('Угол поворота', 0), 50)
  await key('Escape')
  assert.ok(Math.abs((await span('X')) - 518.35) <= 0.1)
  await click('Привязка')
  await click('Поворот')
  await page.getByTitle('Плоскость XY · Ось Z').click()
  await page.mouse.move(420, 345)
  await page.mouse.down()
  await page.mouse.move(651, 411, { steps: 5 })
  await page.mouse.up()
  assert.match(await field('Угол поворота').inputValue(), /^-?\d+,\d$/)
  await key('Escape')
  await click('Привязка')
  await key('r')
  await key('y')
  await page.keyboard.type('-90')
  await key('Enter')
  const beforeRoll = JSON.parse(await file('JSON')).parts[0]
  await set('Поворот профиля', 0)
  await turn('r', '30,5')
  assert.equal(await component('Поворот профиля', 0), 30.5)
  await click('Поворот')
  await click('Вдоль трубы')
  await set('Угол поворота', '-0,5')
  assert.equal(await component('Поворот профиля', 0), 30)
  await key('b')
  await click('Круг')
  await set('Диаметр', 38)
  await page.getByTitle('#78b9fa').click()
  await point(480, 570)
  await point(920, 570)
  await point(530, 250)
  await point(870, 360)
  const displayedCurveLength = Number((await field('Длина').inputValue()).replace(',', '.'))
  await key('m')
  await point(480, 570)
  await point(920, 570)
  assert.match(await page.locator('.hint').innerText(), /ΔX 1020/)
  await key('Escape')
  await click('3D')
  await key('Control+a')
  await key('Control+g')
  await click('Создать')
  await key('Shift+d')
  await key('Delete')
  await key('Control+z')
  await page.waitForSelector('.tree h2 small')
  assert.equal(await page.locator('.tree h2 small').innerText(), '4')
  await key('Control+y')
  await page.waitForFunction(() => document.querySelector('.tree h2 small')?.textContent === '2')
  await page.reload()
  await page.waitForSelector('.stage canvas')
  const json = await file('JSON'),
    p = JSON.parse(json)
  assert.equal(p.parts.length, 2)
  assert.equal(Object.keys(p.groups).length, 1)
  const [a, b] = p.parts
  const curveLength = new CubicBezierCurve3(...b.pts.map((point) => new Vector3(...point))).getLengths(4096).at(-1)
  assert.ok(Math.abs(displayedCurveLength - curveLength) <= 0.051)
  assert.deepEqual(a.pts, beforeRoll.pts)
  assert.ok(Math.abs(a.up[0] + 0.5) < 1e-8 && Math.abs(a.up[1] - Math.sqrt(0.75)) < 1e-8)
  assert.equal(a.group, b.group)
  assert.equal(a.round, false)
  assert.equal(b.round, true)
  assert.equal(b.color, '#78b9fa')
  assert.ok(Math.abs(a.pts[1][2] - a.pts[0][2] - 518.35) < 1e-8)
  const glb = await file('GLB')
  assert.equal(glb.toString('ascii', 0, 4), 'glTF')
  const scene = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)))
  assert.equal(scene.meshes.length, 2)
  assert.equal(scene.materials.length, 2)
  assert.ok(scene.nodes.some((n) => n.name === 'Группа 1'))
  const stl = await file('STL')
  assert.equal(stl.length, 84 + 50 * stl.readUInt32LE(80))
  const step = await file('STEP')
  assert.equal(step.toString().match(/MANIFOLD_SOLID_BREP/g)?.length, 2)
  setOC(await init())
  const body = await importSTEP(new Blob([step]))
  const [lo, hi] = body.solids[0].boundingBox.bounds
  assert.ok(Math.abs(hi[0] - lo[0] - (30 * Math.sqrt(0.75) + 42 * 0.5)) < 1e-4)
  assert.ok(Math.abs(hi[1] - lo[1] - (30 * 0.5 + 42 * Math.sqrt(0.75))) < 1e-4)
  // Compare with the exact areas of the two hollow sections.
  const expected = (30 * 42 - 26 * 38) * 518.35 + Math.PI * (19 ** 2 - 17 ** 2) * curveLength
  const actual = measureVolume(body)
  assert.ok(Math.abs(actual / expected - 1) < 0.0001)
  console.log('STEP volume', actual, 'mm³, expected', expected)
  await page.getByTitle('К проектам').click()
  await page
    .getByLabel('Импорт проекта из JSON')
    .setInputFiles({ name: 'test.kart.json', mimeType: 'application/json', buffer: json })
  await page.waitForSelector('.stage canvas')
  const imported = JSON.parse(await file('JSON'))
  assert.notEqual(imported.id, p.id)
  assert.deepEqual(imported.parts, p.parts)
  await page.getByTitle('К проектам').click()
  await click('Создать карт')
  await click('Создать')
  await page.waitForSelector('.stage canvas')
  await key('p')
  await click('Круг')
  await point(400, 590)
  await point(400, 410)
  await point(560, 410)
  await page.mouse.move(695, 285)
  await page.mouse.down()
  await page.mouse.move(760, 285, { steps: 4 })
  await page.mouse.up()
  await point(855, 410)
  await point(995, 410)
  await key('Enter')
  const openPath = JSON.parse(await file('JSON')).parts
  assert.equal(openPath.length, 1)
  assert.equal(openPath[0].pts.length, 6)
  assert.deepEqual(openPath[0].knots[3], { in: [-150, 0, 0], out: [150, 0, 0] })
  await point(695, 285)
  await click('Угол')
  await key('Control+z')
  await click('Контур 1')
  await click('Продолжить пером')
  await point(995, 590)
  await key('Backspace')
  await key('Control+y')
  await point(400, 590)
  await page.reload()
  await page.waitForSelector('.stage canvas')
  const closedPath = JSON.parse(await file('JSON')).parts
  assert.equal(closedPath.length, 1)
  assert.equal(closedPath[0].closed, true)
  assert.equal(closedPath[0].pts.length, 7)
  assert.deepEqual(closedPath[0].knots[3], openPath[0].knots[3])
  const pathSTEP = await file('STEP')
  // A closed hollow loop has separate outer and inner shells.
  assert.equal(pathSTEP.toString().match(/BREP_WITH_VOIDS/g)?.length, 1)
  const pathBody = await importSTEP(new Blob([pathSTEP]))
  await click('Контур 1')
  const pathLength = Number((await field('Длина').inputValue()).replace(',', '.'))
  assert.ok(Math.abs(measureVolume(pathBody) / (Math.PI * 56 * pathLength) - 1) < 0.001)
  await page.getByTitle('Следующий узел').click()
  await page.getByTitle('Следующий узел').click()
  await click('Вставить узел после')
  assert.equal(Number((await field('Длина').inputValue()).replace(',', '.')), pathLength)
  await page.getByTitle('К проектам').click()
  await click('Создать карт')
  await click('Создать')
  await page.waitForSelector('.stage canvas')
  await key('l')
  await placeXYZ(0, 0, 0)
  await placeXYZ(200, 0, 0)
  await key('l')
  await placeXYZ(200, 0, 0)
  await placeXYZ(200, 200, 0)
  await key('l')
  await placeXYZ(200, 200, 0)
  await placeXYZ(400, 200, 0)
  await key('Control+a')
  await click('Соединить в контур')
  assert.equal(await page.locator('.tree h2 small').innerText(), '1')
  assert.equal(await field('Длина').inputValue(), '600')
  await key('Control+z')
  assert.equal(await page.locator('.tree h2 small').innerText(), '3')
  await page.getByTitle('К проектам').click()
  await click('Создать карт')
  await click('Создать')
  await selectToolSetting('Все линии')
  await key('l')
  await point(480, 460)
  await point(830, 460)
  await key('l')
  await point(650, 690)
  await page.mouse.move(656, 457)
  const marker = page.locator('.snap-marker')
  assert.equal(await marker.getAttribute('data-label'), 'Середина')
  await point(656, 457)
  const points = () => page.locator('.point-row input').evaluateAll((inputs) => inputs.map((i) => i.value))
  assert.deepEqual((await points()).slice(3), ['-105', '70', '0'])
  const original = JSON.parse(await file('JSON')).parts
  await key('Control+a')
  await selectToolSetting('Стыки', true)
  await field('Зазор, мм').fill('0,5')
  await click('Закрыть свободные торцы')
  await page.locator('.joint-dialog .primary').click()
  const jointStatus = toolbar.locator('.toolbar-settings [role="status"]')
  const ready = () => jointStatus.filter({ hasText: /Стыки · 1(?:\s|$)/ }).waitFor({ state: 'attached', timeout: 30000 })
  await ready()
  const jointProject = JSON.parse(await file('JSON'))
  assert.deepEqual(jointProject.parts, original)
  assert.equal(jointProject.joints[0].gap, 0.5)
  assert.equal(jointProject.joints[0].ids.length, 2)
  const tee = await importSTEP(new Blob([await file('STEP')]))
  assert.equal(tee.solids.length, 2)
  const [[mainStart, mainEnd], [c, d]] = original.map((part) => part.pts)
  const branch = Math.hypot(c[0] - d[0], c[1] - d[1])
  const effectiveLength = Math.abs(mainStart[0] - mainEnd[0]) + branch * (1 - 15.5 / Math.abs(c[1] - d[1]))
  assert.ok(Math.abs(measureVolume(tee) - (224 * effectiveLength + 3 * 26 ** 2 * 2)) < 0.001)
  await key('Control+z')
  assert.equal(await jointStatus.count(), 0)
  await click('Линия 2')
  await page.mouse.move(654, 462)
  await page.mouse.down()
  await page.mouse.move(825, 459, { steps: 5 })
  assert.equal(await marker.getAttribute('data-label'), 'Узел')
  await page.mouse.up()
  assert.deepEqual((await points()).slice(3), ['300', '70', '0'])
  await key('l')
  await page.mouse.move(560, 465)
  assert.equal(await marker.getAttribute('data-label'), 'На линии')
  await key('s')
  assert.equal(await marker.isVisible(), false)
  await key('Escape')
  await page.reload()
  await page.waitForSelector('canvas.guides')
  assert.equal(await guides.getAttribute('aria-pressed'), 'true')
  await key('j')
  assert.equal(await page.locator('canvas.guides').isVisible(), false)
  const gridBtn = page.getByRole('button', { name: 'Сетка', exact: true })
  assert.equal(await gridBtn.getAttribute('aria-pressed'), 'true')
  await gridBtn.click()
  assert.equal(await gridBtn.getAttribute('aria-pressed'), 'false')
  // H/Alt+H control item visibility (covered below), not the drawing grid.
  await gridBtn.click()
  assert.equal(await gridBtn.getAttribute('aria-pressed'), 'true')
  await selectToolSetting('Стыки', true)
  await click('Вся рама · 2')
  await click('Обработать все стыки')
  await ready()
  await page.reload()
  await ready()
  const mitre = await importSTEP(new Blob([await file('STEP')]))
  assert.equal(mitre.solids.length, 2)
  const lengths = JSON.parse(await file('JSON')).parts.map(({ pts: [u, v] }) =>
    Math.hypot(u[0] - v[0], u[1] - v[1]),
  )
  assert.ok(Math.abs(measureVolume(mitre) - 224 * (lengths[0] + lengths[1])) < 0.001)
  await key('Control+a')
  await selectToolSetting('Стыки', true)
  await page.locator('.joint-dialog select').selectOption('butt')
  await page.getByTitle('Повысить приоритет').last().click()
  await page.locator('.joint-dialog .primary').click()
  await ready()
  const manual = JSON.parse(await file('JSON'))
  assert.equal(manual.joints.at(-1).ids[0], manual.parts[1].id)
  const butt = await importSTEP(new Blob([await file('STEP')]))
  assert.ok(Math.abs(measureVolume(butt.solids[1]) - 224 * lengths[1]) < 0.001)
  assert.ok(measureVolume(butt.solids[0].intersect(butt.solids[1])) < 0.001)
  // Both axes start in XY, but have different directions. Their rolls must be local.
  await turn('r', 35)
  await ready()
  const rolled = JSON.parse(await file('JSON'))
  for (const [i, part] of rolled.parts.entries()) {
    assert.deepEqual(part.pts, manual.parts[i].pts)
    const [u, v] = part.pts
    const [nx, ny, nz] = part.up
    assert.ok(Math.abs((v[0] - u[0]) * nx + (v[1] - u[1]) * ny) < 1e-8)
    assert.ok(Math.abs(nz - Math.cos((35 * Math.PI) / 180)) < 1e-8)
  }
  await key('Control+z')
  await ready()
  assert.deepEqual(JSON.parse(await file('JSON')).parts, manual.parts)
  await page.getByTitle('К проектам').click()
  await click('Создать карт')
  await click('Создать')
  await page.waitForSelector('.stage canvas')
  await key('l')
  await placeXYZ(0, 0, 0)
  await placeXYZ(400, 0, 0)
  await key('l')
  await placeXYZ(200, -200, 0)
  await placeXYZ(200, 200, 0)
  await key('Control+a')
  await selectToolSetting('Стыки', true)
  await click('Пересечения без торцов · 1')
  assert.match(await page.locator('.crossings').innerText(), /Линия 1 × Линия 2/)
  await key('Escape')
  await page.getByTitle('К проектам').click()

  // Feature 1: Air drawing, Z axis lock + length entry, and interactive axes gizmo.
  await click('Создать карт')
  await field('Название').fill('Новые фичи')
  await click('Создать')
  await page.waitForSelector('.stage canvas')
  await key('l')
  await placeXYZ(0, 0, 500)
  await placeXYZ(200, 0, 500)
  await click('3D')
  await key('f')
  await key('l')
  // Snap to the elevated endpoint [200, 0, 500] and draw in 3D view.
  const stageBox = await page.locator('.stage').boundingBox()
  const cx = stageBox.x + stageBox.width / 2
  const cy = stageBox.y + stageBox.height / 2
  // Hover around the right end of the centered elevated tube to trigger node snap.
  let snappedAir = false
  for (let dx = 120; dx <= 280 && !snappedAir; dx += 15) {
    for (let dy = -110; dy <= -10 && !snappedAir; dy += 15) {
      await page.mouse.move(cx + dx, cy + dy)
      if ((await marker.isVisible()) && (await marker.getAttribute('data-label')) === 'Узел') {
        await page.mouse.click(cx + dx, cy + dy)
        snappedAir = true
      }
    }
  }
  assert.ok(snappedAir, 'Expected node snap on elevated tube in 3D view')
  // Click in open 3D air -> second endpoint must preserve Z=500 instead of dropping to 0.
  await point(cx - 80, cy - 40)
  const airPart = JSON.parse(await file('JSON')).parts[1]
  assert.equal(airPart.pts[0][2], 500)
  assert.equal(airPart.pts[1][2], 500)
  assert.ok(Math.hypot(airPart.pts[1][0] - airPart.pts[0][0], airPart.pts[1][1] - airPart.pts[0][1]) < 1500)
  // Draw from elevated node with Z axis lock + numeric distance 200.
  await key('l')
  await placeXYZ(200, 0, 500)
  await key('z')
  await page.keyboard.type('200')
  await key('Enter')
  const zLocked = JSON.parse(await file('JSON')).parts[2]
  assert.deepEqual(zLocked.pts, [
    [200, 0, 500],
    [200, 0, 700],
  ])
  // Interactive axes gizmo: orient to XY, then click +X bubble at right of axes canvas -> YZ plane.
  await click('XY')
  const axesBox = await page.locator('canvas.axes').boundingBox()
  await page.mouse.click(axesBox.x + (152 / 180) * axesBox.width, axesBox.y + (90 / 180) * axesBox.height)
  assert.match(await page.locator('.ed-foot').innerText(), /Плоскость YZ/)
  await click('XY')

  // Feature 2: Linked symmetry mode (center default, live sync, profile sync, unlink, custom reference, linked delete).
  await click('Симметрия')
  await key('l')
  await placeXYZ(0, 200, 0)
  await placeXYZ(300, 200, 0)
  let symParts = JSON.parse(await file('JSON')).parts
  assert.equal(symParts.length, 5)
  assert.equal(symParts[3].mirror.peer, symParts[4].id)
  assert.equal(symParts[4].mirror.peer, symParts[3].id)
  assert.deepEqual(symParts[4].pts, [
    [0, -200, 0],
    [300, -200, 0],
  ])
  // Move primary along Y by +50 -> twin automatically mirrors to Y = -250.
  await key('g')
  await key('y')
  await page.keyboard.type('50')
  await key('Enter')
  symParts = JSON.parse(await file('JSON')).parts
  assert.deepEqual(symParts[3].pts, [
    [0, 250, 0],
    [300, 250, 0],
  ])
  assert.deepEqual(symParts[4].pts, [
    [0, -250, 0],
    [300, -250, 0],
  ])
  // Move primary along X by +100 -> twin moves +100 in X too.
  await key('g')
  await key('x')
  await page.keyboard.type('100')
  await key('Enter')
  symParts = JSON.parse(await file('JSON')).parts
  assert.deepEqual(symParts[3].pts, [
    [100, 250, 0],
    [400, 250, 0],
  ])
  assert.deepEqual(symParts[4].pts, [
    [100, -250, 0],
    [400, -250, 0],
  ])
  // Change profile width of primary -> twin updates profile width.
  await set('Длина стороны', 40)
  symParts = JSON.parse(await file('JSON')).parts
  assert.equal(symParts[4].w, 40)
  // Edit endpoint coordinate of primary -> twin mirrors it.
  const endX = page.locator('.point-row').last().getByLabel('X', { exact: true })
  await endX.fill('500')
  await endX.press('Enter')
  symParts = JSON.parse(await file('JSON')).parts
  assert.equal(symParts[4].pts[1][0], 500)
  // Unlink symmetry -> primary moves independently afterward.
  await click('Отвязать симметрию')
  await key('g')
  await key('y')
  await page.keyboard.type('20')
  await key('Enter')
  symParts = JSON.parse(await file('JSON')).parts
  assert.equal(symParts[3].pts[0][1], 270)
  assert.equal(symParts[4].pts[0][1], -250)
  assert.equal(symParts[3].mirror, undefined)
  assert.equal(symParts[4].mirror, undefined)
  // Custom symmetry reference point at Y=100 + linked delete & Ctrl+Z restore.
  const symY = page.locator('.symmetry-bar').getByLabel('Y', { exact: true })
  await symY.fill('100')
  await symY.press('Enter')
  await key('l')
  await placeXYZ(0, 250, 0)
  await placeXYZ(300, 250, 0)
  symParts = JSON.parse(await file('JSON')).parts
  assert.equal(symParts.length, 7)
  assert.deepEqual(symParts[6].pts, [
    [0, -50, 0],
    [300, -50, 0],
  ])
  await key('Delete')
  symParts = JSON.parse(await file('JSON')).parts
  assert.equal(symParts.length, 5)
  await key('Control+z')
  symParts = JSON.parse(await file('JSON')).parts
  assert.equal(symParts.length, 7)
  await click('Симметрия')

  // Self-symmetric closed contour split along Y=0 plane when clicking "Отразить".
  await key('Control+a')
  await key('Delete')
  await key('p')
  await placeXYZ(200, -120, 0)
  await placeXYZ(200, 120, 0)
  await placeXYZ(-200, 120, 0)
  await placeXYZ(-200, -120, 0)
  await click('Замкнуть контур')
  await click('Симметрия')
  await click('Центр')
  await click('Отразить')
  let splitLoopParts = JSON.parse(await file('JSON')).parts
  assert.equal(splitLoopParts.length, 2)
  assert.equal(splitLoopParts[0].closed, false)
  assert.equal(splitLoopParts[1].closed, false)
  assert.equal(splitLoopParts[0].mirror.peer, splitLoopParts[1].id)
  assert.equal(splitLoopParts[1].mirror.peer, splitLoopParts[0].id)
  await page.getByTitle('Следующий узел').click()
  const splitNodeY = page.locator('.inspector .triple').last().getByLabel('Y', { exact: true })
  await splitNodeY.fill('180')
  await splitNodeY.press('Enter')
  splitLoopParts = JSON.parse(await file('JSON')).parts
  assert.equal(splitLoopParts[0].pts[1][1], 180)
  assert.equal(splitLoopParts[1].pts[1][1], -180)
  await click('Симметрия')

  // Feature 3: Orbit around selected object.
  await key('Control+a')
  await key('Delete')
  await key('l')
  await placeXYZ(0, 0, 0)
  await placeXYZ(200, 0, 0)
  await key('l')
  await placeXYZ(1200, 600, 0)
  await placeXYZ(1500, 600, 0)
  await click('Линия 2')
  await key('f')
  // Orbit around selected part B using RMB drag; part B midpoint must remain centered in stage.
  await page.mouse.move(cx - 100, cy - 60)
  await page.mouse.down({ button: 'right' })
  await page.mouse.move(cx + 20, cy + 40, { steps: 6 })
  await page.mouse.up({ button: 'right' })
  await key('l')
  await page.mouse.move(cx, cy)
  assert.equal(await marker.getAttribute('data-label'), 'Середина')
  await key('Escape')

  // Feature 4: 3D gizmo arrows & move along relative edge/face.
  await key('Control+a')
  await key('Delete')
  await click('XY')
  await key('l')
  await placeXYZ(0, 0, 0)
  await placeXYZ(300, 400, 0)
  await click('Вдоль грани')
  await key('g')
  await key('e')
  await page.keyboard.type('100')
  await key('Enter')
  let moved = JSON.parse(await file('JSON')).parts[0]
  assert.ok(Math.abs(moved.pts[0][0] - 60) < 1e-6 && Math.abs(moved.pts[0][1] - 80) < 1e-6)
  assert.ok(Math.abs(moved.pts[1][0] - 360) < 1e-6 && Math.abs(moved.pts[1][1] - 480) < 1e-6)
  // Also drag the yellow 3D gizmo arrow directly in the viewport.
  await key('f')
  await page.mouse.move(cx + 0.6 * 45, cy - 0.8 * 45)
  await page.mouse.down()
  await page.mouse.move(cx + 0.6 * 45 + 60, cy - 0.8 * 45 - 80, { steps: 5 })
  await page.mouse.up()
  const arrowMoved = JSON.parse(await file('JSON')).parts[0]
  const adx = arrowMoved.pts[0][0] - moved.pts[0][0]
  const ady = arrowMoved.pts[0][1] - moved.pts[0][1]
  assert.ok(Math.hypot(adx, ady) > 10, 'Expected 3D arrow drag to translate part')
  assert.ok(Math.abs(adx * 0.8 - ady * 0.6) < 1e-4 && Math.abs(arrowMoved.pts[0][2]) < 1e-6)

  // Feature 5: Always-on line snap & tube-into-tube penetration auto-notch.
  await key('Control+a')
  await key('Delete')
  await set('Длина стороны', 30)
  await click('XY')
  await key('l')
  await placeXYZ(0, 0, 0)
  await placeXYZ(400, 0, 0)
  await key('f')
  // With "Все линии" OFF, hover midpoint of Линия 1 -> snap marker must appear.
  await toolSettings.click()
  assert.equal(await toolbar.getByRole('button', { name: 'Все линии', exact: true }).getAttribute('aria-pressed'), 'false')
  await toolSettings.click()
  await key('l')
  await page.mouse.move(cx, cy)
  assert.equal(await marker.getAttribute('data-label'), 'Середина')
  await key('Escape')
  // Add branch tube stopping 5mm from host centerline (inside 30x30 tube wall at y=15).
  await key('l')
  await placeXYZ(200, 200, 0)
  await placeXYZ(200, 5, 0)
  await selectToolSetting('Авто-врез')
  await ready()
  const penTee = await importSTEP(new Blob([await file('STEP')]))
  assert.equal(penTee.solids.length, 2)
  assert.ok(Math.abs(measureVolume(penTee) - 224 * (400 + 185)) < 0.01)

  // Feature 6: Open closed contour at selected node & split open contour at selected node.
  await key('Control+a')
  await key('Delete')
  await selectToolSetting('Авто-врез')
  await key('p')
  await placeXYZ(0, 0, 0)
  await placeXYZ(200, 0, 0)
  await placeXYZ(200, 200, 0)
  await placeXYZ(0, 200, 0)
  await click('Замкнуть контур')
  assert.equal(await page.locator('.gizmo-bar button.on').last().innerText(), 'Деталь')
  await page.getByTitle('Предыдущий узел').click()
  assert.equal(await page.locator('.gizmo-bar button.on').last().innerText(), 'Узел')
  // Moving while a node is selected moves only that node.
  await key('g')
  await key('x')
  await page.keyboard.type('50')
  await key('Enter')
  const nodeMoved = JSON.parse(await file('JSON')).parts[0]
  assert.deepEqual(nodeMoved.pts[2], [250, 200, 0])
  assert.deepEqual(nodeMoved.pts[0], [0, 0, 0])
  assert.deepEqual(nodeMoved.pts[1], [200, 0, 0])
  assert.deepEqual(nodeMoved.pts[3], [0, 200, 0])
  await key('Control+z')
  await click('Контур 1')
  assert.equal(await page.locator('.gizmo-bar button.on').last().innerText(), 'Деталь')
  await page.getByTitle('Следующий узел').click()
  await page.getByTitle('Следующий узел').click()
  assert.equal(await page.locator('.gizmo-bar button.on').last().innerText(), 'Узел')
  await click('Разомкнуть в узле')
  const opened = JSON.parse(await file('JSON')).parts[0]
  assert.equal(opened.closed, false)
  assert.equal(opened.pts.length, 5)
  assert.deepEqual(opened.pts[0], [200, 200, 0])
  assert.deepEqual(opened.pts[4], [200, 200, 0])
  const openedStep = await importSTEP(new Blob([await file('STEP')]))
  assert.equal(openedStep.solids.length, 1)
  await page.getByTitle('Следующий узел').click()
  await click('Разделить в узле')
  const splitParts = JSON.parse(await file('JSON')).parts
  assert.equal(splitParts.length, 2)
  assert.deepEqual(splitParts[0].pts.at(-1), [0, 200, 0])
  assert.deepEqual(splitParts[1].pts[0], [0, 200, 0])

  // Shift multi-node selection, batch move, batch coordinate edit, and batch delete.
  await key('Control+a')
  await key('Delete')
  await click('XY')
  await key('p')
  await placeXYZ(0, 0, 0)
  await placeXYZ(200, 0, 0)
  await placeXYZ(200, 200, 0)
  await placeXYZ(100, 260, 0)
  await placeXYZ(0, 200, 0)
  await click('Замкнуть контур')
  await page.locator('.node-chips button').nth(0).click()
  await page.locator('.node-chips button').nth(1).click({ modifiers: ['Shift'] })
  await page.locator('.node-chips button').nth(2).click({ modifiers: ['Shift'] })
  assert.match(await page.locator('.inspector').innerText(), /Выбрано узлов: 3 из 5/)
  await page.locator('.node-chips button').nth(2).click({ modifiers: ['Shift'] })
  assert.match(await page.locator('.inspector').innerText(), /Выбрано узлов: 2 из 5/)
  await key('g')
  await key('x')
  await page.keyboard.type('40')
  await key('Enter')
  const multiNodeZ = page.locator('.inspector .triple').last().getByLabel('Z', { exact: true })
  await multiNodeZ.fill('50')
  await multiNodeZ.press('Enter')
  let multiNodePart = JSON.parse(await file('JSON')).parts[0]
  assert.deepEqual(multiNodePart.pts[0], [40, 0, 50])
  assert.deepEqual(multiNodePart.pts[1], [240, 0, 50])
  assert.deepEqual(multiNodePart.pts[2], [200, 200, 0])
  await click('Удалить узлы (2)')
  multiNodePart = JSON.parse(await file('JSON')).parts[0]
  assert.equal(multiNodePart.pts.length, 3)

  // Node Binding ("Привязать" / "Разделить привязку").
  await key('Control+a')
  await key('Delete')
  await click('XY')
  await key('l')
  await placeXYZ(0, 0, 0)
  await placeXYZ(200, 0, 0)
  await key('l')
  await placeXYZ(200, 0, 0)
  await placeXYZ(200, 200, 0)
  await key('l')
  await placeXYZ(200, 0, 0)
  await placeXYZ(350, -100, 0)
  await click('Линия 1')
  await key('f')
  await point(cx + 0.325 * stageBox.width, cy)
  assert.equal(await page.locator('.gizmo-bar button.on').last().innerText(), 'Узел')
  await click('Привязать (3)')
  let pinned = JSON.parse(await file('JSON'))
  assert.equal(pinned.pins.length, 1)
  assert.equal(pinned.pins[0].nodes.length, 3)
  await key('g')
  await key('z')
  await page.keyboard.type('100')
  await key('Enter')
  pinned = JSON.parse(await file('JSON'))
  assert.deepEqual(pinned.parts[0].pts, [
    [0, 0, 0],
    [200, 0, 100],
  ])
  assert.deepEqual(pinned.parts[1].pts, [
    [200, 0, 100],
    [200, 200, 0],
  ])
  assert.deepEqual(pinned.parts[2].pts, [
    [200, 0, 100],
    [350, -100, 0],
  ])
  await click('Деталь')
  await key('g')
  await key('x')
  await page.keyboard.type('50')
  await key('Enter')
  pinned = JSON.parse(await file('JSON'))
  assert.deepEqual(pinned.parts[0].pts, [
    [50, 0, 0],
    [250, 0, 100],
  ])
  assert.deepEqual(pinned.parts[1].pts[0], [250, 0, 100])
  assert.deepEqual(pinned.parts[2].pts[0], [250, 0, 100])
  await click('Разделить привязку')
  await key('g')
  await key('z')
  await page.keyboard.type('50')
  await key('Enter')
  pinned = JSON.parse(await file('JSON'))
  assert.deepEqual(pinned.parts[0].pts, [
    [50, 0, 50],
    [250, 0, 150],
  ])
  assert.deepEqual(pinned.parts[1].pts[0], [250, 0, 100])
  assert.deepEqual(pinned.parts[2].pts[0], [250, 0, 100])
  assert.equal(pinned.pins.length, 1)
  assert.equal(pinned.pins[0].nodes.length, 2)

  // Persistent 30-step Undo/Redo history ("Назад" / "Вперёд").
  await key('Control+a')
  await key('Delete')
  await key('l')
  await placeXYZ(0, 0, 0)
  await placeXYZ(100, 0, 0)
  for (let i = 1; i <= 33; i++) await set('Длина', 100 + i * 10)
  const undoBtn = page.getByLabel('Назад', { exact: true })
  const redoBtn = page.getByLabel('Вперёд', { exact: true })
  assert.equal((await undoBtn.innerText()).trim(), '30')
  await page.reload()
  await page.waitForSelector('.stage canvas')
  assert.equal((await undoBtn.innerText()).trim(), '30')
  await undoBtn.click()
  await undoBtn.click()
  assert.equal((await undoBtn.innerText()).trim(), '28')
  assert.equal((await redoBtn.innerText()).trim(), '2')
  assert.ok(Math.abs(JSON.parse(await file('JSON')).parts[0].pts[1][0] - 410) < 1e-6)
  await redoBtn.click()
  assert.equal((await undoBtn.innerText()).trim(), '29')
  assert.equal((await redoBtn.innerText()).trim(), '1')
  assert.ok(Math.abs(JSON.parse(await file('JSON')).parts[0].pts[1][0] - 420) < 1e-6)
  await page.reload()
  await page.waitForSelector('.stage canvas')
  assert.equal((await undoBtn.innerText()).trim(), '29')
  assert.equal((await redoBtn.innerText()).trim(), '1')

  // Configurable Primitives & Primitives/Objects separation.
  await key('Control+a')
  await key('Delete')
  await click('Добавить')
  await page.getByRole('tab', { name: /Примитивы/ }).waitFor()
  await page.getByRole('tab', { name: /Объекты/ }).click()
  for (const name of ['Колесо', 'Амортизатор', 'Двигатель', 'Топливный бак']) {
    await page.locator('.catalog-card').getByText(name, { exact: true }).waitFor()
  }
  await page.getByRole('tab', { name: /Примитивы/ }).click()
  await click('Пончик (Тор)')
  await set('Внешний диаметр', 200)
  await set('Толщина сечения', 50)
  await click('Добавить в центр')
  assert.equal(await page.locator('.tree-section-title').filter({ hasText: 'Примитивы' }).isVisible(), true)
  await page.locator('.inspector .param-field').first().hover()
  assert.equal(await marker.getAttribute('data-label'), 'Внешний диаметр')
  await page.mouse.move(cx, cy)
  await set('Внешний диаметр', 220)
  await key('g')
  await key('x')
  await page.keyboard.type('50')
  await key('Enter')
  await click('Z +90°')
  await page.getByLabel('Цвет #78b9fa').click()
  await click('60%')
  let objProj = JSON.parse(await file('JSON'))
  assert.equal(objProj.objects.length, 1)
  assert.equal(objProj.objects[0].category, 'primitive')
  assert.equal(objProj.objects[0].type, 'torus')
  assert.equal(objProj.objects[0].params.outerDiameter, 220)
  assert.equal(objProj.objects[0].params.tubeDiameter, 50)
  assert.deepEqual(objProj.objects[0].pos, [50, 0, 0])
  assert.equal(objProj.objects[0].rot[2], 90)
  assert.equal(objProj.objects[0].color, '#78b9fa')
  assert.equal(objProj.objects[0].opacity, 0.6)

  // Symmetric primitive placement via "Указать в сцене" + live mirror sync & delete/undo.
  await click('Симметрия')
  await key('o')
  await click('Цилиндр')
  await set('Диаметр', 80)
  await set('Высота', 100)
  await set('Внутр. диаметр', 40)
  await click('Указать в сцене')
  await placeXYZ(0, 200, 0)
  objProj = JSON.parse(await file('JSON'))
  assert.equal(objProj.objects.length, 3)
  assert.equal(objProj.objects[1].mirror.peer, objProj.objects[2].id)
  assert.deepEqual(objProj.objects[2].pos, [0, -200, 0])
  await key('g')
  await key('y')
  await page.keyboard.type('30')
  await key('Enter')
  await set('Высота', 140)
  objProj = JSON.parse(await file('JSON'))
  assert.deepEqual(objProj.objects[1].pos, [0, 230, 0])
  assert.deepEqual(objProj.objects[2].pos, [0, -230, 0])
  assert.equal(objProj.objects[2].params.height, 140)
  await key('Delete')
  assert.equal(JSON.parse(await file('JSON')).objects.length, 1)
  await key('Control+z')
  assert.equal(JSON.parse(await file('JSON')).objects.length, 3)
  await click('Симметрия')

  // All 8 primitives -> GLB, STL, STEP (analytical volume check) + JSON re-import round-trip.
  await key('Control+a')
  await key('Delete')
  const addPrim = async (label, fields, pos) => {
    await key('o')
    const modal = page.locator('.modal')
    await modal.locator('.catalog-card').getByText(label, { exact: true }).click()
    await showParameterGroups(modal)
    for (const [k, v] of fields) {
      const inp = modal.getByLabel(k, { exact: true })
      await inp.fill(String(v))
      await inp.press('Enter')
    }
    await modal.getByText('Указать в сцене', { exact: true }).click()
    await placeXYZ(pos[0], pos[1], pos[2])
  }
  await addPrim('Параллелепипед', [['Ширина X', 100], ['Глубина Y', 60], ['Высота Z', 40]], [0, 0, 0])
  await addPrim('Цилиндр', [['Диаметр', 80], ['Высота', 100], ['Внутр. диаметр', 40]], [200, 0, 0])
  await addPrim('Пончик (Тор)', [['Внешний диаметр', 200], ['Толщина сечения', 40]], [500, 0, 0])
  await addPrim('Сфера', [['Диаметр', 100]], [0, 250, 0])
  await addPrim('Конус', [['Нижний диаметр', 100], ['Верхний диаметр', 40], ['Высота', 90]], [200, 250, 0])
  await addPrim('Капсула', [['Диаметр', 60], ['Общая длина', 160]], [400, 250, 0])
  await addPrim('Призма', [['Граней', 6], ['Диаметр', 80], ['Высота', 50], ['Отверстие Ø', 20]], [600, 250, 0])
  await addPrim(
    'Пластина',
    [['Ширина X', 120], ['Длина Y', 80], ['Толщина Z', 10], ['Скругление углов', 0], ['Отверстие Ø', 20]],
    [800, 250, 0],
  )
  const allObjJson = await file('JSON')
  assert.equal(JSON.parse(allObjJson).objects.length, 8)
  const objGlb = await file('GLB')
  assert.equal(objGlb.toString('ascii', 0, 4), 'glTF')
  const objStl = await file('STL')
  assert.equal(objStl.length, 84 + 50 * objStl.readUInt32LE(80))
  const objStep = await file('STEP')
  const objBody = await importSTEP(new Blob([objStep]))
  assert.equal(objBody.solids.length, 8)
  const expectedObjVolume =
    100 * 60 * 40 +
    Math.PI * (40 ** 2 - 20 ** 2) * 100 +
    2 * Math.PI ** 2 * 80 * 20 ** 2 +
    (4 / 3) * Math.PI * 50 ** 3 +
    ((Math.PI * 90) / 3) * (50 ** 2 + 50 * 20 + 20 ** 2) +
    (Math.PI * 30 ** 2 * 100 + (4 / 3) * Math.PI * 30 ** 3) +
    (6 * 0.5 * 40 ** 2 * Math.sin(Math.PI / 3) - Math.PI * 10 ** 2) * 50 +
    (120 * 80 - Math.PI * 10 ** 2) * 10
  const actualObjVolume = measureVolume(objBody)
  console.log('Primitives STEP volume', actualObjVolume, 'mm³, expected', expectedObjVolume)
  assert.ok(Math.abs(actualObjVolume / expectedObjVolume - 1) < 0.001)

  await page.getByTitle('К проектам').click()
  await page
    .getByLabel('Импорт проекта из JSON')
    .setInputFiles({ name: 'objects.kart.json', mimeType: 'application/json', buffer: allObjJson })
  await page.waitForSelector('.stage canvas')
  assert.deepEqual(JSON.parse(await file('JSON')).objects, JSON.parse(allObjJson).objects)

  // Stage 2: Procedural Configurable Kart Objects ("Объекты").
  await key('Control+a')
  await key('Delete')
  await key('o')
  await page.getByRole('tab', { name: /Объекты/ }).click()
  for (const name of [
    'Колесо',
    'Амортизатор',
    'Двигатель',
    'Коробка / Вариатор',
    'Топливный бак',
    'Рулевая',
    'Граната (ШРУС)',
    'Сиденье',
    'Рычаги подвески',
  ]) {
    await page.locator('.catalog-card').getByText(name, { exact: true }).waitFor()
  }
  const wheelModal = page.locator('.modal')
  await wheelModal.locator('.catalog-card').getByText('Колесо', { exact: true }).click()
  await wheelModal.getByLabel('Диаметр шины', { exact: true }).fill('460')
  await wheelModal.getByLabel('Диаметр шины', { exact: true }).press('Enter')
  await wheelModal.getByLabel('Ширина', { exact: true }).fill('240')
  await wheelModal.getByLabel('Ширина', { exact: true }).press('Enter')
  await showParameterGroups(wheelModal)
  await wheelModal.getByLabel('Диаметр диска', { exact: true }).fill('200')
  await wheelModal.getByLabel('Диаметр диска', { exact: true }).press('Enter')
  await wheelModal.getByText('Добавить в центр', { exact: true }).click()
  assert.equal(await page.locator('.tree-section-title').filter({ hasText: 'Объекты' }).isVisible(), true)
  assert.equal(await page.locator('.cat-badge.is-object').innerText(), 'Объект')
  await set('Диаметр шины', 480)
  await page.getByLabel('Цвет #78b9fa').click()
  await click('60%')
  let asmProj = JSON.parse(await file('JSON'))
  assert.equal(asmProj.objects.length, 1)
  assert.equal(asmProj.objects[0].category, 'object')
  assert.equal(asmProj.objects[0].type, 'wheel')
  assert.equal(asmProj.objects[0].params.diameter, 480)
  assert.equal(asmProj.objects[0].params.width, 240)
  assert.equal(asmProj.objects[0].params.rimDiameter, 200)
  assert.equal(asmProj.objects[0].color, '#78b9fa')
  assert.equal(asmProj.objects[0].opacity, 0.6)

  // Symmetric shock placement + live length sync.
  await click('Симметрия')
  await key('o')
  await page.getByRole('tab', { name: /Объекты/ }).click()
  const shockModal = page.locator('.modal')
  await shockModal.locator('.catalog-card').getByText('Амортизатор', { exact: true }).click()
  await shockModal.getByLabel('Длина по осям', { exact: true }).fill('340')
  await shockModal.getByLabel('Длина по осям', { exact: true }).press('Enter')
  await shockModal.getByText('Указать в сцене', { exact: true }).click()
  await placeXYZ(0, 300, 200)
  asmProj = JSON.parse(await file('JSON'))
  assert.equal(asmProj.objects.length, 3)
  assert.equal(asmProj.objects[1].type, 'shock')
  assert.deepEqual(asmProj.objects[2].pos, [0, -300, 200])
  await set('Длина по осям', 360)
  asmProj = JSON.parse(await file('JSON'))
  assert.equal(asmProj.objects[1].params.length, 360)
  assert.equal(asmProj.objects[2].params.length, 360)

  // Symmetric A-arm placement flips side (0 -> 1) and syncs reach.
  await key('o')
  await page.getByRole('tab', { name: /Объекты/ }).click()
  const armModal = page.locator('.modal')
  await armModal.locator('.catalog-card').getByText('Рычаги подвески', { exact: true }).click()
  await armModal.getByText('Указать в сцене', { exact: true }).click()
  await placeXYZ(-900, 100, 200)
  asmProj = JSON.parse(await file('JSON'))
  assert.equal(asmProj.objects.length, 5)
  assert.equal(asmProj.objects[3].type, 'a_arm')
  assert.equal(asmProj.objects[3].params.side, 0)
  assert.deepEqual(asmProj.objects[4].pos, [-900, -100, 200])
  assert.equal(asmProj.objects[4].params.side, 1)
  await set('Вылет нижний', 210)
  asmProj = JSON.parse(await file('JSON'))
  assert.equal(asmProj.objects[3].params.reach, 210)
  assert.equal(asmProj.objects[4].params.reach, 210)
  await click('Симметрия')

  // All 14 mechanical objects -> GLB, STL, STEP export + JSON round-trip.
  await key('Control+a')
  await key('Delete')
  const addObj = async (label, fields, pos) => {
    await key('o')
    await page.getByRole('tab', { name: /Объекты/ }).click()
    const modal = page.locator('.modal')
    await modal.locator('.catalog-card').getByText(label, { exact: true }).click()
    await showParameterGroups(modal)
    for (const [k, v] of fields) {
      const inp = modal.getByLabel(k, { exact: true })
      await inp.fill(String(v))
      await inp.press('Enter')
    }
    await modal.getByText('Указать в сцене', { exact: true }).click()
    await placeXYZ(pos[0], pos[1], pos[2])
  }
  await addObj('Колесо', [['Диаметр шины', 410], ['Ширина', 200]], [-800, 450, 205])
  await addObj('Амортизатор', [['Длина по осям', 320]], [-500, 300, 350])
  await addObj('Двигатель', [['Длина X', 320], ['Ширина Y', 300], ['Высота Z', 320]], [500, 0, 200])
  await addObj('Коробка / Вариатор', [['Длина X', 260], ['Межцентровое', 150]], [350, 180, 200])
  await addObj('Топливный бак', [['Длина X', 260], ['Ширина Y', 180], ['Высота Z', 155]], [250, -180, 350])
  await addObj('Рулевая', [['Ширина рейки', 320], ['Длина вала', 520], ['Диаметр руля', 270]], [-600, 0, 250])
  await addObj('Граната (ШРУС)', [['Диаметр гранаты', 78], ['Длина привода', 320]], [700, 220, 205])
  await addObj('Сиденье', [['Ширина', 410], ['Высота спинки', 580]], [-50, 0, 280])
  await addObj('Педальный узел', [['Ширина', 240], ['Высота рычагов', 220]], [550, 0, 20])
  await addObj('Тормозной диск + суппорт', [['Диаметр диска', 220]], [-800, 320, 205])
  await addObj('Аккумулятор', [['Длина X', 195], ['Высота Z', 175]], [100, 250, 120])
  await addObj('Фонарь / LED-балка', [['Ширина', 360], ['Высота / Ø', 68]], [400, 0, 950])
  await addObj('Кронштейн / проушина', [['Ширина X', 50], ['Зазор П-скобы', 26]], [-500, 240, 200])
  await addObj('Рычаги подвески', [['Вылет нижний', 190], ['База на раме', 185]], [-900, 100, 200])

  const allAsmJson = await file('JSON')
  assert.equal(JSON.parse(allAsmJson).objects.length, 14)
  const asmGlb = await file('GLB')
  assert.equal(asmGlb.toString('ascii', 0, 4), 'glTF')
  const asmStl = await file('STL')
  assert.equal(asmStl.length, 84 + 50 * asmStl.readUInt32LE(80))
  const asmStep = await file('STEP')
  const asmBody = await importSTEP(new Blob([asmStep]))
  assert.ok(asmBody.solids.length >= 14)
  const asmVol = measureVolume(asmBody)
  console.log('Assemblies STEP volume', asmVol, 'mm³')
  assert.ok(asmVol > 1e6)

  await page.getByTitle('К проектам').click()
  await page
    .getByLabel('Импорт проекта из JSON')
    .setInputFiles({ name: 'assemblies.kart.json', mimeType: 'application/json', buffer: allAsmJson })
  await page.waitForSelector('.stage canvas')
  assert.deepEqual(JSON.parse(await file('JSON')).objects, JSON.parse(allAsmJson).objects)

  // Verify parameter sliders + live 3D preview + tab memory in Add modal, and Inspector slider + single-step undo
  await key('o')
  const sliderModal = page.locator('.modal')
  await sliderModal.getByRole('tab', { name: /Объекты/ }).click()
  await sliderModal.locator('.catalog-card').getByText('Амортизатор', { exact: true }).click()
  await showParameterGroups(sliderModal)
  assert.equal(await sliderModal.locator('.param-range').count(), 9)
  await sliderModal.locator('.catalog-preview').waitFor()
  await sliderModal.getByLabel('Длина по осям ползунок', { exact: true }).fill('400')
  assert.equal(await sliderModal.getByLabel('Длина по осям', { exact: true }).inputValue(), '400')
  assert.ok((await sliderModal.locator('.preview-dims').innerText()).includes('Z'))
  await key('Escape')
  await key('o')
  assert.equal(await sliderModal.getByRole('tab', { name: /Объекты/ }).getAttribute('aria-selected'), 'true')
  await key('Escape')

  await page.locator('.tree-list').getByText(/^Амортизатор/).first().click()
  const insp = page.locator('.inspector')
  await showParameterGroups(insp)
  assert.equal(await insp.locator('.param-range').count(), 9)
  const inspRange = insp.getByLabel('Длина по осям ползунок', { exact: true })
  await inspRange.fill('380')
  assert.equal(await insp.getByLabel('Длина по осям', { exact: true }).inputValue(), '380')
  await inspRange.fill('420')
  assert.equal(await insp.getByLabel('Длина по осям', { exact: true }).inputValue(), '420')
  await inspRange.blur()
  await key('Control+z')
  await page.locator('.tree-list').getByText(/^Амортизатор/).first().click()
  assert.equal(await insp.getByLabel('Длина по осям', { exact: true }).inputValue(), '320')

  // Verify flexible Bezier route workflow ("Магистрали") + separate report section
  await key('o')
  await sliderModal.getByRole('tab', { name: /Магистрали/ }).click()
  await sliderModal.locator('.catalog-card').getByText('Тормозной шланг', { exact: true }).click()
  await sliderModal.locator('.catalog-preview').waitFor()
  await sliderModal.getByLabel('Диаметр Ø ползунок', { exact: true }).fill('12')
  assert.equal(await sliderModal.getByLabel('Диаметр Ø', { exact: true }).inputValue(), '12')
  await sliderModal.getByText('Добавить отрезок в центр', { exact: true }).click()
  const withRouteJson = JSON.parse(await file('JSON'))
  assert.equal(withRouteJson.parts.length, 1)
  assert.equal(withRouteJson.parts[0].route, 'brake_hose')
  assert.equal(withRouteJson.parts[0].w, 12)
  await page.getByText('Отчёт', { exact: true }).click()
  const rep = page.locator('.report-page')
  await rep.waitFor()
  assert.ok((await page.evaluate(() => location.hash)).endsWith('/report'))
  assert.ok((await rep.innerText()).includes('Магистрали и проводка'))
  assert.ok((await rep.innerText()).includes('В проекте нет видимых деталей.'))
  await key('Escape')
  await page.waitForSelector('.stage canvas')
  assert.ok(!(await page.evaluate(() => location.hash)).endsWith('/report'))

  // Regression: interactive route ("Проложить по точкам") must keep live preview across React re-renders
  await key('o')
  await sliderModal.getByRole('tab', { name: /Магистрали/ }).click()
  await sliderModal.locator('.catalog-card').getByText('Провод', { exact: true }).click()
  await sliderModal.getByText('Проложить по точкам', { exact: true }).click()
  await point(500, 450)
  await page.mouse.move(700, 450, { steps: 3 })
  await page.waitForTimeout(120)
  assert.match(await page.locator('.hint').innerText(), /Узлов: 1 · \d+(?:,\d+)? мм/)
  await page.mouse.down()
  await page.mouse.move(760, 490, { steps: 4 })
  await page.waitForTimeout(120)
  assert.match(await page.locator('.hint').innerText(), /Узлов: 1 · \d+(?:,\d+)? мм/)
  await page.mouse.up()
  await key('Enter')
  const afterInteractiveRoute = JSON.parse(await file('JSON'))
  assert.equal(afterInteractiveRoute.parts.length, 2)
  const wirePart = afterInteractiveRoute.parts.find((part) => part.route === 'wire')
  assert.ok(wirePart)
  assert.equal(wirePart.pts.length, 2)
  assert.ok(wirePart.knots?.[1]?.in || wirePart.knots?.[1]?.out)

  // Corner Fillet ("Скругление угла") across all tube types:
  // 1. Round contour tube + cancel/apply + straight leg preservation + single-step undo/redo + STEP export
  const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
  await key('Control+a')
  await key('Delete')
  await key('p')
  await click('Круг')
  await set('Диаметр', 30)
  await set('Стенка', 2)
  await placeXYZ(0, 0, 0)
  await placeXYZ(300, 0, 0)
  await placeXYZ(300, 300, 0)
  await key('Enter')
  await page.getByTitle('Предыдущий узел').click()
  await click('Скруглить угол')
  await page.locator('.fillet-box').waitFor()
  await set('Радиус R', 60)
  await click('Отмена')
  assert.equal(JSON.parse(await file('JSON')).parts[0].pts.length, 3)
  await click('Скруглить угол')
  await set('Радиус R', 60)
  await click('Применить')
  let filleted = JSON.parse(await file('JSON')).parts[0]
  assert.equal(filleted.pts.length, 4)
  assert.deepEqual(filleted.pts[0], [0, 0, 0])
  assert.deepEqual(filleted.pts[3], [300, 300, 0])
  assert.ok(dist3(filleted.pts[1], [240, 0, 0]) < 1e-4)
  assert.ok(dist3(filleted.pts[2], [300, 60, 0]) < 1e-4)
  assert.equal(filleted.knots[0].out, undefined)
  assert.equal(filleted.knots[1].in, undefined)
  assert.ok(filleted.knots[1].out && filleted.knots[1].split)
  assert.ok(filleted.knots[2].in && filleted.knots[2].split)
  assert.equal(filleted.knots[2].out, undefined)
  assert.equal(filleted.knots[3].in, undefined)
  await key('Control+z')
  assert.equal(JSON.parse(await file('JSON')).parts[0].pts.length, 3)
  await key('Control+y')
  assert.equal(JSON.parse(await file('JSON')).parts[0].pts.length, 4)
  const roundFilletStep = await file('STEP')
  const roundFilletBody = await importSTEP(new Blob([roundFilletStep]))
  assert.equal(roundFilletBody.solids.length, 1)
  const expectedRoundFilletVol = Math.PI * (15 ** 2 - 13 ** 2) * (240 + 240 + (Math.PI * 60) / 2)
  assert.ok(Math.abs(measureVolume(roundFilletBody) / expectedRoundFilletVol - 1) < 0.002)

  // 2. Square/rectangular contour tube (30x40x2) + STEP export
  await key('Control+a')
  await key('Delete')
  await key('p')
  await click('Квадрат')
  await set('Длина стороны', 30)
  await set('Высота', 40)
  await set('Стенка', 2)
  await placeXYZ(0, 0, 0)
  await placeXYZ(300, 0, 0)
  await placeXYZ(300, 300, 0)
  await key('Enter')
  await page.getByTitle('Предыдущий узел').click()
  await click('Скруглить угол')
  await set('Радиус R', 60)
  await click('Применить')
  filleted = JSON.parse(await file('JSON')).parts[0]
  assert.equal(filleted.pts.length, 4)
  assert.ok(dist3(filleted.pts[1], [240, 0, 0]) < 1e-4)
  assert.ok(dist3(filleted.pts[2], [300, 60, 0]) < 1e-4)
  const rectFilletStep = await file('STEP')
  const rectFilletBody = await importSTEP(new Blob([rectFilletStep]))
  assert.equal(rectFilletBody.solids.length, 1)
  const expectedRectFilletVol = (30 * 40 - 26 * 36) * (240 + 240 + (Math.PI * 60) / 2)
  assert.ok(Math.abs(measureVolume(rectFilletBody) / expectedRectFilletVol - 1) < 0.002)

  // 3. Closed contour wrap-around fillet at node 0 + STEP export
  await key('Control+a')
  await key('Delete')
  await key('p')
  await click('Квадрат')
  await set('Длина стороны', 30)
  await set('Высота', 30)
  await set('Стенка', 2)
  await placeXYZ(0, 0, 0)
  await placeXYZ(300, 0, 0)
  await placeXYZ(300, 300, 0)
  await placeXYZ(0, 300, 0)
  await click('Замкнуть контур')
  await page.getByTitle('Предыдущий узел').click()
  await page.getByTitle('Предыдущий узел').click()
  await page.getByTitle('Предыдущий узел').click()
  await click('Скруглить угол')
  await set('Радиус R', 50)
  await click('Применить')
  const closedFillet = JSON.parse(await file('JSON')).parts[0]
  assert.equal(closedFillet.closed, true)
  assert.equal(closedFillet.pts.length, 5)
  const closedFilletStep = await file('STEP')
  const closedFilletBody = await importSTEP(new Blob([closedFilletStep]))
  assert.equal(closedFilletBody.solids.length, 1)

  // 4. Route / Wire ("Провод") corner fillet
  await key('Control+a')
  await key('Delete')
  await key('o')
  await sliderModal.getByRole('tab', { name: /Магистрали/ }).click()
  await sliderModal.locator('.catalog-card').getByText('Провод', { exact: true }).click()
  await sliderModal.getByText('Проложить по точкам', { exact: true }).click()
  await placeXYZ(0, 0, 0)
  await placeXYZ(200, 0, 0)
  await placeXYZ(200, 200, 0)
  await key('Enter')
  await page.getByTitle('Предыдущий узел').click()
  await click('Скруглить угол')
  await set('Радиус R', 40)
  await click('Применить')
  const wireFillet = JSON.parse(await file('JSON')).parts[0]
  assert.equal(wireFillet.route, 'wire')
  assert.equal(wireFillet.pts.length, 4)
  assert.ok(dist3(wireFillet.pts[1], [160, 0, 0]) < 1e-4)
  assert.ok(dist3(wireFillet.pts[2], [200, 40, 0]) < 1e-4)

  // 5. Two separate straight tubes meeting at a corner
  await key('Control+a')
  await key('Delete')
  await key('l')
  await click('Круг')
  await set('Диаметр', 30)
  await set('Стенка', 2)
  await placeXYZ(0, 0, 0)
  await placeXYZ(250, 0, 0)
  await key('l')
  await placeXYZ(250, 0, 0)
  await placeXYZ(250, 250, 0)
  await key('Control+a')
  await click('Скруглить угол')
  await set('Радиус R', 50)
  await click('Применить')
  const mergedFilletProj = JSON.parse(await file('JSON'))
  assert.equal(mergedFilletProj.parts.length, 1)
  const mergedFillet = mergedFilletProj.parts[0]
  assert.equal(mergedFillet.pts.length, 4)
  assert.ok(dist3(mergedFillet.pts[0], [0, 0, 0]) < 1e-4)
  assert.ok(dist3(mergedFillet.pts[1], [200, 0, 0]) < 1e-4)
  assert.ok(dist3(mergedFillet.pts[2], [250, 50, 0]) < 1e-4)
  assert.ok(dist3(mergedFillet.pts[3], [250, 250, 0]) < 1e-4)
  assert.equal(mergedFillet.knots[0].out, undefined)
  assert.equal(mergedFillet.knots[1].in, undefined)
  assert.equal(mergedFillet.knots[2].out, undefined)
  assert.equal(mergedFillet.knots[3].in, undefined)

  // 5b. Acute V-corner cutoff ("Обрезка выступа" + "Фаска") matching user scenario
  await key('Control+a')
  await key('Delete')
  await click('XY')
  await key('p')
  await click('Квадрат')
  await set('Длина стороны', 30)
  await set('Высота', 30)
  await set('Стенка', 2)
  await placeXYZ(0, 190, 0)
  await placeXYZ(310, 0, 0)
  await placeXYZ(0, -60, 0)
  await key('Enter')
  await page.getByTitle('Предыдущий узел').click()

  // Tip cut mode ("Срез"): hollow cut through node, then capped cut deeper past node, then clear
  await click('Обрезать угол')
  await page.locator('.fillet-box').waitFor()
  await set('Глубина среза', 42)
  await click('Применить')
  let cutContour = JSON.parse(await file('JSON')).parts[0]
  assert.equal(cutContour.pts.length, 3)
  assert.equal(cutContour.knots[1].cut.depth, 42)
  assert.equal(cutContour.knots[1].cut.cap, undefined)
  const hollowStep = await file('STEP')
  const hollowBody = await importSTEP(new Blob([hollowStep]))
  assert.equal(hollowBody.solids.length, 1)
  const [, hollowHi] = hollowBody.solids[0].boundingBox.bounds
  assert.ok(hollowHi[0] < 315, `Expected clipped X tip well below unclipped ~351, got ${hollowHi[0]}`)
  const hollowGlb = await file('GLB')
  assert.equal(hollowGlb.toString('ascii', 0, 4), 'glTF')
  const hollowStl = await file('STL')
  assert.equal(hollowStl.length, 84 + 50 * hollowStl.readUInt32LE(80))

  // Edit cut: capped deeper past node
  await click('Изменить обрезку угла')
  await click('С заглушкой')
  await set('Глубина среза', 55)
  await click('Применить')
  cutContour = JSON.parse(await file('JSON')).parts[0]
  assert.equal(cutContour.knots[1].cut.depth, 55)
  assert.equal(cutContour.knots[1].cut.cap, true)
  const cappedStep = await file('STEP')
  const cappedBody = await importSTEP(new Blob([cappedStep]))
  assert.equal(cappedBody.solids.length, 1)
  const [, cappedHi] = cappedBody.solids[0].boundingBox.bounds
  assert.ok(cappedHi[0] < hollowHi[0] - 5, `Expected deeper cut max X < ${hollowHi[0] - 5}, got ${cappedHi[0]}`)

  // Clear cut and verify chamfer mode ("Фаска")
  await click('Убрать обрезку угла')
  cutContour = JSON.parse(await file('JSON')).parts[0]
  assert.equal(cutContour.knots[1].cut, undefined)
  await click('Обрезать угол')
  await page.locator('.fillet-mode-switch').getByText('Фаска', { exact: true }).click()
  await set('Отступ D', 50)
  await click('Применить')
  const chamfered = JSON.parse(await file('JSON')).parts[0]
  assert.equal(chamfered.pts.length, 4)
  assert.equal(chamfered.knots[1].out, undefined)
  assert.equal(chamfered.knots[2].in, undefined)
  assert.equal(chamfered.corners.length, 1)
  assert.deepEqual(chamfered.corners[0].origin, [310, 0, 0])
  assert.equal(chamfered.corners[0].mode, 'chamfer')
  assert.equal(chamfered.corners[0].value, 50)
  const chamferStep = await file('STEP')
  const chamferBody = await importSTEP(new Blob([chamferStep]))
  assert.equal(chamferBody.solids.length, 1)

  // Re-edit existing chamfer -> update D -> switch to fillet -> switch to cut -> restore sharp corner
  await click('Изменить: Фаска D50 мм')
  await page.locator('.fillet-box').waitFor()
  await set('Отступ D', 70)
  await click('Применить')
  const chamfered2 = JSON.parse(await file('JSON')).parts[0]
  assert.equal(chamfered2.corners[0].value, 70)
  assert.ok(dist3(chamfered2.pts[1], chamfered.pts[1]) > 5)

  await click('Изменить: Фаска D70 мм')
  await page.locator('.fillet-mode-switch').getByText('Скругл.', { exact: true }).click()
  await set('Радиус R', 30)
  await click('Применить')
  const switchedFillet = JSON.parse(await file('JSON')).parts[0]
  assert.equal(switchedFillet.corners[0].mode, 'fillet')
  assert.equal(switchedFillet.corners[0].value, 30)
  assert.deepEqual(switchedFillet.corners[0].origin, [310, 0, 0])
  assert.ok(switchedFillet.knots[1].out)

  await click('Изменить: Скругление R30 мм')
  await click('Восстановить острый угол')
  const restoredSharp = JSON.parse(await file('JSON')).parts[0]
  assert.equal(restoredSharp.pts.length, 3)
  assert.deepEqual(restoredSharp.pts[1], [310, 0, 0])
  assert.equal(restoredSharp.corners, undefined)

  // 6. Line-driven ribbed protective plate ("Защитная пластина")
  await key('Control+a')
  await key('Delete')
  await click('XY')
  await key('p')
  await click('Квадрат')
  await set('Длина стороны', 30)
  await set('Высота', 30)
  await set('Стенка', 2)
  await placeXYZ(-300, -120, 0)
  await placeXYZ(300, -220, 0)
  await placeXYZ(300, 220, 0)
  await placeXYZ(-300, 120, 0)
  await click('Замкнуть контур')
  await key('o')
  await sliderModal.getByRole('tab', { name: /Объекты/ }).click()
  await sliderModal.locator('.catalog-card').getByText('Защитная пластина', { exact: true }).click()
  await sliderModal.getByText('Построить по линиям', { exact: true }).click()

  let plateProj = JSON.parse(await file('JSON'))
  assert.equal(plateProj.parts.length, 1)
  assert.equal(plateProj.objects.length, 1)
  assert.equal(plateProj.objects[0].type, 'skid_plate')
  assert.deepEqual(plateProj.objects[0].sourcePartIds, [plateProj.parts[0].id])

  const plateGlb = await file('GLB')
  assert.equal(plateGlb.toString('ascii', 0, 4), 'glTF')
  const plateStl = await file('STL')
  assert.equal(plateStl.length, 84 + 50 * plateStl.readUInt32LE(80))
  const plateDiamondStep = await file('STEP')
  const plateDiamondBody = await importSTEP(new Blob([plateDiamondStep]))
  assert.equal(plateDiamondBody.solids.length, 2)
  assert.ok(measureVolume(plateDiamondBody) > 5e5)

  await click('Рёбра')
  const plateRibStep = await file('STEP')
  const plateRibBody = await importSTEP(new Blob([plateRibStep]))
  assert.ok(plateRibBody.solids.length > plateDiamondBody.solids.length)
  assert.ok(measureVolume(plateRibBody) > measureVolume(plateDiamondBody))

  // Moving a contour node updates the linked skid_plate automatically.
  await page.locator('.tree-list').getByText(/^Контур/).first().click()
  await click('Узел')
  await page.getByTitle('Следующий узел').click()
  await page.getByTitle('Следующий узел').click()
  await key('g')
  await key('y')
  await page.keyboard.type('100')
  await key('Enter')
  await page.locator('.tree-list').getByText(/^Защитная пластина/).first().click()
  const updatedSizeText = await page.locator('.inspector .obj-size-line b').innerText()
  const updatedSizeY = parseFloat(updatedSizeText.split('×')[1].replace(',', '.'))
  assert.ok(updatedSizeY > 500, `Expected widened Y>500 in skid_plate size, got: ${updatedSizeText}`)

  const savedPlateJson = await file('JSON')
  await page.getByTitle('К проектам').click()
  await page
    .getByLabel('Импорт проекта из JSON')
    .setInputFiles({ name: 'skid-plate.kart.json', mimeType: 'application/json', buffer: savedPlateJson })
  await page.waitForSelector('.stage canvas')
  assert.deepEqual(JSON.parse(await file('JSON')).objects, JSON.parse(savedPlateJson).objects)

  // 7. Rear live axle assembly ("Задний вал") with movable/resizable sprocket & brake disc + caliper
  await key('Control+a')
  await key('Delete')
  await key('o')
  await sliderModal.getByRole('tab', { name: /Объекты/ }).click()
  await sliderModal.locator('.catalog-card').getByText('Задний вал', { exact: true }).click()
  await sliderModal.getByText('Добавить в центр', { exact: true }).click()
  await set('Положение звезды Y', 220)
  await set('Диаметр звезды', 210)
  await set('Положение тормоза Y', -210)
  await set('Диаметр торм. диска', 200)
  await set('Размер суппорта', 76)
  await set('Угол суппорта', 120)
  await set('Угол подшипников', 180)
  const axleProj = JSON.parse(await file('JSON'))
  assert.equal(axleProj.objects.length, 1)
  assert.equal(axleProj.objects[0].type, 'rear_axle')
  assert.equal(axleProj.objects[0].params.sprocketPos, 220)
  assert.equal(axleProj.objects[0].params.sprocketDiameter, 210)
  assert.equal(axleProj.objects[0].params.brakePos, -210)
  assert.equal(axleProj.objects[0].params.discDiameter, 200)
  assert.equal(axleProj.objects[0].params.caliperSize, 76)
  assert.equal(axleProj.objects[0].params.caliperAngle, 120)
  assert.equal(axleProj.objects[0].params.bearingAngle, 180)
  const axleGlb = await file('GLB')
  assert.equal(axleGlb.toString('ascii', 0, 4), 'glTF')
  const axleStl = await file('STL')
  assert.equal(axleStl.length, 84 + 50 * axleStl.readUInt32LE(80))
  const axleStep = await file('STEP')
  const axleBody = await importSTEP(new Blob([axleStep]))
  assert.ok(axleBody.solids.length >= 5)
  assert.ok(measureVolume(axleBody) > 5e5)

  // 8. Object-node linking, coupled movement, and off-road rear swingarm ("Задний маятник")
  const setPos = async (x, y, z) => {
    const posSec = page.locator('.inspector section').filter({ hasText: 'Позиция' }).first()
    for (const [lbl, val] of [
      ['X', x],
      ['Y', y],
      ['Z', z],
    ]) {
      const inp = posSec.getByLabel(lbl, { exact: true })
      await inp.fill(String(val))
      await inp.press('Enter')
    }
  }
  const addAtPos = async (label, x, y, z) => {
    await key('o')
    await sliderModal.getByRole('tab', { name: /Объекты/ }).click()
    await sliderModal.locator('.catalog-card').getByText(label, { exact: true }).click()
    await sliderModal.getByText('Добавить в центр', { exact: true }).click()
    await setPos(x, y, z)
  }

  // 8a. A-arm + wheel + shock auto-linking and coupled move / param update / unlink
  await key('Control+a')
  await key('Delete')
  await addAtPos('Рычаги подвески', 0, 0, 0)
  await addAtPos('Колесо', 0, 243, 50)
  await addAtPos('Амортизатор', 0, 105, 180)
  await page.locator('.tree-list .tree-item', { hasText: 'Рычаги' }).first().click()
  await page.getByRole('button', { name: 'Авто-связать рядом', exact: true }).click()
  let linkProj = JSON.parse(await file('JSON'))
  assert.ok(Array.isArray(linkProj.links) && linkProj.links.length >= 2, 'Expected A-arm linked to wheel and shock')
  await key('g')
  await key('x')
  await page.keyboard.type('100')
  await key('Enter')
  linkProj = JSON.parse(await file('JSON'))
  const getObj = (proj, type) => proj.objects.find((o) => o.type === type)
  assert.ok(Math.abs(getObj(linkProj, 'a_arm').pos[0] - 100) < 1)
  assert.ok(Math.abs(getObj(linkProj, 'wheel').pos[0] - 100) < 1)
  assert.ok(Math.abs(getObj(linkProj, 'shock').pos[0] - 100) < 1)
  await set('Вылет нижний', 230)
  linkProj = JSON.parse(await file('JSON'))
  const wheelYBeforeHub = getObj(linkProj, 'wheel').pos[1]
  assert.ok(wheelYBeforeHub > 260, 'Expected wheel Y to follow A-arm reach change')
  await set('Длина ступицы', 108)
  linkProj = JSON.parse(await file('JSON'))
  assert.equal(getObj(linkProj, 'a_arm').params.hubLength, 108)
  assert.ok(
    Math.abs(getObj(linkProj, 'wheel').pos[1] - (wheelYBeforeHub + 60)) < 1,
    'Expected linked wheel Y to move outward by +60 mm when hubLength increases from 48 to 108',
  )
  await page.locator('.tree-list .tree-item', { hasText: 'Колесо' }).first().click()
  await page.getByRole('button', { name: 'Отвязать все', exact: true }).click()
  await key('g')
  await key('x')
  await page.keyboard.type('50')
  await key('Enter')
  linkProj = JSON.parse(await file('JSON'))
  assert.ok(Math.abs(getObj(linkProj, 'wheel').pos[0] - 150) < 1)
  assert.ok(Math.abs(getObj(linkProj, 'a_arm').pos[0] - 100) < 1)

  // 8b. Off-road rear swingarm ("Задний маятник") linked to frame crossbar & rear axle + exports
  await key('Control+a')
  await key('Delete')
  await key('l')
  await placeXYZ(0, -250, 200)
  await placeXYZ(0, 250, 200)
  await key('Escape')
  await addAtPos('Задний маятник', 0, 0, 200)
  await addAtPos('Задний вал', 380, 0, 154)
  await page.locator('.tree-list .tree-item', { hasText: 'Задний маятник' }).first().click()
  await page.getByRole('button', { name: 'Авто-связать рядом', exact: true }).click()
  let swProj = JSON.parse(await file('JSON'))
  const swObj = getObj(swProj, 'rear_swingarm')
  const swAxle = getObj(swProj, 'rear_axle')
  assert.ok(swObj && swAxle)
  assert.equal(swObj.params.frameMounts, 2)
  assert.equal(swObj.params.mountDepth, 32)
  assert.equal(swObj.params.axleOffset, 380)
  assert.equal(swObj.params.bearingDrop, 46)
  assert.equal(swObj.params.rearClose, 1)
  assert.equal(swObj.params.shockOffset, 170)
  assert.ok(
    swProj.links?.some((l) => (l.a.id === swObj.id && l.b.kind === 'part') || (l.b.id === swObj.id && l.a.kind === 'part')),
    'Expected rear_swingarm linked to frame crossbar part',
  )
  assert.ok(
    swProj.links?.some(
      (l) => (l.a.id === swObj.id && l.b.id === swAxle.id) || (l.b.id === swObj.id && l.a.id === swAxle.id),
    ),
    'Expected rear_swingarm linked to rear_axle',
  )
  await page.locator('.tree-list .tree-row').first().locator('.tree-item').click()
  await key('g')
  await key('x')
  await page.keyboard.type('80')
  await key('Enter')
  swProj = JSON.parse(await file('JSON'))
  assert.ok(Math.abs(getObj(swProj, 'rear_swingarm').pos[0] - 80) < 1)
  assert.ok(Math.abs(getObj(swProj, 'rear_axle').pos[0] - 460) < 1)
  const swGlb = await file('GLB')
  assert.equal(swGlb.toString('ascii', 0, 4), 'glTF')
  const swStl = await file('STL')
  assert.equal(swStl.length, 84 + 50 * swStl.readUInt32LE(80))
  const swStep = await file('STEP')
  const swBody = await importSTEP(new Blob([swStep]))
  assert.ok(swBody.solids.length >= 6)
  assert.ok(measureVolume(swBody) > 5e5)
  const savedSwJson = await file('JSON')
  await page.getByTitle('К проектам').click()
  await page
    .getByLabel('Импорт проекта из JSON')
    .setInputFiles({ name: 'rear-swingarm.kart.json', mimeType: 'application/json', buffer: savedSwJson })
  await page.waitForSelector('.stage canvas')
  const reloadedSwProj = JSON.parse(await file('JSON'))
  assert.deepEqual(reloadedSwProj.links, JSON.parse(savedSwJson).links)
  assert.equal(reloadedSwProj.objects.some((o) => o.type === 'rear_swingarm'), true)
  // Check rear_swingarm kinematics in Inspection mode (with shock attached to left arm ear + engine/plate on deck)
  await addAtPos('Амортизатор', 250, -220, 360)
  await key('o')
  await sliderModal.getByRole('tab', { name: /Примитивы/ }).click()
  await sliderModal.locator('.catalog-card').getByText('Пластина', { exact: true }).click()
  await sliderModal.getByText('Добавить в центр', { exact: true }).click()
  await setPos(240, 0, 218)
  await addAtPos('Двигатель', 240, -50, 381)
  await page.locator('.tree-list .tree-item', { hasText: 'Задний маятник' }).first().click()
  await page.getByRole('button', { name: 'Авто-связать рядом', exact: true }).click()
  const swDeckProj = JSON.parse(await file('JSON'))
  const swPlate = getObj(swDeckProj, 'plate')
  const swEngine = getObj(swDeckProj, 'engine')
  assert.ok(swPlate && swEngine)
  assert.ok(
    swDeckProj.links?.some(
      (l) =>
        (l.a.id === swObj.id && l.a.node === 'Площадка (верх)' && l.b.id === swPlate.id) ||
        (l.b.id === swObj.id && l.b.node === 'Площадка (верх)' && l.a.id === swPlate.id),
    ),
    'Expected rear_swingarm deck linked to mounted plate',
  )
  await page.locator('.tree-list .tree-item', { hasText: 'Двигатель' }).first().click()
  await page.getByRole('button', { name: 'Авто-связать рядом', exact: true }).click()
  await page.getByRole('button', { name: 'Инспекция', exact: true }).click()
  await page.locator('.inspect-panel').waitFor()
  await page.locator('.inspect-tabs').getByRole('tab', { name: 'Кинематика' }).click()
  await page.locator('.inspect-presets').getByRole('button', { name: 'Сжатие' }).click()
  const swTelText = await page.locator('.inspect-telemetry').innerText()
  assert.ok(swTelText.includes('Задний маятник'), 'Expected rear_swingarm in kinematics telemetry')
  assert.ok(swTelText.includes('°'), 'Expected non-zero arm angle in rear_swingarm telemetry')
  assert.ok(swTelText.includes('Пластина') && swTelText.includes('Двигатель'), 'Expected mounted plate & engine in swingarm kinematics telemetry')
  await page.getByLabel('Закрыть инспекцию', { exact: true }).click()
  assert.equal(await page.locator('.inspect-panel').count(), 0)

  // 8b-2. Standalone pivot bushing ("Сайлентблок / шарнир") linked to frame tube + GLB/STL/STEP export
  await key('Control+a')
  await key('Delete')
  await key('l')
  await placeXYZ(-36, -150, 200)
  await placeXYZ(-36, 150, 200)
  await key('Escape')
  await addAtPos('Сайлентблок / шарнир', 0, 0, 200)
  await page.locator('.tree-list .tree-item', { hasText: 'Шарнир' }).first().click()
  await page.getByRole('button', { name: 'Авто-связать рядом', exact: true }).click()
  const bushProj = JSON.parse(await file('JSON'))
  const bushObj = getObj(bushProj, 'pivot_bushing')
  assert.ok(bushObj, 'Expected pivot_bushing object in project')
  assert.equal(bushObj.params.sleeveWall, 4)
  assert.equal(bushObj.params.mateStyle, 1)
  assert.equal(bushObj.params.mateHeight, 64)
  assert.equal(bushObj.params.mateWidth, 50)
  assert.equal(bushObj.params.mateThickness, 8)
  assert.equal(bushObj.params.mateOffset, 0)
  assert.equal(bushObj.params.mateAngle, 0)
  assert.ok(
    bushProj.links?.some(
      (l) => (l.a.id === bushObj.id && l.b.kind === 'part') || (l.b.id === bushObj.id && l.a.kind === 'part'),
    ),
    'Expected pivot_bushing linked to frame tube part',
  )
  await set('Угол крепления', 45)
  await set('Вылет крепления', 20)
  await set('Высота крепления', 80)
  await set('Стенка цилиндра', 5)
  const bushProjUpdated = JSON.parse(await file('JSON'))
  const bushObjUpdated = getObj(bushProjUpdated, 'pivot_bushing')
  assert.equal(bushObjUpdated.params.mateAngle, 45)
  assert.equal(bushObjUpdated.params.mateOffset, 20)
  assert.equal(bushObjUpdated.params.mateHeight, 80)
  assert.equal(bushObjUpdated.params.sleeveWall, 5)
  const bushGlb = await file('GLB')
  assert.equal(bushGlb.toString('ascii', 0, 4), 'glTF')
  const bushStl = await file('STL')
  assert.equal(bushStl.length, 84 + 50 * bushStl.readUInt32LE(80))
  const bushStep = await file('STEP')
  const bushBody = await importSTEP(new Blob([bushStep]))
  assert.ok(bushBody.solids.length >= 10)
  assert.ok(measureVolume(bushBody) > 5e4)

  // 8c. Two-point line-style shock placement, two-ended links & per-eye editing
  await key('Control+a')
  await key('Delete')
  await addAtPos('Рычаги подвески', 0, 0, 0)
  await addAtPos('Кронштейн / проушина', 0, 0, 320)
  await key('o')
  await sliderModal.getByRole('tab', { name: /Объекты/ }).click()
  await sliderModal.locator('.catalog-card').getByText('Амортизатор', { exact: true }).click()
  await sliderModal.getByText('Поставить по ушкам', { exact: true }).click()
  await placeXYZ(0, 105, 27)
  await placeXYZ(0, 0, 362)

  const shockEyes = (obj) => {
    const [rx, ry] = obj.rot.map((d) => (d * Math.PI) / 180)
    // Match Three.js Euler XYZ order on local Z axis [0, 0, 1]
    const zx = Math.sin(ry)
    const zy = -Math.sin(rx) * Math.cos(ry)
    const zz = Math.cos(rx) * Math.cos(ry)
    const half = obj.params.length * 0.5
    return [
      [obj.pos[0] - zx * half, obj.pos[1] - zy * half, obj.pos[2] - zz * half],
      [obj.pos[0] + zx * half, obj.pos[1] + zy * half, obj.pos[2] + zz * half],
    ]
  }

  let shProj = JSON.parse(await file('JSON'))
  let shObj = getObj(shProj, 'shock')
  assert.ok(shObj, 'Expected shock created via 2-point eye placement')
  // Lower cross-tube radius + bolt height. Upper tab hole includes the base plate offset.
  const lowerZ = 11 * 0.82 + 18
  const upperZ = 320 + 60 - 25 * 0.78 + 5 * 0.4
  const dz = upperZ - lowerZ
  assert.ok(Math.abs(shObj.params.length - Math.hypot(105, dz)) < 0.1, 'Expected shock auto-length between eyes')
  assert.ok(Math.abs(shockEyes(shObj)[0][2] - lowerZ) < 0.1)
  assert.ok(Math.abs(shockEyes(shObj)[1][2] - upperZ) < 0.1)
  assert.ok(shObj.rot.some((a) => Math.abs(a) > 1), 'Expected shock tilted automatically without manual rotation')
  assert.ok(
    shProj.links?.some((l) => (l.a.id === shObj.id && l.a.node === 'Нижн. ухо') || (l.b.id === shObj.id && l.b.node === 'Нижн. ухо')),
    'Expected bottom shock eye auto-linked',
  )
  assert.ok(
    shProj.links?.some((l) => (l.a.id === shObj.id && l.a.node === 'Верх. ухо') || (l.b.id === shObj.id && l.b.node === 'Верх. ухо')),
    'Expected top shock eye auto-linked',
  )

  await page.locator('.tree-list .tree-item', { hasText: 'Рычаги' }).first().click()
  await key('g')
  await key('x')
  await page.keyboard.type('60')
  await key('Enter')
  shProj = JSON.parse(await file('JSON'))
  shObj = getObj(shProj, 'shock')
  const [botMoved, topStayed] = shockEyes(shObj)
  assert.ok(Math.abs(botMoved[0] - 60) < 1, 'Expected bottom eye to follow A-arm along X')
  assert.ok(Math.abs(topStayed[0]) < 1, 'Expected top eye to remain pinned on bracket')
  assert.ok(Math.abs(shObj.params.length - Math.hypot(105, dz, 60)) < 0.1, 'Expected two-ended shock to stretch automatically')

  await page.locator('.tree-list .tree-item', { hasText: 'Амортизатор' }).first().click()
  const topEyeGrp = page.locator('.inspector div[aria-label="Верх. ухо"]')
  const topZInp = topEyeGrp.getByLabel('Z', { exact: true })
  const topZBefore = Number((await topZInp.inputValue()).replace(',', '.'))
  await topZInp.fill(String(topZBefore + 50))
  await topZInp.press('Enter')
  shProj = JSON.parse(await file('JSON'))
  shObj = getObj(shProj, 'shock')
  const [botAfterEdit, topAfterEdit] = shockEyes(shObj)
  assert.ok(Math.abs(topAfterEdit[2] - (topZBefore + 50)) < 1, 'Expected top eye Z updated')
  assert.ok(Math.abs(botAfterEdit[2] - botMoved[2]) < 1, 'Expected bottom eye stayed fixed while editing top eye')

  // Integrated frame mounts on shock (mounts=3) and a_arm (frameMounts=2, mountDepth=34) -> valid STEP
  await set('Кронштейны ушек (0–3)', 3)
  await page.locator('.tree-list .tree-item', { hasText: 'Рычаги' }).first().click()
  shProj = JSON.parse(await file('JSON'))
  assert.equal(getObj(shProj, 'shock').params.mounts, 3)
  assert.equal(getObj(shProj, 'a_arm').params.frameMounts, 1)
  assert.equal(getObj(shProj, 'a_arm').params.mountDepth, 26)
  await set('Крепления к раме (0/1/2)', 2)
  await set('Вылет креплений к раме', 34)
  shProj = JSON.parse(await file('JSON'))
  assert.equal(getObj(shProj, 'a_arm').params.frameMounts, 2)
  assert.equal(getObj(shProj, 'a_arm').params.mountDepth, 34)
  const mountStep = await file('STEP')
  const mountBody = await importSTEP(new Blob([mountStep]))
  assert.ok(measureVolume(mountBody) > 5e5)

  await page.getByTitle('К проектам').click()
  await click('Шаблоны')
  await page.waitForSelector('.cards .card')
  const templateNames = ['Arachnid 01', 'Sprint Kart', 'Cross Buggy', 'SpiderCarts Arachnid v1']
  assert.deepEqual((await page.locator('.cards .card h3').allTextContents()).sort(), [...templateNames].sort())
  await click('Проекты')
  for (const tplName of templateNames) {
    await click(tplName)
    await page.waitForSelector('.stage canvas')
    const tplJson = JSON.parse(await file('JSON'))
    assert.ok(tplJson.objects.length > 15, `${tplName} should include objects & primitives`)
    assert.ok(tplJson.parts.some((part) => Boolean(part.route)), `${tplName} should include routes`)
    if (tplName === 'SpiderCarts Arachnid v1') {
      assert.equal(tplJson.measurements.length, 2, 'SpiderCarts should preserve both saved measurements')
      assert.ok(tplJson.objects.some((obj) => obj.type === 'chain'), 'SpiderCarts should include its drive chain')
    } else {
      assert.ok(tplJson.pins.length >= 10, `${tplName} should include pinned nodes`)
    }
    assert.ok(tplJson.joints.length >= 1, `${tplName} should include auto-joints`)
    assert.ok(Array.isArray(tplJson.links) && tplJson.links.length >= 2, `${tplName} should include auto-bound object links`)
    assert.ok(tplJson.parts.some((part) => Boolean(part.mirror)), `${tplName} should include mirrored parts`)
    assert.ok(tplJson.objects.some((obj) => Boolean(obj.mirror)), `${tplName} should include mirrored objects`)
    if (tplName === 'Arachnid 01' || tplName === 'Cross Buggy') {
      assert.ok(
        tplJson.objects.some((obj) => obj.type === 'skid_plate' && obj.sourcePartIds?.length >= 1),
        `${tplName} should include line-driven skid_plate`,
      )
    }
    if (tplName === 'Arachnid 01' || tplName === 'Sprint Kart') {
      assert.ok(
        tplJson.objects.some((obj) => obj.type === 'rear_axle'),
        `${tplName} should include rear_axle`,
      )
    }
    await page.getByTitle('К проектам').click()
  }

  // Standalone Report Page regression check + CAD Inspection mode check on Arachnid 01
  await click('Arachnid 01')
  await page.waitForSelector('.stage canvas')

  // 9. CAD Inspection mode: Section Analysis & Suspension Kinematics (non-destructive)
  const beforeInspectJson = JSON.parse(await file('JSON'))
  await page.getByRole('button', { name: 'Инспекция', exact: true }).click()
  await page.locator('.inspect-panel').waitFor()
  await page.locator('.inspect-timeline').waitFor()
  const sectionCheck = page.locator('.inspect-panel').getByLabel('Разрез активен', { exact: true })
  assert.equal(await sectionCheck.isChecked(), false, 'Section cut must NOT auto-enable on opening Inspection')
  const inspectRects = await page.evaluate(() => {
    const panel = document.querySelector('.inspect-panel')?.getBoundingClientRect()
    const tl = document.querySelector('.inspect-timeline')?.getBoundingClientRect()
    return {
      panelBottom: panel ? Math.round(panel.bottom) : 0,
      tlTop: tl ? Math.round(tl.top) : 0,
    }
  })
  assert.ok(
    inspectRects.panelBottom <= inspectRects.tlTop + 2,
    `Expected .inspect-panel (${inspectRects.panelBottom}) above .inspect-timeline (${inspectRects.tlTop})`,
  )
  await page.locator('.inspect-tabs').getByRole('tab', { name: 'Кинематика' }).click()
  await page.locator('.inspect-tabs').getByRole('tab', { name: 'Сечение' }).click()
  assert.equal(await sectionCheck.isChecked(), false, 'Switching back to Section tab must keep section cut disabled')
  await page.getByLabel('Таймлайн плоскости сечения', { exact: true }).fill('350')
  assert.equal(await sectionCheck.isChecked(), true, 'Scrubbing section timeline should enable section cut')
  const cursor = page.getByLabel('Таймлайн плоскости сечения', { exact: true })
  const beforePlay = await cursor.inputValue()
  await page.getByRole('button', { name: 'Воспроизвести', exact: true }).click()
  await page.waitForFunction(value => document.querySelector('[aria-label="Таймлайн плоскости сечения"]').value !== value, beforePlay)
  await page.getByRole('button', { name: 'Пауза', exact: true }).click()
  await cursor.fill('350')
  await page.getByRole('button', { name: 'Зафиксировать момент', exact: true }).click()
  assert.equal(await page.locator('.inspect-timeline .tl-marker.pin').count(), 1, 'Expected 1 pinned bookmark on section timeline')
  await page.locator('.inspect-panel').getByRole('button', { name: 'Y (XZ)', exact: true }).click()
  await page.locator('.inspect-panel').getByRole('button', { name: 'Z (XY)', exact: true }).click()
  await page.getByLabel('Расстояние ползунок', { exact: true }).fill('220')
  await page.locator('.inspect-panel').getByRole('button', { name: 'Обратная', exact: true }).click()
  await page.locator('.inspect-panel').getByText('Контур среза', { exact: true }).click()
  await page.locator('.inspect-panel').getByText('Контур среза', { exact: true }).click()
  await page.locator('.inspect-panel').getByText('Показать плоскость', { exact: true }).click()
  await page.locator('.inspect-panel').getByText('Показать плоскость', { exact: true }).click()
  await page.locator('.inspect-tabs').getByRole('tab', { name: 'Кинематика' }).click()
  await page.getByLabel('Таймлайн кинематики', { exact: true }).waitFor()
  await page.getByLabel('Таймлайн кинематики', { exact: true }).fill('250')
  const telScrub = await page.locator('.inspect-telemetry').innerText()
  assert.ok(telScrub.includes('Перед лев.'), 'Expected telemetry after scrubbing kinematics timeline')
  await page.getByRole('button', { name: 'Шаг вперёд', exact: true }).click()
  await page.getByRole('button', { name: 'Шаг назад', exact: true }).click()
  await page.locator('.inspect-presets').getByRole('button', { name: 'Сжатие' }).click()
  const telComp = await page.locator('.inspect-telemetry').innerText()
  assert.ok(telComp.includes('Перед лев.') && telComp.includes('Перед прав.'), 'Expected front A-arms in telemetry')
  assert.ok(telComp.includes('Аморт:'), 'Expected shock reaction stroke in telemetry')
  await page.locator('.inspect-presets').getByRole('button', { name: 'Диагоналка' }).click()
  const telDiag = await page.locator('.inspect-telemetry').innerText()
  assert.notEqual(telDiag, telComp, 'Expected telemetry to update on Diagonal articulation')
  const duringInspectJson = JSON.parse(await file('JSON'))
  assert.deepEqual(duringInspectJson.objects, beforeInspectJson.objects, 'Inspection must not mutate saved objects')
  await page.getByLabel('Закрыть инспекцию', { exact: true }).click()
  assert.equal(await page.locator('.inspect-panel').count(), 0)
  assert.equal(await page.locator('.inspect-timeline').count(), 0)

  // 10. Step-by-step Assembly mode: button left of Inspection, grouped list, progress persistence
  const headerOrder = await page.evaluate(() => {
    const asmBtn = document.querySelector('.ed-head button[aria-label="Сборка шаг за шагом"]')?.getBoundingClientRect()
    const inspBtn = document.querySelector('.ed-head button[aria-label="Инспекция"]')?.getBoundingClientRect()
    return {
      asmRight: asmBtn ? Math.round(asmBtn.right) : 0,
      inspLeft: inspBtn ? Math.round(inspBtn.left) : 0,
    }
  })
  assert.ok(
    headerOrder.asmRight > 0 && headerOrder.inspLeft > 0 && headerOrder.asmRight <= headerOrder.inspLeft,
    `Expected Сборка (${headerOrder.asmRight}) to the left of Инспекция (${headerOrder.inspLeft})`,
  )
  await page.getByRole('button', { name: 'Сборка шаг за шагом', exact: true }).click()
  await page.locator('.assembly-panel').waitFor()
  assert.equal(await page.locator('.toolbar').isVisible(), false)
  assert.equal(await page.locator('.inspector, .panel-resizer-right, .gizmo-bar').count(), 0)
  assert.equal(await page.getByTitle('Изометрия').isVisible(), true)
  await key('Delete')
  await key('l')
  assert.match(await page.locator('.hint').innerText(), /Сборка · Шаг/)
  assert.ok((await page.locator('.tree .asm-branch').count()) >= 4, 'Expected grouped branches in assembly tree')
  assert.equal(await page.locator('.tree .asm-row.asm-current').count(), 1, 'Expected one current step in tree')
  await page.locator('.assembly-panel').getByRole('button', { name: 'Собрано → Далее', exact: true }).click()
  assert.match(await page.locator('.assembly-panel .asm-summary-head').innerText(), /Собрано 1 из/)
  // Toggle an entire group from the parts list
  await page.locator('.tree .asm-group-row .asm-check-btn').first().click()
  assert.ok(await page.locator('.tree .asm-branch').first().evaluate((el) => el.classList.contains('asm-group-done')))
  const savedBadge = await page.locator('.ed-head .asm-btn-badge').innerText()
  assert.ok(savedBadge.includes('/'), `Expected progress badge on Сборка button, got ${savedBadge}`)
  // Toggle ghost option and reload to verify persistence
  const ghostCheckbox = page.locator('.assembly-panel').getByLabel('Контур будущих деталей', { exact: true })
  assert.equal(await ghostCheckbox.isChecked(), true)
  await ghostCheckbox.uncheck()
  assert.equal(await ghostCheckbox.isChecked(), false)
  await page.reload()
  await page.waitForSelector('.stage canvas')
  assert.equal(await page.locator('.ed-head .asm-btn-badge').innerText(), savedBadge, 'Assembly progress must persist across reload')
  await page.getByRole('button', { name: 'Сборка шаг за шагом', exact: true }).click()
  await page.locator('.assembly-panel').waitFor()
  assert.equal(
    await page.locator('.assembly-panel').getByLabel('Контур будущих деталей', { exact: true }).isChecked(),
    false,
    'Ghost future preference must persist across reload',
  )
  // Opening Inspection closes Assembly panel cleanly
  await page.getByRole('button', { name: 'Инспекция', exact: true }).click()
  await page.locator('.inspect-panel').waitFor()
  assert.equal(await page.locator('.assembly-panel').count(), 0)
  await page.getByLabel('Закрыть инспекцию', { exact: true }).click()
  // Reopen Assembly, reset progress, and close
  await page.getByRole('button', { name: 'Сборка шаг за шагом', exact: true }).click()
  await page.locator('.assembly-panel').getByRole('button', { name: 'Сбросить прогресс', exact: true }).click()
  await page.locator('.assembly-panel').getByRole('button', { name: 'Подтвердить сброс', exact: true }).click()
  assert.equal(await page.locator('.ed-head .asm-btn-badge').count(), 0)
  await page.getByLabel('Закрыть режим сборки', { exact: true }).click()
  assert.equal(await page.locator('.assembly-panel').count(), 0)
  assert.equal(await page.locator('.toolbar').isVisible(), true)
  assert.equal(await page.locator('.inspector').isVisible(), true)
  const afterAssemblyJson = JSON.parse(await file('JSON'))
  assert.deepEqual(afterAssemblyJson.parts, beforeInspectJson.parts, 'Assembly mode must not mutate saved parts')

  // Hide selected with H and show all with Alt+H
  // A branch header selects its entire group; exercise the shortcut on a single part.
  const hiddenRow = page.locator('.tree .leaves .tree-item').first()
  await hiddenRow.click()
  await key('h')
  assert.equal(await page.locator('.tree .invisible-part').count(), 1, 'Pressing H should hide selected item')
  await page.keyboard.press('Alt+KeyH')
  assert.equal(await page.locator('.tree .invisible-part').count(), 0, 'Pressing Alt+H should show all hidden items')

  await page.getByText('Отчёт', { exact: true }).click()
  await page.locator('.report-page').waitFor()
  assert.ok((await page.evaluate(() => location.hash)).endsWith('/report'))
  await page.reload()
  await page.locator('.report-page').waitFor()
  await page.locator('.report-parts .report-part').first().waitFor()

  const reportLayout = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.report-cards .report-card')].map((el) => el.getBoundingClientRect())
    const parts = document.querySelector('.report-parts')?.getBoundingClientRect()
    const hint = document.querySelector('.report-hint')?.getBoundingClientRect()
    return {
      cardTops: cards.map((r) => Math.round(r.top)),
      partsBottom: parts ? Math.round(parts.bottom) : 0,
      hintTop: hint ? Math.round(hint.top) : 0,
    }
  })
  assert.equal(reportLayout.cardTops.length, 4)
  assert.ok(new Set(reportLayout.cardTops).size === 1, `Expected all 4 KPI cards on one row, got tops: ${reportLayout.cardTops}`)
  assert.ok(
    reportLayout.partsBottom <= reportLayout.hintTop + 1,
    `Expected .report-parts (${reportLayout.partsBottom}) above .report-hint (${reportLayout.hintTop}) without overlap`,
  )

  await page.getByRole('button', { name: /Режим туду/ }).click()
  assert.ok(await page.locator('.report-todo-progress').isVisible())
  await page.locator('.report-part-name').first().click()
  await page.locator('.preview-stage canvas').waitFor()
  await key('Escape')
  await page.locator('.preview-stage').waitFor({ state: 'detached' })
  assert.ok(await page.locator('.report-page').isVisible())
  await page.locator('.report-back').click()
  await page.waitForSelector('.stage canvas')
  assert.ok(!(await page.evaluate(() => location.hash)).endsWith('/report'))
  await page.getByTitle('К проектам').click()

  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForSelector('.cards')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  await page.getByRole('navigation').getByRole('button', { name: 'Объекты', exact: true }).click()
  await page.getByRole('button', { name: 'Создать объект', exact: true }).waitFor()
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  assert.deepEqual(errors, [])
  console.log('Browser tests passed')
} finally {
  await browser?.close()
  server.httpServer.close()
}
