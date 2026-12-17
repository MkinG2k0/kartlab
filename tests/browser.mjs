import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { chromium } from 'playwright'
import { preview } from 'vite'
import init from 'replicad-opencascadejs'
import { importSTEP, measureVolume, setOC } from 'replicad'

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
  await page.goto(server.resolvedUrls.local[0])
  const click = (t) => page.getByText(t, { exact: true }).first().click()
  const key = (k) => page.keyboard.press(k)
  const field = (label, i = 0) => page.getByLabel(label, { exact: true }).nth(i)
  const set = async (label, val, i = 0) => {
    const l = field(label, i)
    await l.fill(String(val))
    await l.press('Enter')
  }
  const point = async (x, y) => {
    await page.mouse.move(x, y)
    await page.mouse.click(x, y)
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
  assert.ok(Math.abs((await span('Y')) - 518.35) < 1e-6)
  await turn('x', 90)
  assert.ok(Math.abs((await span('Z')) - 518.35) < 1e-6)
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
  assert.ok(Math.abs((await span('X')) - 518.35) < 1e-6)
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
  const curveLength = Number((await field('Длина').inputValue()).replace(',', '.'))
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
    .locator('input[type=file]')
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
  await click('Cross Buggy')
  await click('Лонжерон 04')
  await page.keyboard.down('Shift')
  await click('Корма 08')
  await click('Корма 09')
  await page.keyboard.up('Shift')
  await click('Соединить в контур')
  assert.equal(await page.locator('.tree h2 small').innerText(), '76')
  assert.match(await field('Длина').inputValue(), /^691,91/)
  await key('Control+z')
  assert.equal(await page.locator('.tree h2 small').innerText(), '78')
  await page.getByTitle('К проектам').click()
  await click('Создать карт')
  await click('Создать')
  const guides = page.getByRole('button', { name: 'Все линии', exact: true })
  await guides.click()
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
  await click('Стыки')
  await field('Зазор, мм').fill('0,5')
  await click('Закрыть свободные торцы')
  await page.locator('.joint-dialog .primary').click()
  const ready = () =>
    page.waitForFunction(
      () => document.querySelector('.joint-state')?.textContent.includes('Стыки · 1'),
      null,
      { timeout: 30000 },
    )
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
  assert.equal(await page.locator('.joint-state').count(), 0)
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
  await key('h')
  assert.equal(await gridBtn.getAttribute('aria-pressed'), 'true')
  await click('Стыки')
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
  await click('Стыки')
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
  await click('Arachnid 01')
  await click('Стыки')
  await click('Пересечения без торцов · 2')
  assert.match(await page.locator('.crossings').innerText(), /Усилитель 07 × Поперечина 23/)
  await key('Escape')
  await page.getByTitle('К проектам').click()

  // Feature 1: Air drawing, Z axis lock + length entry, and interactive axes gizmo.
  await click('Создать карт')
  await field('Название').fill('Новые фичи')
  await click('Создать')
  await page.waitForSelector('.stage canvas')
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
  assert.equal(await guides.getAttribute('aria-pressed'), 'false')
  await key('l')
  await page.mouse.move(cx, cy)
  assert.equal(await marker.getAttribute('data-label'), 'Середина')
  await key('Escape')
  // Add branch tube stopping 5mm from host centerline (inside 30x30 tube wall at y=15).
  await key('l')
  await placeXYZ(200, 200, 0)
  await placeXYZ(200, 5, 0)
  await click('Авто-врез')
  await ready()
  const penTee = await importSTEP(new Blob([await file('STEP')]))
  assert.equal(penTee.solids.length, 2)
  assert.ok(Math.abs(measureVolume(penTee) - 224 * (400 + 185)) < 0.01)

  // Feature 6: Open closed contour at selected node & split open contour at selected node.
  await key('Control+a')
  await key('Delete')
  await click('Авто-врез')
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
    .locator('input[type=file]')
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
    .locator('input[type=file]')
    .setInputFiles({ name: 'assemblies.kart.json', mimeType: 'application/json', buffer: allAsmJson })
  await page.waitForSelector('.stage canvas')
  assert.deepEqual(JSON.parse(await file('JSON')).objects, JSON.parse(allAsmJson).objects)

  // Verify parameter sliders + live 3D preview + tab memory in Add modal, and Inspector slider + single-step undo
  await key('o')
  const sliderModal = page.locator('.modal')
  await sliderModal.getByRole('tab', { name: /Объекты/ }).click()
  await sliderModal.locator('.catalog-card').getByText('Амортизатор', { exact: true }).click()
  assert.equal(await sliderModal.locator('.param-range').count(), 8)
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
  assert.equal(await insp.locator('.param-range').count(), 8)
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
  const rep = page.locator('.report-dialog')
  await rep.waitFor()
  assert.ok((await rep.innerText()).includes('Магистрали и проводка'))
  assert.ok((await rep.innerText()).includes('В проекте нет видимых деталей.'))
  await key('Escape')

  await page.getByTitle('К проектам').click()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForSelector('.cards')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  assert.deepEqual(errors, [])
  console.log('Browser tests passed')
} finally {
  await browser?.close()
  server.httpServer.close()
}
