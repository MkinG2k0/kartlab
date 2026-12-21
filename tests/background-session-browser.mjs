import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'

const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
const endpoint = server.resolvedUrls.local[0] + '?mcpPort=0'
const makeHold = () => Promise.withResolvers()
let session = makeHold(), profiles = makeHold()
let browser
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--disable-webgl'] })
  const page = await browser.newPage({ viewport: { width: 1360, height: 900 } })
  page.setDefaultTimeout(30_000)
  const errors = []
  page.on('pageerror', error => errors.push(String(error)))
  let profileFetches = 0
  let profileWrites = 0
  await page.route(/\/api\/auth(?:[/?]|$)/, async (route) => {
    const user = await session.promise
    await route.fulfill({ json: { user, providers: ['google', 'telegram'] } }).catch(() => {})
  })
  await page.route(/\/api\/profile\/projects(?:[/?]|$)/, async (route) => {
    if (route.request().method() !== 'GET') profileWrites++
    profileFetches++
    const data = await profiles.promise
    await route.fulfill({ json: data }).catch(() => {})
  })
  const create = page.getByRole('button', { name: 'Создать карт', exact: true })
  const scope = name => page.getByRole('group', { name: 'Где хранить проекты' }).getByRole('button', { name, exact: true })

  await page.goto(endpoint)
  await create.waitFor()
  assert.equal(await page.getByText('Проверяем вход в профиль…', { exact: true }).count(), 0)
  assert.equal(profileFetches, 0, 'unverified browser does not request private projects')
  await create.click()
  const dialog = page.getByRole('dialog', { name: 'Новый карт' })
  await dialog.getByRole('textbox').fill('Локальный до проверки входа')
  await dialog.getByRole('button', { name: 'Создать', exact: true }).click()
  await page.getByTitle('Переименовать проект').waitFor()
  const localUrl = page.url()
  assert.equal(profileWrites, 0)

  const readyA = page.waitForRequest(/\/api\/profile\/projects/)
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  session.resolve({ id: 'bg-owner-a', name: 'Водитель A' })
  await readyA
  assert.equal(page.url(), localUrl, 'session resolution must not navigate away from local CAD')
  await page.getByTitle('Переименовать проект').waitFor()
  await page.getByTitle('К проектам').click()
  await create.waitFor()
  await scope('В профиле').waitFor()
  await page.getByText('Загрузка профиля…', { exact: true }).waitFor()
  assert.equal(profileWrites, 0)
  const id = '7013ac3a-6c8c-498d-bc55-b11daafb3ff9'
  profiles.resolve({
    ownerId: 'bg-owner-a', nextCursor: null,
    projects: [{ id, revision: 1, updatedAt: new Date().toISOString(), snapshot: {
      project: { id, name: 'Приватный проект A', parts: [], groups: {}, date: Date.now() }, customObjects: [],
    } }],
  })
  await page.getByRole('heading', { name: 'Приватный проект A', exact: true }).waitFor()

  session = makeHold()
  profiles = makeHold()
  await page.evaluate(() => window.dispatchEvent(new Event('kartlab-session-changed')))
  await create.waitFor()
  await page.getByRole('heading', { name: 'Локальный до проверки входа', exact: true }).waitFor()
  assert.equal(await page.getByRole('heading', { name: 'Приватный проект A', exact: true }).count(), 0)
  assert.equal(await page.getByText('Проверяем вход в профиль…', { exact: true }).count(), 0)

  session.resolve({ id: 'bg-owner-b', name: 'Водитель B' })
  profiles.resolve({ ownerId: 'bg-owner-b', projects: [], nextCursor: null })
  await scope('В профиле').waitFor()
  await page.getByText('Сохранено в профиле', { exact: true }).waitFor()
  assert.equal(await page.getByRole('heading', { name: 'Приватный проект A', exact: true }).count(), 0)
  assert.equal(profileWrites, 0)
  assert.deepEqual(errors, [])
  console.log('Home and local creation work before session; profiles load inline and stay isolated across accounts')
} finally {
  session.resolve(null)
  profiles.resolve({ ownerId: '', projects: [] })
  await browser?.close()
  await new Promise(resolve => server.httpServer.close(resolve))
}
