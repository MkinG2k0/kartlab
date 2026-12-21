import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import readline from 'node:readline'
import { chromium } from 'playwright'
import { preview } from 'vite'

if (!existsSync('dist/index.html')) throw Error('Сначала выполните npm run build')

const MCP_PORT = Number(process.env.KARTLAB_TEST_MCP_PORT || 4188)
const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
const mcpProc = spawn(process.execPath, ['mcp/server.mjs'], {
  env: { ...process.env, KARTLAB_MCP_PORT: String(MCP_PORT) },
  stdio: ['pipe', 'pipe', 'pipe'],
})

let reqId = 1
const pending = new Map()
const notifications = []
const notificationWaiters = []
const stderrLogs = []

mcpProc.stderr.on('data', (chunk) => {
  stderrLogs.push(String(chunk))
})

const rl = readline.createInterface({ input: mcpProc.stdout, crlfDelay: Infinity })
rl.on('line', (line) => {
  const trimmed = line.trim()
  if (!trimmed) return
  const msg = JSON.parse(trimmed)
  if (msg.id !== undefined && pending.has(msg.id)) {
    const entry = pending.get(msg.id)
    clearTimeout(entry.timer)
    pending.delete(msg.id)
    if (msg.error) entry.reject(new Error(msg.error.message || JSON.stringify(msg.error)))
    else entry.resolve(msg.result)
    return
  }
  if (msg.method) {
    notifications.push(msg.method)
    while (notificationWaiters.length) {
      const w = notificationWaiters[0]
      if (w.method !== msg.method) break
      notificationWaiters.shift()
      clearTimeout(w.timer)
      w.resolve()
    }
  }
})

function rpc(method, params = {}, timeoutMs = 20000) {
  const id = reqId++
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id)
      reject(new Error(`MCP RPC timeout: ${method}`))
    }, timeoutMs)
    pending.set(id, { resolve, reject, timer })
    mcpProc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
  })
}

function notify(method, params = {}) {
  mcpProc.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n')
}

function waitForNotification(method, timeoutMs = 10000) {
  const idx = notifications.indexOf(method)
  if (idx !== -1) {
    notifications.splice(idx, 1)
    return Promise.resolve()
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      const i = notificationWaiters.findIndex((w) => w.resolve === resolve)
      if (i !== -1) notificationWaiters.splice(i, 1)
      reject(new Error(`Timed out waiting for notification: ${method}`))
    }, timeoutMs)
    notificationWaiters.push({ method, resolve, timer })
  })
}

async function callTool(name, args = {}, timeoutMs = 30000) {
  const res = await rpc('tools/call', { name, arguments: args }, timeoutMs)
  if (res.isError) throw new Error(`${name} failed: ${res.content?.[0]?.text ?? 'unknown error'}`)
  const text = res.content?.find((c) => c.type === 'text')?.text
  return text ? JSON.parse(text) : res
}

let browser
try {
  // 1. Offline MCP handshake & schema validation
  const initRes = await rpc('initialize', {
    protocolVersion: '2024-11-05',
    capabilities: {},
    clientInfo: { name: 'kartlab-test', version: '1.0.0' },
  })
  assert.equal(initRes.serverInfo.version, '1.4.0')
  assert.equal(initRes.capabilities?.tools?.listChanged, true)
  notify('notifications/initialized')

  const listRes = await rpc('tools/list')
  assert.equal(listRes.tools.length, 57)
  assert.ok(listRes.tools.some((tool) => tool.name === 'kartlab_get_front_clearance'))

  const offlineStatus = await callTool('kartlab_status')
  assert.equal(offlineStatus.connected, false)
  assert.equal(offlineStatus.catalogSource, 'bundled')
  assert.equal(offlineStatus.toolCount, 57)

  const offlineCaps = await callTool('kartlab_capabilities', { search: 'drive', details: true })
  assert.equal(offlineCaps.connected, false)
  assert.equal(offlineCaps.objects.length, 30)
  assert.equal(offlineCaps.routes.length, 6)
  assert.ok(offlineCaps.tools.some((t) => t.name === 'kartlab_get_drive'))
  assert.ok(offlineCaps.tools.some((t) => t.name === 'kartlab_bind_drive'))

  const badAxis = await rpc('tools/call', { name: 'kartlab_set_section', arguments: { axis: 'W' } })
  assert.equal(badAxis.isError, true)
  const badFilletNull = await rpc('tools/call', {
    name: 'kartlab_fillet_corner',
    arguments: { nodeIndex: 0, radius: null },
  })
  assert.equal(badFilletNull.isError, true)

  // 2. Connect live browser tab and verify live catalog sync + list_changed notification
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--enable-unsafe-swiftshader'],
  })
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(String(e))
    console.error(e)
  })

  const listChangedPromise = waitForNotification('notifications/tools/list_changed')
  await page.goto(`${server.resolvedUrls.local[0]}?mcpPort=${MCP_PORT}`)
  await listChangedPromise

  const liveStatus = await callTool('kartlab_status')
  assert.equal(liveStatus.connected, true)
  assert.equal(liveStatus.catalogSource, 'editor')
  assert.equal(liveStatus.screen, 'home')

  // 3. Templates & project creation
  const tpls = await callTool('kartlab_list_templates')
  assert.equal(tpls.templates.length, 4)
  const arachnid = tpls.templates.find((t) => t.name === 'Arachnid 01')
  assert.ok(arachnid && arachnid.partsCount > 10 && arachnid.objectsCount > 10)

  const createdProj = await callTool('kartlab_create_project', {
    name: 'MCP Test Kart',
    templateId: arachnid.id,
  })
  assert.equal(createdProj.opened, true)
  assert.equal(createdProj.templateId, arachnid.id)
  assert.equal(new URL(page.url()).hash, '#' + createdProj.id)
  await page.waitForSelector('.stage canvas', { timeout: 10000 }).catch(async (error) => {
    console.error(await page.locator('body').innerText())
    throw error
  })

  // 4. Filtered & summarized catalog
  const filteredCat = await callTool('kartlab_get_catalog', {
    types: ['rear_axle', 'brake_hose'],
    snapPoints: true,
  })
  assert.equal(filteredCat.primitives.length, 0)
  assert.equal(filteredCat.objects.length, 1)
  assert.equal(filteredCat.objects[0].type, 'rear_axle')
  assert.ok(filteredCat.objects[0].snapPoints.some((s) => s.label === 'Звезда (центр)'))
  assert.equal(filteredCat.routes.length, 1)
  assert.equal(filteredCat.routes[0].kind, 'brake_hose')

  const summaryCat = await callTool('kartlab_get_catalog', { summary: true })
  assert.equal(summaryCat.primitives.length, 8)
  assert.equal(summaryCat.objects.length, 21)
  assert.equal(summaryCat.routes.length, 6)
  assert.equal(summaryCat.objects[0].fields, undefined)

  // 5. Section, timeline & inspection
  const secRes = await callTool('kartlab_set_section', { axis: 'Y', offset: 120, angleA: 10 })
  assert.equal(secRes.open, true)
  assert.equal(secRes.tab, 'section')
  assert.equal(secRes.section.enabled, true)
  assert.equal(secRes.section.axis, 'Y')
  assert.equal(secRes.section.offset, 120)

  const resetSec = await callTool('kartlab_set_section', { reset: true })
  assert.equal(resetSec.section.enabled, false)
  assert.equal(resetSec.section.axis, 'X')

  const tlRes = await callTool('kartlab_set_timeline', {
    mode: 'kinematics',
    track: 'bump',
    position: 0.25,
    speed: 0.5,
    bookmark: 'add',
  })
  assert.equal(tlRes.tab, 'kinematics')
  assert.equal(tlRes.timeline.track, 'bump')
  assert.equal(tlRes.timeline.speed, 0.5)
  assert.ok(tlRes.timeline.kinBookmarks.includes(0.25))
  assert.ok(tlRes.telemetry.length > 0)
  assert.ok(Object.keys(tlRes.summary.wheelToCorner).length >= 4)

  const insp = await callTool('kartlab_get_inspection')
  assert.equal(insp.tab, 'kinematics')
  assert.ok(Object.keys(insp.summary.wheelToCorner).length >= 4)

  const closedInsp = await callTool('kartlab_set_timeline', { close: true })
  assert.equal(closedInsp.open, false)
  assert.equal(closedInsp.kinematics.enabled, false)
  assert.equal(closedInsp.section.enabled, false)

  // 6. Drivetrain tools: sprocket + chain + bind_drive + get_drive
  const projBefore = await callTool('kartlab_get_project')
  const gearbox = projBefore.objects.find((o) => o.type === 'gearbox')
  const rearAxle = projBefore.objects.find((o) => o.type === 'rear_axle')
  const steering = projBefore.objects.find((o) => o.type === 'steering')
  const arms = projBefore.objects.filter((o) => o.type === 'a_arm')
  const rightArm = arms.find((o) => o.pos[1] > 0)
  assert.ok(gearbox && rearAxle && steering && rightArm)

  const sprocketAdd = await callTool('kartlab_add_object', {
    type: 'sprocket',
    name: 'Ведущая звезда MCP',
    params: { teeth: 14, boreDiameter: 20 },
  })
  const boundSprocket = await callTool('kartlab_bind_drive', {
    id: sprocketAdd.id,
    shaftId: gearbox.id,
  })
  assert.equal(boundSprocket.sprockets[0].shaftId, gearbox.id)
  assert.equal(boundSprocket.sprockets[0].warnings.length, 0)

  const chainAdd = await callTool('kartlab_add_object', {
    type: 'chain',
    name: 'Цепь MCP',
    endpoints: [
      [750, 164, 286],
      [880, 165, 240],
    ],
  })
  const previewChain = await callTool('kartlab_bind_drive', {
    id: chainAdd.id,
    firstId: sprocketAdd.id,
    secondId: rearAxle.id,
    preview: true,
  })
  assert.equal(previewChain.preview, true)
  assert.equal(previewChain.chains[0].ratio, 3)

  const boundChain = await callTool('kartlab_bind_drive', {
    id: chainAdd.id,
    firstId: sprocketAdd.id,
    secondId: rearAxle.id,
  })
  assert.equal(boundChain.preview, false)
  assert.equal(boundChain.chains[0].linkCount % 2, 0)

  await callTool('kartlab_set_kinematics', { enabled: true, rearSwingarm: 40 })
  const drivePose = await callTool('kartlab_get_drive', { id: chainAdd.id, inspectionPose: true })
  assert.equal(drivePose.chains.length, 1)
  await callTool('kartlab_set_kinematics', { enabled: false })

  // 7. Endpoint binding for steering rod
  const rod = await callTool('kartlab_add_line', {
    name: 'Тяга MCP',
    start: [-700, 100, 260],
    end: [-800, 260, 230],
    w: 16,
    h: 16,
    round: true,
  })
  const bindStart = await callTool('kartlab_bind_endpoint', {
    partId: rod.id,
    end: 'start',
    objectId: steering.id,
    node: 'Правая тяга',
  })
  const bindEnd = await callTool('kartlab_bind_endpoint', {
    partId: rod.id,
    end: 'end',
    objectId: rightArm.id,
    node: 'Сошка',
  })
  assert.equal(bindEnd.objectLinksCount, bindStart.objectLinksCount + 1)

  const releasedEnd = await callTool('kartlab_bind_endpoint', {
    partId: rod.id,
    end: 'end',
    objectId: null,
  })
  assert.equal(releasedEnd.node, null)
  assert.equal(releasedEnd.objectLinksCount, bindStart.objectLinksCount)

  // 8. Corner filleting (single contour & two tubes) + path editing
  await callTool('kartlab_add_contour', {
    name: 'Уголок MCP',
    pts: [
      [-100, 400, 100],
      [100, 400, 100],
      [100, 600, 100],
    ],
    w: 20,
    h: 20,
    round: true,
  })
  const filletLimits = await callTool('kartlab_fillet_corner', {
    name: 'Уголок MCP',
    nodeIndex: 1,
  })
  assert.equal(filletLimits.applied, false)
  assert.ok(filletLimits.defaultRadius >= filletLimits.minRadius)
  const filletApplied = await callTool('kartlab_fillet_corner', {
    name: 'Уголок MCP',
    nodeIndex: 1,
    radius: filletLimits.defaultRadius,
  })
  assert.equal(filletApplied.applied, true)

  const t1 = await callTool('kartlab_add_line', {
    name: 'Стык1 MCP',
    start: [-100, 700, 100],
    end: [0, 700, 100],
    w: 20,
    h: 20,
    round: true,
  })
  const t2 = await callTool('kartlab_add_line', {
    name: 'Стык2 MCP',
    start: [0, 700, 100],
    end: [0, 850, 100],
    w: 20,
    h: 20,
    round: true,
  })
  const twoTubeLimits = await callTool('kartlab_fillet_corner', {
    id: t1.id,
    nodeIndex: 1,
    peerId: t2.id,
  })
  assert.equal(twoTubeLimits.applied, false)
  const twoTubeApplied = await callTool('kartlab_fillet_corner', {
    id: t1.id,
    nodeIndex: 1,
    peerId: t2.id,
    radius: twoTubeLimits.defaultRadius,
  })
  assert.equal(twoTubeApplied.applied, true)

  // 8b. Corner chamfer & sharp tip cut via MCP
  await callTool('kartlab_add_contour', {
    name: 'Клин MCP',
    pts: [
      [0, 190, 200],
      [310, 0, 200],
      [0, -60, 200],
    ],
    w: 30,
    h: 30,
    t: 2,
    round: false,
  })
  const cutLimits = await callTool('kartlab_fillet_corner', {
    name: 'Клин MCP',
    nodeIndex: 1,
    mode: 'cut',
  })
  assert.equal(cutLimits.applied, false)
  assert.ok(cutLimits.maxDepth > cutLimits.minDepth)
  const cutApplied = await callTool('kartlab_fillet_corner', {
    name: 'Клин MCP',
    nodeIndex: 1,
    mode: 'cut',
    depth: 42,
    cap: true,
  })
  assert.equal(cutApplied.applied, true)
  assert.equal(cutApplied.cap, true)
  const cutCleared = await callTool('kartlab_fillet_corner', {
    name: 'Клин MCP',
    nodeIndex: 1,
    mode: 'cut',
    clear: true,
  })
  assert.equal(cutCleared.cleared, true)
  const chamferLimits = await callTool('kartlab_fillet_corner', {
    name: 'Клин MCP',
    nodeIndex: 1,
    mode: 'chamfer',
  })
  assert.equal(chamferLimits.applied, false)
  const chamferApplied = await callTool('kartlab_fillet_corner', {
    name: 'Клин MCP',
    nodeIndex: 1,
    mode: 'chamfer',
    distance: chamferLimits.defaultSetback,
  })
  assert.equal(chamferApplied.applied, true)

  const pathPart = await callTool('kartlab_add_contour', {
    name: 'Путь MCP',
    pts: [
      [0, 600, 100],
      [200, 600, 100],
    ],
  })
  const insRes = await callTool('kartlab_edit_path', { id: pathPart.id, nodeIndex: 0, action: 'insert' })
  assert.equal(insRes.ptsCount, 3)
  await callTool('kartlab_edit_path', { id: pathPart.id, nodeIndex: 1, action: 'smooth' })
  await callTool('kartlab_edit_path', { id: pathPart.id, nodeIndex: 1, action: 'corner' })
  const remRes = await callTool('kartlab_edit_path', { id: pathPart.id, nodeIndex: 1, action: 'remove' })
  assert.equal(remRes.ptsCount, 2)

  // 9. Groups, visibility & workspace
  const grp = await callTool('kartlab_create_group', { name: 'Группа MCP', partIds: [rod.id] })
  assert.equal(grp.assigned, 1)
  const renamed = await callTool('kartlab_edit_group', {
    group: 'Группа MCP',
    action: 'rename',
    name: 'Группа MCP 2',
  })
  assert.equal(renamed.name, 'Группа MCP 2')

  const hiddenRes = await callTool('kartlab_set_visibility', { group: 'Группа MCP 2', visible: false })
  assert.equal(hiddenRes.visible, false)
  assert.equal(hiddenRes.updatedParts, 1)
  const shownRes = await callTool('kartlab_set_visibility', { all: true, visible: true })
  assert.equal(shownRes.visible, true)
  assert.ok(shownRes.updatedParts >= 1)

  const dissolved = await callTool('kartlab_edit_group', {
    group: 'Группа MCP 2',
    action: 'dissolve',
  })
  assert.equal(dissolved.releasedParts, 1)

  const wsSet = await callTool('kartlab_set_workspace', {
    plane: 'XZ',
    height: 120,
    step: 25,
    grid: false,
    snap: false,
    lines: true,
    symmetry: true,
    mirrorAxis: 1,
    mirrorOrigin: [0, 0, 0],
    selection: [rod.id],
  })
  assert.equal(wsSet.plane, 'XZ')
  assert.equal(wsSet.height, 120)
  assert.equal(wsSet.step, 25)
  assert.equal(wsSet.grid, false)
  assert.equal(wsSet.snap, false)
  assert.equal(wsSet.lines, true)
  assert.equal(wsSet.symmetry.enabled, true)
  assert.deepEqual(wsSet.selection, [rod.id])

  const wsRead = await callTool('kartlab_set_workspace', {})
  assert.deepEqual(wsRead, wsSet)

  // 10. Exports (wait for background joint CAD calculation before 3D mesh export)
  const waitCadIdle = async (timeoutMs = 45000) => {
    const start = Date.now()
    while (Date.now() - start < timeoutMs) {
      const state = await callTool('kartlab_inspect')
      if (!state.joints?.pending) return
      await new Promise((r) => setTimeout(r, 250))
    }
    throw new Error('Timed out waiting for CAD joints calculation to finish')
  }
  await waitCadIdle()

  const defaultReport = await callTool('kartlab_get_report', {})
  const authoredReport = await callTool('kartlab_get_report', { cutPlanningMode: 'authored' })
  assert.equal(defaultReport.cutPlanningMode, 'suggested')
  assert.equal(authoredReport.cutPlanningMode, 'authored')
  assert.equal(authoredReport.totalParts, defaultReport.totalParts)
  for (const [format, expectedSuffix] of [
    ['json', '.kart.json'],
    ['csv', '_otchet.csv'],
    ['txt', '_otchet.txt'],
    ['stl', '.stl'],
    ['glb', '.glb'],
  ]) {
    const [download, expRes] = await Promise.all([
      page.waitForEvent('download', { timeout: 30000 }),
      callTool('kartlab_export', format === 'txt' ? { format, cutPlanningMode: 'authored' } : { format }),
    ])
    assert.equal(expRes.ok, true)
    assert.equal(expRes.format, format)
    if (format === 'csv') assert.equal(expRes.cutPlanningMode, 'suggested')
    if (format === 'txt') assert.equal(expRes.cutPlanningMode, 'authored')
    assert.ok(expRes.filename.endsWith(expectedSuffix))
    assert.equal(download.suggestedFilename(), expRes.filename)
    const buf = await readFile(await download.path())
    assert.ok(buf.length > 0, `Empty download for ${format}`)
  }

  // Library definitions are shared, while overrides stay local to each instance.
  const captured = await callTool('kartlab_create_custom_object', {
    definition: { name: 'Из детали проекта' }, selection: { ids: [rod.id] }, preview: true,
  })
  assert.equal(captured.definition.parts.length, 1)
  const firstProject = await callTool('kartlab_create_project', { name: 'Шаблон · первый проект' })
  const profile = { id: 'rail', name: 'Труба', round: false, w: 30, h: 30, t: 2, color: 'accent', pts: [[0, 0, 0], [100, 0, 0]] }
  const definition = {
    name: 'Узел с кронштейном',
    parts: [profile],
    items: [{ id: 'bracket', name: 'Кронштейн', type: 'box', pos: [0, 0, 0], rot: [0, 0, 0], color: 'accent', params: { w: 30, d: 30, h: 30 } }],
    snapPoints: [{ id: 'mount', label: 'Крепление', pos: [0, 0, 0] }],
    paramDefs: [
      { key: 'offset', label: 'Смещение', kind: 'number', defaultValue: 20, min: 0, max: 100 },
      { key: 'wall', label: 'Стенка', kind: 'number', defaultValue: 2, min: 1, max: 5 },
      { key: 'bracket', label: 'Кронштейн', kind: 'toggle', defaultValue: 1, min: 0, max: 1 },
    ],
    bindings: [
      { id: 'mountY', paramKey: 'offset', targetKind: 'snapPoint', targetId: 'mount', targetProp: 'posY', mode: 'expr', expr: 'val * 2' },
      { id: 'wallT', paramKey: 'wall', targetKind: 'part', targetId: 'rail', targetProp: 'partT' },
      { id: 'visible', paramKey: 'bracket', targetKind: 'item', targetId: 'bracket', targetProp: 'visible' },
      { id: 'bracketY', paramKey: 'offset', targetKind: 'item', targetId: 'bracket', targetProp: 'posY' },
    ],
  }
  const previewTemplate = await callTool('kartlab_create_custom_object', { definition, preview: true })
  assert.equal(previewTemplate.saved, false)
  assert.deepEqual((await callTool('kartlab_list_custom_objects')).customObjects, [])
  const { definition: template } = await callTool('kartlab_create_custom_object', { definition })
  const customId = template.id
  await assert.rejects(callTool('kartlab_add_object', { type: 'custom' }), /customId/)
  const first = await callTool('kartlab_add_object', { type: 'custom', customId, params: { offset: 75, bracket: 0 } })
  const secondProject = await callTool('kartlab_create_project', { name: 'Шаблон · второй проект' })
  const second = await callTool('kartlab_add_object', { type: 'custom', customId, name: definition.name, pos: [0, 10, 0] })
  const catalog = await callTool('kartlab_get_catalog', { types: [customId], snapPoints: true })
  assert.equal(catalog.customObjects[0].customId, customId)
  assert.deepEqual(catalog.customObjects[0].snapPoints.find((s) => s.label === 'Крепление').offset, [0, 40, 0])
  assert.equal((await callTool('kartlab_get_custom_object', { id: customId })).usage.length, 2)

  const update = {
    id: customId, date: template.date,
    definition: {
      parts: [{ ...profile, pts: [[0, 0, 0], [220, 0, 0]] }],
      paramDefs: template.paramDefs.map((p) => p.key === 'offset' ? { ...p, defaultValue: 35 } : p),
    },
  }
  await callTool('kartlab_update_custom_object', update)
  await assert.rejects(callTool('kartlab_update_custom_object', update), /Шаблон изменился/)
  const currentObject = async (id) => (await callTool('kartlab_inspect')).objects.find((o) => o.id === id)
  let obj = await currentObject(second.id)
  assert.equal(obj.params.offset, 35)
  assert.deepEqual(obj.snapPoints.find((s) => s.label === 'Крепление').point, [0, 80, 0])
  assert.equal(obj.sizeMm[0], 250)
  assert.ok(obj.sizeMm[1] > 30)
  const project = await callTool('kartlab_get_project')
  assert.equal(project.id, secondProject.id)
  assert.equal(project.customDefs[0].id, customId)
  assert.deepEqual(project.objects[0].params, {})
  await callTool('kartlab_open_project', { id: firstProject.id })
  obj = await currentObject(first.id)
  assert.equal(obj.params.offset, 75)
  assert.equal(obj.sizeMm[0], 250)
  assert.equal(obj.sizeMm[1], 30)
  await callTool('kartlab_update_object', { id: first.id, params: { wall: 4 } })
  assert.equal((await currentObject(first.id)).params.wall, 4)
  const [customStep] = await Promise.all([
    page.waitForEvent('download', { timeout: 30000 }),
    callTool('kartlab_export', { format: 'step' }),
  ])
  const customStepText = await readFile(await customStep.path(), 'utf8')
  assert.equal(customStepText.match(/MANIFOLD_SOLID_BREP/g)?.length, 1)
  await callTool('kartlab_update_object', { id: first.id, inheritParams: ['offset'] })
  assert.equal((await currentObject(first.id)).params.offset, 35)

  // An independent tab receives library edits without changing its project.
  const secondTab = await context.newPage()
  await secondTab.goto(`${server.resolvedUrls.local[0]}?mcpPort=0#${secondProject.id}`)
  await secondTab.waitForSelector('.stage canvas')
  await secondTab.getByText('Узел с кронштейном', { exact: true }).first().click()
  const offsetField = secondTab.getByLabel('Смещение', { exact: true })
  assert.equal(await offsetField.inputValue(), '35')
  const { definition: currentTemplate } = await callTool('kartlab_get_custom_object', { id: customId })
  await callTool('kartlab_update_custom_object', {
    id: customId, date: currentTemplate.date,
    definition: { paramDefs: currentTemplate.paramDefs.map((p) => p.key === 'offset' ? { ...p, defaultValue: 42 } : p) },
  })
  await secondTab.waitForFunction(() => document.querySelector('input[aria-label="Смещение"]')?.value === '42')
  await secondTab.goto(`${server.resolvedUrls.local[0]}?mcpPort=0`)
  await secondTab.getByRole('button', { name: 'Конструктор объектов', exact: true }).first().click()
  await secondTab.getByRole('button', { name: 'Создать объект', exact: true }).click()
  await secondTab.getByLabel('Рабочая область 3D').waitFor()
  for (const [label, dx] of [['Изменить ширину панели деталей', 35], ['Изменить ширину панели свойств', -35]]) {
    const handle = secondTab.getByRole('separator', { name: label })
    const before = Number(await handle.getAttribute('aria-valuenow'))
    const box = await handle.boundingBox()
    await secondTab.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await secondTab.mouse.down()
    await secondTab.mouse.move(box.x + box.width / 2 + dx, box.y + box.height / 2)
    await secondTab.mouse.up()
    assert.ok(Number(await handle.getAttribute('aria-valuenow')) > before)
  }
  const addToTemplate = async (label, y, z) => {
    await secondTab.keyboard.press('o')
    const modal = secondTab.locator('.modal')
    await modal.getByRole('tab', { name: /^Объекты/ }).click()
    await modal.locator('.catalog-card').getByText(label, { exact: true }).click()
    await modal.getByRole('button', { name: 'Добавить в центр', exact: true }).click()
    const position = secondTab.locator('.inspector section').filter({ hasText: 'Позиция' }).first()
    for (const [axis, value] of [['Y', y], ['Z', z]]) {
      const field = position.getByLabel(axis, { exact: true })
      await field.fill(String(value))
      await field.press('Enter')
    }
  }
  await addToTemplate('Рычаги подвески', 0, 0)
  await addToTemplate('Колесо', 243, 50)
  await secondTab.locator('.tree-item', { hasText: 'Рычаги' }).first().click()
  await secondTab.getByRole('button', { name: 'Авто-связать рядом', exact: true }).click()
  await secondTab.keyboard.press('g')
  await secondTab.keyboard.press('x')
  await secondTab.keyboard.type('100')
  await secondTab.keyboard.press('Enter')

  await secondTab.getByRole('button', { name: 'Параметры шаблона', exact: true }).click()
  await secondTab.getByRole('button', { name: 'Поля привязки', exact: true }).click()
  await secondTab.getByTitle('Вывести «Позиция Y» в параметры шаблона').click()
  await secondTab.getByRole('button', { name: 'Проверить параметры', exact: true }).click()
  await secondTab.locator('.modal .catalog-preview canvas').waitFor()
  await secondTab.keyboard.press('Escape')
  await secondTab.getByRole('button', { name: 'Параметры шаблона', exact: true }).click()

  await secondTab.keyboard.press('b')
  const stage = await secondTab.getByLabel('Рабочая область 3D').boundingBox()
  for (const [x, y] of [[0.22, 0.7], [0.76, 0.7], [0.33, 0.38], [0.64, 0.33]]) {
    await secondTab.mouse.move(stage.x + x * stage.width, stage.y + y * stage.height)
    await secondTab.mouse.click(stage.x + x * stage.width, stage.y + y * stage.height)
  }
  await secondTab.getByLabel('Название пользовательского объекта').fill('Редактор шаблона')
  await secondTab.getByRole('button', { name: 'Сохранить шаблон' }).click()
  await secondTab.getByText('Шаблон обновлён во всех проектах', { exact: true }).waitFor()
  const editedTemplateId = new URL(secondTab.url()).hash.split('/')[1]
  const { definition: editedTemplate } = await callTool('kartlab_get_custom_object', { id: editedTemplateId })
  assert.equal(editedTemplate.parts[0].pts.length, 4)
  assert.ok(editedTemplate.links.some((link) => link.a.kind === 'object' && link.b.kind === 'object'))
  assert.ok(editedTemplate.items.every((item) => Math.abs(item.pos[0] - 100) < 1))
  assert.equal(editedTemplate.bindings[0].targetProp, 'posY')
  await secondTab.reload()
  assert.equal(await secondTab.getByRole('separator', { name: 'Изменить ширину панели деталей' }).getAttribute('aria-valuenow'),
    await secondTab.evaluate(() => localStorage.getItem('kartlab.panel.leftWidth')))
  await secondTab.getByTitle('Выйти из конструктора').click()
  await secondTab.getByRole('button', { name: 'Создать объект', exact: true }).click()
  await secondTab.getByRole('button', { name: 'Пример: Подвеска', exact: true }).click()
  await secondTab.getByLabel('Название пользовательского объекта').fill('Подвеска из конструктора')
  await secondTab.getByRole('button', { name: 'Сохранить шаблон' }).click()
  await secondTab.getByText('Шаблон обновлён во всех проектах', { exact: true }).waitFor()
  await secondTab.getByTitle('Выйти из конструктора').click()
  await secondTab.getByText('Подвеска из конструктора', { exact: true }).waitFor()
  await secondTab.goto(`${server.resolvedUrls.local[0]}?mcpPort=0#${secondProject.id}`)
  await secondTab.getByTitle('Добавить в раздел «Свои объекты»').click()
  await secondTab.getByText('Подвеска из конструктора', { exact: true }).first().click()
  await secondTab.getByRole('group', { name: 'Колесо и тормоз' }).waitFor()
  await secondTab.getByRole('button', { name: 'Добавить в центр', exact: true }).click()
  await secondTab.locator('.tree-item').filter({ hasText: 'Подвеска из конструктора' }).waitFor()
  await secondTab.close()
  await page.reload()
  await page.waitForSelector('.stage canvas')
  assert.equal((await currentObject(first.id)).params.wall, 4)
  assert.equal((await currentObject(first.id)).params.offset, 42)

  // A legacy label-only connection becomes stable on import. Renaming a
  // point changes its display name, not the physical link.
  const sink = await callTool('kartlab_add_object', { type: 'box', name: 'Проверка точки', pos: [0, 84, 0] })
  await callTool('kartlab_link_objects', {
    sourceId: first.id, targetId: sink.id, sourceNode: 'Крепление', targetNode: 'Центр', snap: false,
  })
  const stable = await callTool('kartlab_get_project')
  const link = stable.links.find((l) => l.a.id === first.id && l.b.id === sink.id)
  assert.equal(link.a.snapId, 'point:mount')
  assert.equal(link.a.node, 'Крепление')
  const legacy = { ...stable, name: 'Импорт старых привязок', links: [{ ...link, a: { ...link.a, snapId: undefined } }] }
  await page.goto(`${server.resolvedUrls.local[0]}?mcpPort=${MCP_PORT}`)
  await page.getByLabel('Импорт проекта из JSON').setInputFiles({
    name: 'legacy.kart.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(legacy)),
  })
  await page.waitForSelector('.stage canvas')
  const imported = await callTool('kartlab_get_project')
  assert.equal(imported.links[0].a.snapId, 'point:mount')
  // Simulate records already on disk before the upgrade, including Undo.
  await page.evaluate(async ({ id, links }) => {
    const db = await new Promise((resolve, reject) => {
      const open = indexedDB.open('kartlab')
      open.onsuccess = () => resolve(open.result)
      open.onerror = () => reject(open.error)
    })
    await new Promise((resolve, reject) => {
      const tx = db.transaction('projects', 'readwrite')
      const store = tx.objectStore('projects')
      const req = store.get(id)
      req.onsuccess = () => {
        const old = { ...req.result, links }
        store.put(old)
        localStorage.setItem('kartlab.history.' + id, JSON.stringify({ undo: [old], redo: [] }))
      }
      tx.oncomplete = resolve
      tx.onabort = () => reject(tx.error)
    })
    db.close()
  }, { id: imported.id, links: legacy.links })
  await page.reload()
  await page.waitForSelector('.stage canvas')
  assert.equal((await callTool('kartlab_get_project')).links[0].a.snapId, 'point:mount')
  assert.equal(await page.evaluate((id) =>
    JSON.parse(localStorage.getItem('kartlab.history.' + id)).undo[0].links[0].a.snapId, imported.id), 'point:mount')
  const { definition: beforeRename } = await callTool('kartlab_get_custom_object', { id: customId })
  await callTool('kartlab_update_custom_object', {
    id: customId, date: beforeRename.date,
    definition: { snapPoints: [{ ...beforeRename.snapPoints[0], label: 'Крепление переименовано' }] },
  })
  let info = await callTool('kartlab_inspect')
  assert.equal(info.objectLinks.links[0].a.node, 'Крепление переименовано')
  assert.deepEqual(info.objects.find((o) => o.id === first.id).snapPoints.find((s) => s.snapId === 'point:mount').point, [0, 84, 0])
  await callTool('kartlab_update_object', { id: first.id, pos: [100, 0, 0] })
  assert.deepEqual((await currentObject(sink.id)).pos, [100, 84, 0])

  // An unrelated new point with the original label must not revive the link,
  // even when an older MCP client resubmits that link without the optional ID.
  const { definition: beforeReplace } = await callTool('kartlab_get_custom_object', { id: customId })
  await callTool('kartlab_update_custom_object', {
    id: customId, date: beforeReplace.date,
    definition: {
      snapPoints: [{ id: 'replacement', label: 'Крепление', pos: [5, 0, 0] }],
      bindings: beforeReplace.bindings.filter((b) => b.targetId !== 'mount'),
    },
  })
  const afterReplace = await callTool('kartlab_get_project')
  await callTool('kartlab_apply_geometry', {
    projectId: afterReplace.id, date: afterReplace.date, updates: [], links: legacy.links,
  })
  assert.equal((await callTool('kartlab_get_project')).links[0].a.snapId, 'point:mount')
  info = await callTool('kartlab_inspect')
  assert.equal(info.objectLinks.links[0].a.unavailable, true)
  await callTool('kartlab_update_object', { id: first.id, pos: [200, 0, 0] })
  assert.deepEqual((await currentObject(sink.id)).pos, [100, 84, 0])
  // The wire response is for display, but both persisted target endpoints are numeric.
  await callTool('kartlab_create_project', { name: 'Зеркальные точки привязки' })
  const rail = await callTool('kartlab_add_line', {
    name: 'Парная балка', start: [0, 200, 0], end: [300, 200, 0], mirrorAxis: 1,
  })
  const block = await callTool('kartlab_add_object', {
    type: 'box', name: 'Парный блок', pos: [390, 260, 0], mirrorAxis: 1,
  })
  const checkPair = async () => {
    const { links } = await callTool('kartlab_get_project')
    assert.equal(links.length, 2)
    for (const [source, target] of [[block.id, rail.id], [block.twinId, rail.twinId]])
      assert.deepEqual(links.find(l => l.a.id === source).b, { kind: 'part', id: target, node: 1 })
  }
  const picked = await callTool('kartlab_link_objects', {
    sourceId: block.id, targetKind: 'part', targetId: rail.id, snap: false,
  })
  assert.equal(picked.target.node, 'Узел 2')
  await checkPair()
  await callTool('kartlab_unlink_objects', { all: true })

  // Drive the same operation through the inspector and an actual canvas hit.
  await page.getByTitle('Сверху', { exact: true }).click()
  await callTool('kartlab_set_workspace', { selection: [rail.id] })
  await page.getByTitle('Вписать модель · F').click()
  await callTool('kartlab_set_workspace', { selection: [block.id] })
  await page.getByRole('button', { name: 'Привязать без сдвига…' }).click()
  await page.getByLabel('Рабочая область 3D').click()
  await page.getByText(/Закреплено без сдвига: Парный блок/).waitFor()
  await checkPair()
  assert.deepEqual(errors, [])
  console.log('MCP tests passed (57 tools and a shared parametric library verified)')
} finally {
  await browser?.close()
  rl.close()
  if (!mcpProc.killed) mcpProc.kill()
  server.httpServer.close()
  if (stderrLogs.some((s) => s.includes('error'))) {
    console.error(stderrLogs.join(''))
  }
}
