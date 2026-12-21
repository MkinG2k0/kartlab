import assert from 'node:assert/strict'
import { spawn, type ChildProcess } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright'
import { db } from '../server/db.js'

const testDatabase = process.env.KARTLAB_TEST_DATABASE_URL
const endpoint = testDatabase ? new URL(testDatabase) : undefined
assert(endpoint?.protocol === 'postgresql:' && endpoint.hostname === '127.0.0.1',
  'Run with an isolated, loopback-only KARTLAB_TEST_DATABASE_URL; never use production.')
assert(!process.env.DATABASE_URL || process.env.DATABASE_URL === testDatabase,
  'DATABASE_URL must not point at another database during this test.')
process.env.DATABASE_URL = testDatabase

async function reservePort() {
  const server = createServer().listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  assert(address && typeof address !== 'string')
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
  return address.port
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
  const port = await reservePort()
  const origin = 'http://127.0.0.1:' + port
  const url = origin + '/?mcpPort=0'
  let child: ChildProcess | undefined
  let browser: Browser | undefined
  const logs: string[] = []
  const pageErrors: string[] = []
  try {
    child = spawn(process.execPath, ['--import', 'tsx', 'scripts/community-dev.mts'], {
      env: { ...process.env, PORT: String(port), KARTLAB_ORIGIN: origin },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    for (const stream of [child.stdout, child.stderr]) {
      stream?.on('data', chunk => logs.push(String(chunk)))
    }
    await eventually(async () => fetch(origin + '/api/auth?action=session')
      .then(reply => reply.ok, () => false), 'KartLab dev server did not start')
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
    await pageA.getByLabel('Импорт проекта из JSON').setInputFiles({
      name: 'guest.kart.json', mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ ...original, name: 'Гостевой исходник' })),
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
    const editorUrl = pageA.url()
    const unauthorizedRead = await fetch(origin + '/api/profile/projects?id=' + created.id)
    assert.equal(unauthorizedRead.status, 401)

    await authenticate(ctxSecond, origin, secondSession.token)
    await pageSecond.goto(url, { waitUntil: 'domcontentloaded' })
    await card(pageSecond, 'Проект из профиля').waitFor()
    assert.equal(await pageSecond.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    await card(pageSecond, 'Проект из профиля').locator('.card-body').click()
    await pageSecond.getByTitle('Переименовать проект').waitFor()
    console.log('Fresh mobile session: private profile project loaded and opened from PostgreSQL')

    await renameInEditor(pageA, 'Версия первого устройства')
    const advanced = await waitForCloud(userA.id, 'Версия первого устройства')
    assert(advanced.revision > created.revision)
    await renameInEditor(pageSecond, 'Правки второго устройства')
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
    await pageA.goto(editorUrl, { waitUntil: 'domcontentloaded' })
    await scope(pageA, 'В профиле').waitFor()
    await assertAbsent(pageA, 'Гостевой исходник')
    await assertAbsent(pageA, 'Правка без сети')
    await assertAbsent(pageA, 'Правки второго устройства (конфликтная копия)')
    const isolatedRead = await ctxA.request.get(origin + '/api/profile/projects?id=' + copied.id)
    assert.equal(isolatedRead.status(), 404)
    const community = await ctxA.request.get(origin + '/api/community?sort=latest')
    assert.equal((await community.json()).builds.length, 0)
    assert.deepEqual(pageErrors, [])
  } catch (error) {
    console.error(logs.join('').slice(-6000))
    throw error
  } finally {
    await browser?.close()
    if (child && child.exitCode === null) {
      child.kill()
      await once(child, 'exit').catch(() => undefined)
    }
    await db().$disconnect()
  }
})
