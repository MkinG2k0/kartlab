import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const server = await createServer({ server: { host: '127.0.0.1', port: 0, strictPort: false, hmr: false } })
await server.listen()
let browser
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--enable-unsafe-swiftshader'],
  })
  const page = await browser.newPage()
  const origin = server.resolvedUrls.local[0]
  await page.goto(origin + '?mcpPort=0')
  const stock = { w: 30, h: 30, t: 2, color: '#ffbe18', round: false }
  const host = { ...stock, id: 'host', name: 'Контур 1', pts: [[0, 0, 0], [560, 0, 0]], knots: [{}, {}] }
  const line = { ...stock, id: 'line', name: 'Линия 2', pts: [[0, -350, 170], [115, 5, 0]] }
  const project = {
    name: 'Карта резки',
    id: '6a70128a-5ebe-4979-bcc5-66504ad135b7',
    date: Date.now(),
    groups: {},
    joints: [{ mode: 'auto', gap: 0, caps: false }],
    parts: [host, line],
  }
  const roundHost = { ...host, round: true }
  const roundLine = { ...line, round: true }
  const roundJoint = { ...project, parts: [roundHost, line], joints: [{ mode: 'auto', gap: 0.5 }] }
  const stockEstimate = await page.evaluate(async ({ project, stock }) => {
    const { buildProjectReport, reportToCsv, reportToText } = await import('/src/features/manufacturing/model/report.ts')
    const { cutProgressKeys } = await import('/src/features/manufacturing/model/cutProgress.ts')
    const { estimateStock6m } = await import('/src/features/manufacturing/model/stockPacking.ts')
    const members = [3500, 3500, 3500, 6500, 2000].map((length, i) => ({
      ...stock, id: 'stock-' + i, name: 'Stock ' + i,
      w: i === 4 ? stock.w + 0.01 : stock.w,
      pts: [[0, 100 * i, 0], [length, 100 * i, 0]],
    }))
    const sample = { ...project, parts: members, joints: [] }
    const makeReport = (parts) => buildProjectReport({ ...sample, parts }, 10, undefined, 'authored')
    const report = makeReport(members)
    const [part] = report.parts
    const piece = part.pieces[0]
    const reindexed = { ...piece, index: 42 }
    const marks = (parts, mode = 'authored') => [...cutProgressKeys(parts, mode).values()]
    const initialMarks = marks(report.parts)
    const changed = makeReport(members.map((member, i) => i === 0 ? {
      ...member, pts: [[0, 0, 0], [3501, 0, 0]],
    } : member))
    const changedMarks = marks(changed.parts)
    const stockSummary = report.profiles[0].stock6m
    return {
      stockSummary, total: report.totalBars6m, overlength: report.stock6m.overlengthQty,
      kerfMatters: estimateStock6m([{ cutLength: 3000, qty: 2 }], 0).packedBars,
      kerfFits: estimateStock6m([{ cutLength: 2998.5, qty: 2 }], 0).packedBars,
      reserve: estimateStock6m([{ cutLength: 5700, qty: 1 }], 10).barsWithReserve,
      reindexKeepsMark: initialMarks[0] === marks([{ ...part, pieces: [reindexed] }])[0],
      modeChangesMark: initialMarks[0] !== marks(report.parts, 'suggested')[0],
      changedLosesMark: initialMarks[0] !== changedMarks[0],
      untouchedKeepMarks: initialMarks.slice(1).every((key, i) => key === changedMarks[i + 1]),
      qtyChangesMark: initialMarks[0] !== marks([{ ...part, pieces: [{ ...piece, qty: 2 }] }])[0],
      endChangesMark: initialMarks[0] !== marks([{ ...part, pieces: [{
        ...piece, end: { ...piece.end, kind: 'miter', cutDeg: 45 },
      }] }])[0],
      csv: reportToCsv(report), txt: reportToText(sample, report),
    }
  }, { project, stock })
  assert.deepEqual(stockEstimate.stockSummary, {
    lengthOnlyLowerBoundBars: 2, packedBars: 3, barsWithReserve: 3, overlength: [{ lengthMm: 6500, qty: 1 }],
  })
  assert.equal(stockEstimate.total, 4)
  assert.equal(stockEstimate.overlength, 1)
  assert.equal(stockEstimate.kerfMatters, 2)
  assert.equal(stockEstimate.kerfFits, 1)
  assert.equal(stockEstimate.reserve, 2)
  for (const key of ['reindexKeepsMark', 'modeChangesMark', 'changedLosesMark', 'untouchedKeepMarks', 'qtyChangesMark', 'endChangesMark']) {
    assert.ok(stockEstimate[key], key)
  }
  assert.match(stockEstimate.csv, /Длиннее 6 м: 1 шт\./)
  assert.match(stockEstimate.txt, /Длиннее 6 м: 1 шт\./)
  assert.match(stockEstimate.txt, /пропилом 3 мм/)

  const mirrorStock = await page.evaluate(async ({ project, stock }) => {
    const { buildProjectReport } = await import('/src/features/manufacturing/model/report.ts')
    const link = (peer) => ({ peer, axis: 1, origin: [0, 0, 0] })
    const a = { ...stock, id: 'a', name: 'A', pts: [[0, -100, 0], [2989, -100, 0]], mirror: link('b') }
    const b = { ...stock, id: 'b', name: 'B', pts: [[0, 100, 0], [2989, 100, 0]], mirror: link('a') }
    // Same outside section allows a mitre, different wall thickness puts the
    // additional member in a different stock group.
    const leg = { ...stock, t: 3, id: 'leg', name: 'Leg', pts: [[2989, -100, 0], [2989, -400, 0]] }
    const estimate = (parts, joints = []) => buildProjectReport({ ...project, parts, joints }, 0)
    const trimmed = [estimate([a, b, leg]), estimate([b, a, leg])].map((r) => ({
      memberLengths: r.parts.filter(({ id }) => id !== leg.id).map(({ pieces }) => pieces[0].cutLength).sort((x, y) => x - y),
      bars: r.profiles[0].stock6m.packedBars,
    }))
    const seam = [{ ...a, pts: [[0, 0, 0], [0, -2000, 0]] }, { ...b, pts: [[0, 0, 0], [0, 2000, 0]] }]
    const seamless = estimate(seam)
    const gapped = estimate(seam, [{ mode: 'auto', gap: 2, caps: false }])
    const asymmetricCaps = estimate([a, b], [{ ids: [a.id], mode: 'auto', gap: 0, caps: true }])
    const staleLink = estimate([a, { ...b, pts: [[0, 100, 0], [2990, 100, 0]] }])
    return {
      trimmed,
      seamless: { parts: seamless.parts.length, length: seamless.parts[0].pieces[0].cutLength, qty: seamless.totalPieces },
      gapped: { length: gapped.parts[0].pieces[0].cutLength, qty: gapped.totalPieces },
      asymmetricCaps: asymmetricCaps.parts.length,
      staleLink: staleLink.parts.length,
    }
  }, { project, stock })
  for (const { memberLengths, bars } of mirrorStock.trimmed) {
    assert.equal(memberLengths.length, 2)
    assert.equal(memberLengths[0], 2989)
    assert.ok(Math.abs(memberLengths[1] - 3004) < 1e-6)
    assert.equal(bars, 1)
  }
  assert.deepEqual(mirrorStock.seamless, { parts: 1, length: 4000, qty: 1 })
  assert.deepEqual(mirrorStock.gapped, { length: 1999, qty: 2 })
  assert.equal(mirrorStock.asymmetricCaps, 2)
  assert.equal(mirrorStock.staleLink, 2)

  const results = await page.evaluate(async (projects) => {
    const { computeCad } = await import('/src/features/manufacturing/worker/cadClient.ts')
    const { buildProjectReport, cutEdgeSizes, formatCutAngle } = await import('/src/features/manufacturing/model/report.ts')
    const { cutPlanInputs } = await import('/src/features/manufacturing/model/cutPlanning.ts')
    const reports = []
    for (const project of projects) {
      const { contextParts, rules } = cutPlanInputs(project, 'suggested')
      const cad = await computeCad(contextParts, rules, false, undefined, undefined, undefined, [], true)
      const report = buildProjectReport(project, 10, cad.meshes)
      reports.push({
        warnings: cad.warnings,
        pieces: report.parts.flatMap(({ pieces }) => pieces.map((piece) => ({
          length: piece.cutLength,
          angles: [formatCutAngle(piece.start), formatCutAngle(piece.end)],
          sizes: cutEdgeSizes(piece, 'end'),
          strips: piece.end.contour?.strips.map(({ width }) => width),
          depth: piece.end.contour?.depth,
        }))),
      })
    }
    return reports
  }, [
    { ...project, parts: [host, roundLine] },
    project,
    roundJoint,
    { ...project, parts: [roundHost, roundLine] },
    { ...project, parts: [{ ...host, w: 100, h: 100 }, { ...line, pts: [[0, -350, 80], [115, 0, 0]] }] },
    { ...project, parts: [host, { ...line, pts: [[560, 200, 0], [560, 0, 0]] }] },
    { ...project, parts: [host, { ...line, pts: [[110.56, -159, 0], [115, 0, 0]] }] },
  ])
  for (const result of results) assert.deepEqual(result.warnings, [])
  const endings = results.map(({ pieces }) => pieces[1])
  const approx = (actual, expected, tolerance = 0.06) => assert.ok(Math.abs(actual - expected) < tolerance, `${actual} ≠ ${expected}`)
  approx(endings[0].strips[0], Math.PI * 30)
  assert.equal(endings[0].angles[1], 'Фигурная врезка')
  assert.deepEqual(endings[1].strips, [30, 30, 30, 30])
  assert.ok(endings[1].depth > 20)
  assert.match(endings[2].angles[1], /R15,5 мм/)
  assert.deepEqual(endings[2].strips, [30, 30, 30, 30])
  approx(endings[3].strips[0], Math.PI * 30)
  assert.match(endings[3].angles[1], /R15 мм/)
  assert.match(endings[4].angles[1], /Двойной скос/)
  endings[4].sizes.forEach((value, i) => approx(value, [324.92, 314.84, 321.35, 331.44][i]))
  assert.deepEqual(endings[5].angles, ['90°', '45°'])
  assert.equal(endings[5].sizes, undefined)
  assert.deepEqual(endings[6].angles, ['90°', '88,4° (скос 1,6°)'])
  assert.equal(endings[6].sizes, undefined)
  for (const [i, { pieces: [piece] }] of results.entries()) {
    if (i === 5) continue // Corner mitre cuts both pieces.
    assert.equal(piece.length, 560)
    assert.deepEqual(piece.angles, ['90°', '90°'])
  }

  const fiveTubes = JSON.parse(await readFile(new URL('../docs/five-tubes.kart.json', import.meta.url), 'utf8'))
  const fiveTubesWithoutRules = { ...fiveTubes, joints: [] }
  const planning = await page.evaluate(async ({ fiveTubesWithoutRules, roundJoint }) => {
    const { cutPlanInputs, prepareCutPlan } = await import('/src/features/manufacturing/model/cutPlanning.ts')
    const { buildProjectReport } = await import('/src/features/manufacturing/model/report.ts')
    const { computeCad } = await import('/src/features/manufacturing/worker/cadClient.ts')
    const { parseProject } = await import('/src/entities/project/model/model.ts')
    const snapshot = (p, mode) => {
      const { plan: { count, mitres, notches }, contextParts, outputParts } = prepareCutPlan(cutPlanInputs(p, mode))
      return { context: contextParts.length, output: outputParts.length, count, mitres, notches }
    }
    const five = parseProject(JSON.stringify(fiveTubesWithoutRules))
    const { initialize, write } = await import('/src/entities/project/repository/storage.ts')
    await initialize()
    await write(five)
    const hiddenHost = { ...roundJoint, parts: [{ ...roundJoint.parts[0], hidden: true }, roundJoint.parts[1]] }
    const authored = cutPlanInputs(hiddenHost, 'authored')
    const ids = new Set(authored.outputParts.map(({ id }) => id))
    const cad = await computeCad(authored.contextParts, authored.rules, false, undefined, undefined, ids, [], true)
    const exact = buildProjectReport(hiddenHost, 10, cad.meshes, 'authored')
    const suggested = buildProjectReport(hiddenHost)
    const part = exact.parts[0]
    return {
      fiveId: five.id,
      withoutRules: [snapshot(five, 'authored'), snapshot(five, 'suggested')],
      hiddenHost: [snapshot(hiddenHost, 'authored'), snapshot(hiddenHost, 'suggested')],
      cadWarnings: cad.warnings,
      authored: { mode: exact.cutPlanningMode, id: part.id, end: part.pieces[0].end.kind, depth: part.pieces[0].end.contour?.depth },
      suggested: { mode: suggested.cutPlanningMode, end: suggested.parts[0].pieces[0].end.kind },
    }
  }, { fiveTubesWithoutRules, roundJoint })
  assert.deepEqual(planning.withoutRules, [
    { context: 5, output: 5, count: 0, mitres: 0, notches: 0 },
    { context: 5, output: 5, count: 1, mitres: 1, notches: 3 },
  ])
  assert.deepEqual(planning.hiddenHost, [
    { context: 2, output: 1, count: 1, mitres: 0, notches: 1 },
    { context: 1, output: 1, count: 0, mitres: 0, notches: 0 },
  ])
  assert.deepEqual(planning.cadWarnings, [])
  assert.equal(planning.authored.mode, 'authored')
  assert.equal(planning.authored.id, 'line')
  assert.equal(planning.authored.end, 'notch')
  assert.ok(planning.authored.depth > 0)
  assert.deepEqual(planning.suggested, { mode: 'suggested', end: 'square' })

  await page.goto(origin + '?mcpPort=0#' + planning.fiveId + '/report')
  await page.reload()
  const cutMode = page.getByLabel('Схема стыков', { exact: true })
  await cutMode.waitFor()
  assert.equal(await cutMode.inputValue(), 'suggested')
  await page.getByText('Автопредложение по видимым трубам.', { exact: false }).waitFor()
  const angledCuts = page.locator('.report-card').filter({ hasText: 'Угловые и фигурные резы' }).locator('strong')
  assert.ok(Number(await angledCuts.textContent()) > 0)
  await cutMode.selectOption('authored')
  await page.getByText('Как в STEP: используются только сохранённые правила.', { exact: false }).waitFor()
  assert.equal(await angledCuts.textContent(), '0')

  await page.evaluate(async (project) => {
    const { initialize, write } = await import('/src/entities/project/repository/storage.ts')
    await initialize()
    await write(project)
    localStorage.setItem('kartlab.reportTodo.' + project.id, JSON.stringify({ enabled: true, done: ['line:1'] }))
  }, roundJoint)
  const reportUrl = origin + '?mcpPort=0#' + project.id + '/report'
  await page.goto(reportUrl)
  await page.reload()
  const template = page.getByRole('button', { name: 'Развёртка 1:1' })
  await template.waitFor({ timeout: 15000 })
  const progress = page.getByRole('checkbox', { name: 'Отметить часть 1 детали Линия 2' })
  assert.equal(await progress.isChecked(), false)
  await progress.check()
  await page.waitForFunction((id) => JSON.parse(localStorage.getItem('kartlab.reportTodo.' + id))?.done?.length === 1, project.id)
  await page.reload()
  await template.waitFor({ timeout: 15000 })
  assert.equal(await progress.isChecked(), true)
  const savedProgress = await page.evaluate((id) => JSON.parse(localStorage.getItem('kartlab.reportTodo.' + id)), project.id)
  assert.equal(savedProgress.version, 2)
  assert.equal(savedProgress.done.length, 1)
  assert.notEqual(savedProgress.done[0], 'line:1')
  const reportText = await page.locator('.report-main').innerText()
  assert.doesNotMatch(reportText, /\d[,.]\d{2,}/)
  const exported = await page.evaluate(async (project) => {
    const { buildProjectReport, reportToCsv, reportToText } = await import('/src/features/manufacturing/model/report.ts')
    const r = buildProjectReport(project, 10)
    return { text: reportToText(project, r), csv: reportToCsv(r) }
  }, roundJoint)
  assert.doesNotMatch(exported.text, /\d[,.]\d{2,}/)
  assert.doesNotMatch(exported.csv, /\d[,.]\d{2,}/)
  assert.equal(await page.locator('.cut-mark').count(), 0)
  const centers = await template.locator('..').evaluate((cell) => Array.from(cell.children, (element) => {
    const box = element.getBoundingClientRect()
    return box.top + box.height / 2
  }))
  assert.ok(Math.max(...centers) - Math.min(...centers) < 1)
  await template.click()
  const dialog = page.getByRole('dialog', { name: /Развёртка 1:1/ })
  await dialog.getByRole('img').waitFor()
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  assert.ok(page.url().endsWith('/report'))
  await template.click()
  const downloading = page.waitForEvent('download')
  await dialog.getByRole('button', { name: 'Скачать SVG' }).click()
  const file = await downloading
  const svg = await readFile(await file.path(), 'utf8')
  assert.match(file.suggestedFilename(), /Линия 2.*1к1\.svg$/)
  assert.match(svg, /width="136mm" height="[\d.]+mm"/)
  assert.match(svg, /Грань 4/)
  assert.match(svg, /h50/)
  assert.match(svg, /Печать 100 %/)
  console.log('Карта резки: режимы стыков, скрытый резак, двойной скос, четыре типа врезки и SVG 1:1 проверены')
} finally {
  await browser?.close()
  await server.close()
}
