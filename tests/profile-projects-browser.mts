import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright'
import { preview } from 'vite'
import community from '../api/community.js'
import projects from '../api/profile/projects.js'
import { authRequest } from '../server/auth/http.js'
import { db } from '../server/db.js'

const testDatabase = process.env.KARTLAB_TEST_DATABASE_URL
const endpoint = testDatabase ? new URL(testDatabase) : undefined
assert(endpoint?.protocol === 'postgresql:' && endpoint.hostname === '127.0.0.1',
  'Run with an isolated, loopback-only KARTLAB_TEST_DATABASE_URL; never use production.')
assert(!process.env.DATABASE_URL || process.env.DATABASE_URL === testDatabase,
  'DATABASE_URL must not point at another database during this test.')
process.env.DATABASE_URL = testDatabase

async function startTestServer() {
  // Exercise the production frontend bundle, but route real API handlers to an
  // isolated database. No watch process, hosted endpoint or test-only app route.
  const instance = await preview({
    build: { outDir: process.env.KARTLAB_TEST_DIST_DIR ?? 'dist' },
    preview: { host: '127.0.0.1', port: 0, open: false },
    plugins: [{
      name: 'local-profile-test-api',
      configurePreviewServer(server) {
        server.middlewares.use((req, res, next) => {
          const path = new URL(req.url ?? '/', 'http://127.0.0.1').pathname
          const handler = path === '/api/auth' ? authRequest
            : path === '/api/profile/projects' ? projects
              : path === '/api/community' ? community : undefined
          if (!handler) return next()
          void Promise.resolve(handler(req, res)).catch(() => {
            if (!res.headersSent) res.writeHead(500).end()
            else res.destroy()
          })
        })
      },
    }],
  })
  const address = instance.httpServer.address()
  assert(address && typeof address !== 'string')
  const origin = 'http://127.0.0.1:' + address.port
  process.env.KARTLAB_ORIGIN = origin
  return { instance, origin }
}

async function eventually<T>(probe: () => T | false | Promise<T | false>, message: string, timeout = 15_000): Promise<T> {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    const value = await probe()
    if (value) return value
    await wait(120)
  }
  throw new Error(message)
}

async function seedSession(ownerId?: string) {
  const id = ownerId ?? (await db().user.create({ data: { name: 'Профиль ' + randomBytes(5).toString('hex') } })).id
  const token = randomBytes(32).toString('base64url')
  await db().authSession.create({
    data: { userId: id, tokenHash: createHash('sha256').update(token).digest('hex'),
      expiresAt: new Date(Date.now() + 1800_000) },
  })
  return { id, token }
}

async function authenticate(ctx: BrowserContext, origin: string, token: string) {
  await ctx.addCookies([{ name: 'kartlab_session', value: token, url: origin,
    httpOnly: true, secure: false, sameSite: 'Lax' }])
}

const byName = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const card = (page: Page, name: string) => page.locator('article').filter({
  has: page.getByRole('heading', { name, exact: true }),
})
const scope = (page: Page, name: string) => page.getByRole('group', {
  name: 'Где хранить проекты',
}).getByRole('button', { name, exact: true })
const assertAbsent = async (page: Page, name: string) => assert.equal(await card(page, name).count(), 0, name)

async function createProject(page: Page, name: string) {
  await byName(page, 'Создать карт').click()
  const dialog = page.getByRole('dialog', { name: 'Новый карт' })
  await dialog.getByRole('textbox').fill(name)
  await dialog.getByRole('button', { name: 'Создать', exact: true }).click()
  await page.getByTitle('Переименовать проект').waitFor()
}

async function renameInEditor(page: Page, name: string) {
  await page.getByTitle('Переименовать проект').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill(name)
  await dialog.getByRole('button', { name: 'Сохранить', exact: true }).click()
  await eventually(async () => (await page.getByTitle('Переименовать проект').innerText()) === name,
    'Edited project name not shown')
}

async function goHome(page: Page) {
  await page.getByTitle('К проектам').click()
  await byName(page, 'Создать карт').waitFor()
}

async function waitForCloud(ownerId: string, name: string) {
  return eventually(async () => {
    const projects = await db().profileProject.findMany({ where: { ownerId, deletedAt: null } })
    return projects.find(row => (row.snapshot as { project?: { name?: string } })?.project?.name === name) || false
  }, 'Cloud did not save: ' + name)
}

test('KartLab private projects: registered and guest workspaces, multi-device recovery, ownership', { timeout: 240_000 }, async () => {
  const userA = await seedSession()
  const secondSession = await seedSession(userA.id)
  const userB = await seedSession()
  const { instance, origin } = await startTestServer()
  const url = origin + '/?mcpPort=0'
  let browser: Browser | undefined
  const pageErrors: string[] = []
  try {
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined,
      args: ['--disable-webgl'] })
    const ctxA = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const ctxSecond = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const pageA = await ctxA.newPage()
    const pageSecond = await ctxSecond.newPage()
    for (const page of [pageA, pageSecond]) {
      page.setDefaultTimeout(40_000)
      page.on('pageerror', err => pageErrors.push(String(err)))
    }

    await pageA.goto(url, { waitUntil: 'domcontentloaded' })
    const original = JSON.parse(await readFile('docs/five-tubes.kart.json', 'utf8'))
    const template = { id: 'private-template', name: 'Шаблон гостевого карта', date: 1, defaultColor: '#ffbe18',
      items: [], parts: original.parts.slice(0, 1), paramDefs: [], bindings: [], snapPoints: [] }
    const custom = { id: 'private-object', name: 'Деталь', category: 'custom', type: 'custom', customId: template.id,
      pos: [0, 0, 0], rot: [0, 0, 0], color: '#ffbe18', params: {} }
    await pageA.getByLabel('Импорт проекта из JSON').setInputFiles({
      name: 'guest.kart.json', mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ ...original, objects: [...(original.objects ?? []), custom], customDefs: [template], name: 'Гостевой исходник' })),
    })
    await pageA.getByTitle('Переименовать проект').waitFor()
    await goHome(pageA)
    await card(pageA, 'Гостевой исходник').waitFor()
    assert.equal(await db().profileProject.count({ where: { ownerId: userA.id } }), 0)
    console.log('Guest: actual CAD imported locally, nothing stored in PostgreSQL')

    await authenticate(ctxA, origin, userA.token)
    await pageA.goto(url, { waitUntil: 'domcontentloaded' })
    await scope(pageA, 'В профиле').waitFor()
    await assertAbsent(pageA, 'Гостевой исходник')
    await scope(pageA, 'Локально').click()
    await card(pageA, 'Гостевой исходник').getByTitle('Меню проекта').click()
    await byName(pageA, 'Сохранить копию в профиле').click()
    await pageA.getByRole('dialog', { name: 'Сохранить копию?' })
      .getByRole('button', { name: 'Сохранить копию', exact: true }).click()
    const copied = await waitForCloud(userA.id, 'Гостевой исходник')
    assert.deepEqual((copied.snapshot as { project: { parts: unknown[] } }).project.parts, original.parts)
    await scope(pageA, 'Локально').click()
    await card(pageA, 'Гостевой исходник').waitFor()
    await createProject(pageA, 'Локальный проект в аккаунте')
    await goHome(pageA)
    await card(pageA, 'Локальный проект в аккаунте').waitFor()
    assert.equal(await db().profileProject.count({ where: { ownerId: userA.id, deletedAt: null } }), 1)
    console.log('Explicit copy: original CAD elements in PostgreSQL; signed-in local option keeps new projects off server')

    await scope(pageA, 'В профиле').click()
    await createProject(pageA, 'Проект из профиля')
    const created = await waitForCloud(userA.id, 'Проект из профиля')
    const unauthorizedRead = await fetch(origin + '/api/profile/projects?id=' + created.id)
    assert.equal(unauthorizedRead.status, 401)

    await authenticate(ctxSecond, origin, secondSession.token)
    await pageSecond.goto(url, { waitUntil: 'domcontentloaded' })
    await card(pageSecond, 'Проект из профиля').waitFor()
    assert.equal(await pageSecond.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    await card(pageSecond, 'Проект из профиля').locator('.card-body').click()
    await pageSecond.locator('.profile-save-status').getByText('Сохранено в профиле').waitFor()
    console.log('Fresh mobile session: private profile project loaded and opened from PostgreSQL')
    // The existing title/rename control is desktop-only; use the same second
    // session at desktop width for conflict edits, without reloading its model.
    await pageSecond.setViewportSize({ width: 1440, height: 900 })
    await pageSecond.getByTitle('Переименовать проект').waitFor()

    // Freeze the second device at the revision it actually opened, even if a
    // headless window focus change would normally trigger a refresh.
    await ctxSecond.setOffline(true)
    await renameInEditor(pageA, 'Версия первого устройства')
    const advanced = await waitForCloud(userA.id, 'Версия первого устройства')
    assert(advanced.revision > created.revision)
    await renameInEditor(pageSecond, 'Правки второго устройства')
    await ctxSecond.setOffline(false)
    await pageSecond.getByText(/конфликт|другом устройстве/i).first().waitFor()
    assert.equal((await waitForCloud(userA.id, 'Версия первого устройства')).revision, advanced.revision)
    await goHome(pageSecond)
    await byName(pageSecond, 'Сохранить мою версию').click()
    const confirmRecovery = byName(pageSecond, 'Подтвердить')
    await confirmRecovery.click()
    await eventually(async () => {
      const rows = await db().profileProject.findMany({ where: { ownerId: userA.id, deletedAt: null } })
      return rows.some(row => row.id !== created.id &&
        (row.snapshot as { project?: { name?: string } })?.project?.name?.startsWith('Правки второго устройства'))
    }, 'The conflicting edits were not saved as a separate cloud copy')
    console.log('Version conflict: remote version and separate recovered copy both saved')

    await ctxA.setOffline(true)
    await renameInEditor(pageA, 'Правка без сети')
    await pageA.getByText(/нет связи|ожидает синхронизации|ошибка синхронизации/i).first().waitFor()
    assert.equal((await waitForCloud(userA.id, 'Версия первого устройства')).revision, advanced.revision)
    await ctxA.setOffline(false)
    await waitForCloud(userA.id, 'Правка без сети')
    await goHome(pageA)
    await card(pageA, 'Правка без сети').getByTitle('Меню проекта').click()
    await byName(pageA, 'Удалить').click()
    await pageA.getByRole('dialog').getByRole('button', { name: 'Удалить', exact: true }).click()
    await eventually(async () => (await db().profileProject.findUnique({
      where: { ownerId_id: { ownerId: userA.id, id: created.id } },
    }))?.deletedAt || false, 'Cloud delete did not persist')
    await assertAbsent(pageA, 'Правка без сети')
    console.log('Offline rename: local queue resumed automatically; cloud delete persisted')

    const auth = await ctxA.request.get(origin + '/api/auth?action=session')
    const user = (await auth.json()).user
    await pageA.getByRole('button', { name: 'Аккаунт: ' + user.name, exact: true }).click()
    await byName(pageA, 'Выйти').click()
    await byName(pageA, 'Войти').waitFor()
    await card(pageA, 'Гостевой исходник').waitFor()
    const revoked = await db().authSession.findUnique({
      where: { tokenHash: createHash('sha256').update(userA.token).digest('hex') },
    })
    assert.equal(revoked, null)
    await authenticate(ctxA, origin, userB.token)
    await pageA.goto(url + '&account-check=1#' + copied.id, { waitUntil: 'domcontentloaded' })
    await scope(pageA, 'В профиле').waitFor()
    await assertAbsent(pageA, 'Гостевой исходник')
    await assertAbsent(pageA, 'Правка без сети')
    await assertAbsent(pageA, 'Правки второго устройства (конфликтная копия)')
    // The second account shares device A's *local* definition ID. A private editor URL
    // must not open that local definition instead of the inaccessible private one.
    const builderUrl = origin + '/?mcpPort=0#profile-object/' + copied.id + '/' + template.id
    await pageA.goto(builderUrl, { waitUntil: 'domcontentloaded' })
    await scope(pageA, 'В профиле').waitFor()
    assert.equal(await pageA.getByLabel('Название пользовательского объекта').count(), 0)
    await pageSecond.goto(builderUrl, { waitUntil: 'domcontentloaded' })
    const privateName = pageSecond.getByLabel('Название пользовательского объекта')
    await privateName.waitFor()
    assert.equal(await privateName.inputValue(), template.name)
    await privateName.fill('Приватная версия шаблона')
    await byName(pageSecond, 'Сохранить шаблон').click()
    await eventually(async () => {
      const row = await db().profileProject.findUnique({ where: { ownerId_id: { ownerId: userA.id, id: copied.id } } })
      return (row?.snapshot as { customObjects?: { name: string }[] })?.customObjects?.[0]?.name === 'Приватная версия шаблона'
    }, 'Private custom definition failed to persist')
    await pageSecond.reload({ waitUntil: 'domcontentloaded' })
    await privateName.waitFor()
    assert.equal(await privateName.inputValue(), 'Приватная версия шаблона')
    console.log('Private project dependency: custom geometry edited on another device and restored on reload')
    const isolatedRead = await ctxA.request.get(origin + '/api/profile/projects?id=' + copied.id)
    assert.equal(isolatedRead.status(), 404)
    const community = await ctxA.request.get(origin + '/api/community?sort=latest')
    assert.equal((await community.json()).builds.length, 0)

    // Static frontend remains reachable while authentication/backend is unavailable.
    // A cold load must not trust the old owner's browser cache as authentication.
    await ctxA.clearCookies()
    let interrupted = false
    await ctxA.route('**/api/auth?*', route => { interrupted = true; return route.abort('failed') })
    await pageA.goto(url + '&guest-check=1', { waitUntil: 'domcontentloaded' })
    await card(pageA, 'Локальный проект в аккаунте').waitFor()
    await assertAbsent(pageA, 'Правки второго устройства (конфликтная копия)')
    assert.equal(await scope(pageA, 'В профиле').count(), 0)
    assert.equal(interrupted, true)
    console.log('Cold guest reload: local editor works without the auth API; profile cache is not displayed')
    assert.deepEqual(pageErrors, [])
  } finally {
    await browser?.close()
    await new Promise<void>(resolve => instance.httpServer.close(() => resolve()))
    await db().$disconnect()
  }
})
