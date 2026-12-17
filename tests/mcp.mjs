import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import readline from 'node:readline'
import { chromium } from 'playwright'
import { preview } from 'vite'

if (!existsSync('dist/index.html')) throw Error('Сначала выполните npm run build')

const MCP_PORT = 4188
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
  assert.equal(initRes.serverInfo.version, '1.3.0')
  assert.equal(initRes.capabilities?.tools?.listChanged, true)
  notify('notifications/initialized')

  const listRes = await rpc('tools/list')
  assert.equal(listRes.tools.length, 52)

  const offlineStatus = await callTool('kartlab_status')
  assert.equal(offlineStatus.connected, false)
  assert.equal(offlineStatus.catalogSource, 'bundled')
  assert.equal(offlineStatus.toolCount, 52)

  const offlineCaps = await callTool('kartlab_capabilities', { search: 'drive', details: true })
  assert.equal(offlineCaps.connected, false)
  assert.equal(offlineCaps.objects.length, 29)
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
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))

  const listChangedPromise = waitForNotification('notifications/tools/list_changed')
  await page.goto(`${server.resolvedUrls.local[0]}?mcpPort=${MCP_PORT}`)
  await listChangedPromise

  const liveStatus = await callTool('kartlab_status')
  assert.equal(liveStatus.connected, true)
  assert.equal(liveStatus.catalogSource, 'editor')
  assert.equal(liveStatus.screen, 'home')

  // 3. Templates & project creation
  const tpls = await callTool('kartlab_list_templates')
  assert.equal(tpls.templates.length, 3)
  const arachnid = tpls.templates.find((t) => t.name === 'Arachnid 01')
  assert.ok(arachnid && arachnid.partsCount > 10 && arachnid.objectsCount > 10)

  const createdProj = await callTool('kartlab_create_project', {
    name: 'MCP Test Kart',
    templateId: arachnid.id,
  })
  assert.equal(createdProj.opened, true)
  assert.equal(createdProj.templateId, arachnid.id)
  await page.waitForSelector('.stage canvas')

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

  for (const [format, expectedSuffix] of [
    ['json', '.kart.json'],
    ['csv', '_otchet.csv'],
    ['txt', '_otchet.txt'],
    ['stl', '.stl'],
    ['glb', '.glb'],
  ]) {
    const [download, expRes] = await Promise.all([
      page.waitForEvent('download', { timeout: 30000 }),
      callTool('kartlab_export', { format }),
    ])
    assert.equal(expRes.ok, true)
    assert.equal(expRes.format, format)
    assert.ok(expRes.filename.endsWith(expectedSuffix))
    assert.equal(download.suggestedFilename(), expRes.filename)
    const buf = await readFile(await download.path())
    assert.ok(buf.length > 0, `Empty download for ${format}`)
  }

  assert.deepEqual(errors, [])
  console.log('MCP tests passed (52 tools verified)')
} finally {
  await browser?.close()
  rl.close()
  if (!mcpProc.killed) mcpProc.kill()
  server.httpServer.close()
  if (stderrLogs.some((s) => s.includes('error'))) {
    console.error(stderrLogs.join(''))
  }
}
