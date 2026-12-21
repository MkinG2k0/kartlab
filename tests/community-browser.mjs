import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { preview } from 'vite'

const fixture = JSON.parse(await readFile(new URL('../docs/five-tubes.kart.json', import.meta.url), 'utf8'))
const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
const base = server.resolvedUrls.local[0] + '?mcpPort=0'
const description = '## Комплектующие\n\n| Деталь | Ссылка |\n| --- | --- |\n| Рама | [Магазин](https://example.com/parts) |\n\n![Чертёж](https://example.com/frame.png)\n\n<b>Не HTML</b>'
const createdAt = '2026-03-04T08:00:00.000Z'
const publicBuild = {
  id: 'public-fixture', author: { name: 'Автор' }, createdAt, updatedAt: createdAt,
  title: 'Публичный багги', kind: 'buggy', description, likeCount: 0, commentCount: 0,
  localProjectId: null, liked: false, isOwner: false, snapshot: fixture,
  comments: [], commentPage: 1, hasMoreComments: false,
}

let browser
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    // This workflow checks routes and local persistence, not the WebGL renderer.
    args: ['--disable-webgl'],
  })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  page.on('pageerror', (err) => errors.push(String(err)))
  page.setDefaultTimeout(35000)
  let currentUser = null
  let published = null
  let rejectNext = false
  const calls = []
  await page.route(/\/api\/auth(?:[/?]|$)/, async (route) => {
    const url = new URL(route.request().url())
    const action = url.searchParams.get('action')
    if (action === 'session') return route.fulfill({ json: { user: currentUser, providers: ['google', 'telegram'] } })
    if (action === 'logout') {
      currentUser = null
      return route.fulfill({ status: 204 })
    }
    return route.fulfill({ status: 418 })
  })
  await page.route(/\/api\/community(?:[/?]|$)/, async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const id = url.searchParams.get('id')
    const action = url.searchParams.get('action')
    const sort = url.searchParams.get('sort')
    const method = request.method()
    calls.push({ method, action, sort, id })
    const record = id === publicBuild.id ? publicBuild : published?.id === id ? published : null
    if (method === 'GET') {
      if (!id) {
        const { builds, page: resultPage, hasMore } = { builds: sort === 'mine' ? [published].filter(Boolean) : [publicBuild, published].filter(Boolean), page: 1, hasMore: false }
        return route.fulfill({ json: { builds, page: resultPage, hasMore } })
      }
      return route.fulfill(record
        ? { json: { build: { ...record, liked: Boolean(currentUser) && record.liked } } }
        : { status: 404, json: { error: 'not found' } })
    }
    if (!currentUser) return route.fulfill({ status: 401, json: { error: 'unauthenticated' } })
    if (!id && method === 'POST') {
      if (rejectNext) { rejectNext = false; return route.fulfill({ status: 503, json: { error: 'temporary' } }) }
      const input = request.postDataJSON()
      assert.equal(input.expected.owner, currentUser.id)
      assert.deepEqual(input.expected.build, published ? { id: published.id, updatedAt: published.updatedAt } : null)
      published = { ...publicBuild, ...input, id: 'owner-fixture', author: { name: currentUser.name },
        isOwner: true, comments: [], commentCount: 0, liked: false, likeCount: 0 }
      assert.equal(Object.hasOwn(input.snapshot, 'storageRevision'), false)
      assert.equal(Object.hasOwn(input.snapshot, 'star'), false)
      assert.equal(input.snapshot.parts.length, fixture.parts.length)
      return route.fulfill({ status: 201, json: { build: published } })
    }
    if (action === 'like' && record) {
      record.liked = request.postDataJSON().liked
      record.likeCount = Number(record.liked)
      return route.fulfill({ json: { liked: record.liked, likeCount: record.likeCount } })
    }
    if (action === 'comment' && record) {
      if (method === 'DELETE') {
        record.comments = []
        record.commentCount = 0
        return route.fulfill({ status: 204 })
      }
      const comment = { id: 'mock-comment', body: request.postDataJSON().body, author: { name: currentUser.name }, createdAt, canDelete: true }
      record.comments = [comment]
      record.commentCount = 1
      return route.fulfill({ status: 201, json: { comment } })
    }
    if (method === 'DELETE' && record === published) {
      published = null
      return route.fulfill({ status: 204 })
    }
    return route.fulfill({ status: 400, json: { error: 'unexpected request' } })
  })

  await page.goto(base)
  const login = page.getByRole('button', { name: 'Войти', exact: true })
  const communityNav = page.getByRole('button', { name: 'Сборки сообщества' })
  for (const width of [1440, 1024, 820, 740, 390, 320]) {
    await page.setViewportSize({ width, height: 900 })
    for (const locator of [login, communityNav]) {
      const box = await locator.boundingBox()
      assert.ok(box && box.x >= 0 && box.x + box.width <= width + 1, 'Visible navigation at ' + width)
    }
  }
  await login.click()
  const accountModal = page.getByRole('dialog', { name: 'Вход в KartLab' })
  for (const name of ['Google', 'Telegram']) {
    const link = accountModal.getByRole('link', { name: 'Войти через ' + name })
    assert.equal(new URL(await link.getAttribute('href'), base).searchParams.get('returnTo'), '/')
  }
  await page.keyboard.press('Escape')
  assert.equal(await login.evaluate(el => el === document.activeElement), true)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('button', { name: 'Сборки сообщества' }).click()
  await page.getByRole('heading', { name: 'Сборки, которые можно повторить' }).waitFor()
  await page.getByRole('link', { name: 'Войти через Google' }).waitFor()
  await page.getByRole('button', { name: 'Выбрать свой проект' }).click()
  const picker = page.getByRole('dialog', { name: 'Какую сборку подготовить?' })
  await picker.waitFor()
  await page.keyboard.press('Escape')
  const providerLink = await page.getByRole('link', { name: 'Войти через Telegram' }).getAttribute('href')
  assert.equal(new URL(providerLink, base).searchParams.get('returnTo'), '/#community')
  await Promise.all([
    page.waitForResponse((response) => new URL(response.url()).searchParams.get('sort') === 'top'),
    page.getByRole('button', { name: 'Топ по лайкам' }).click(),
  ])
  const card = page.getByRole('link', { name: 'Публичный багги О сборке' })
  await page.setViewportSize({ width: 360, height: 820 })
  await card.locator('.build-card-art').click()
  assert.ok(calls.some(({ sort }) => sort === 'top'))
  assert.equal(new URL(page.url()).hash, '#community/public-fixture')
  await page.waitForFunction(() => document.activeElement?.textContent === 'Публичный багги')
  await page.getByRole('heading', { name: 'Как повторить сборку' }).waitFor()
  await page.getByRole('table').waitFor()
  assert.equal(await page.getByRole('link', { name: 'Магазин' }).getAttribute('href'), 'https://example.com/parts')
  assert.equal(await page.locator('.build-markdown img, .build-markdown b').count(), 0)
  await page.getByRole('button', { name: /Комментарии 0/ }).click()
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'build-comments-title')
  assert.equal(new URL(page.url()).hash, '#community/public-fixture')
  const guestLike = page.getByRole('button', { name: 'Поставить лайк' })
  await guestLike.click()
  const likeDialog = page.getByRole('dialog', { name: 'Войдите, чтобы поставить лайк' })
  for (const name of ['Google', 'Telegram']) {
    const link = likeDialog.getByRole('link', { name: 'Войти через ' + name })
    assert.equal(new URL(await link.getAttribute('href'), base).searchParams.get('returnTo'), '/#community/public-fixture')
  }
  await page.keyboard.press('Escape')
  assert.equal(await guestLike.evaluate((el) => el === document.activeElement), true)
  assert.ok(calls.every(({ action }) => action !== 'like'))
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true)
  await page.setViewportSize({ width: 1440, height: 900 })

  currentUser = { id: 'test-owner', name: 'Тестовый владелец' }
  await page.reload()
  await page.getByRole('button', { name: 'Поставить лайк' }).click()
  await page.getByRole('button', { name: 'Убрать лайк' }).click()
  await page.getByRole('button', { name: 'Поставить лайк' }).waitFor()
  await page.getByRole('button', { name: /Комментарии 0/ }).click()
  const commentBox = page.getByLabel('Ваш комментарий')
  assert.equal(await commentBox.evaluate((el) => el === document.activeElement), true)
  await commentBox.fill('Отлично получилось!')
  await page.getByRole('button', { name: 'Отправить' }).click()
  await page.getByText('Отлично получилось!', { exact: true }).waitFor()
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Удалить комментарий' }).click()
  await page.getByText('Комментариев пока нет.').waitFor()

  currentUser = null
  await page.reload()
  await page.getByRole('button', { name: 'Открыть копию в редакторе' }).click()
  await page.getByLabel('Рабочая область 3D').waitFor()
  assert.notEqual(new URL(page.url()).hash, '#public-fixture')
  await page.getByRole('button', { name: 'Опубликовать сборку' }).click()
  await page.getByRole('heading', { name: 'Публикация сборки' }).waitFor()
  const source = page.getByLabel('Описание в Markdown')
  await source.fill('Гостевой черновик')
  await source.press('Control+a')
  await source.press('Control+b')
  assert.equal(await source.inputValue(), '**Гостевой черновик**')
  await source.press('Control+End')
  await page.getByRole('button', { name: 'Таблица деталей' }).click()
  assert.match(await source.inputValue(), /Где купить/)
  await page.getByRole('button', { name: 'Вставить ссылку (Ctrl+K)' }).click()
  await page.getByLabel('Текст ссылки', { exact: true }).fill('Втулка')
  await page.getByLabel('Адрес ссылки', { exact: true }).fill('https://example.com/part')
  await page.getByRole('button', { name: 'Вставить', exact: true }).click()
  const guestText = await source.inputValue()
  assert.match(guestText, /\[Втулка\]/)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Рядом' }).click()
  await page.getByRole('region', { name: 'Предпросмотр описания' }).getByRole('link', { name: 'Втулка' }).waitFor()
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  assert.ok((await source.boundingBox()).width > 280, 'Mobile split panes stack')
  await page.getByRole('button', { name: 'Редактор', exact: true }).click()
  const publishPath = new URL(page.url()).hash
  const guestLinks = page.locator('form').getByRole('link', { name: 'Войти через Google' })
  assert.equal(new URL(await guestLinks.getAttribute('href'), base).searchParams.get('returnTo'), '/' + publishPath)
  await page.reload()
  assert.equal(await source.inputValue(), guestText)
  currentUser = { id: 'test-owner', name: 'Тестовый владелец' }
  await page.reload()
  await page.getByRole('button', { name: 'Взять текст черновика' }).click()
  assert.equal(await source.inputValue(), guestText)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByLabel('Название', { exact: true }).fill('Багги на тест')
  await page.getByLabel('Описание в Markdown').fill(description)
  await page.getByRole('button', { name: 'Предпросмотр' }).click()
  await page.getByRole('table').waitFor()
  assert.equal(await page.getByRole('button', { name: 'Опубликовать сборку' }).isDisabled(), true)
  await page.getByRole('checkbox', { name: /общедоступны/ }).check()
  rejectNext = true
  await page.getByRole('button', { name: 'Опубликовать сборку' }).click()
  await page.getByRole('alert').getByRole('button', { name: 'Перезагрузить данные' }).waitFor()
  await page.getByRole('button', { name: 'Редактор', exact: true }).click()
  assert.equal(await source.inputValue(), description)
  await page.getByRole('button', { name: 'Опубликовать сборку' }).click()
  await page.getByRole('heading', { name: 'Багги на тест', exact: true }).waitFor()
  await page.getByText('Сборка опубликована.', { exact: false }).waitFor()
  await page.getByRole('button', { name: 'Изменить публикацию' }).click()
  await page.getByRole('heading', { name: 'Публикация сборки' }).waitFor()
  assert.equal(await page.getByLabel('Название', { exact: true }).inputValue(), 'Багги на тест')
  await source.fill('Личный черновик автора')
  currentUser = { id: 'other-owner', name: 'Другой владелец' }
  const old = published
  published = null
  await page.reload()
  assert.equal(await source.inputValue(), '')
  published = { ...old, description: 'Версия из другой вкладки', updatedAt: '2026-03-05T08:00:00.000Z' }
  currentUser = { id: 'test-owner', name: 'Тестовый владелец' }
  await page.reload()
  await page.getByRole('button', { name: 'Оставить опубликованную версию' }).click()
  assert.equal(await source.inputValue(), published.description)
  await page.getByLabel('Название', { exact: true }).fill('Новая версия багги')
  await page.getByRole('checkbox', { name: /общедоступны/ }).check()
  await page.getByRole('button', { name: 'Обновить публикацию' }).click()
  await page.getByRole('heading', { name: 'Новая версия багги', exact: true }).waitFor()
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Снять с публикации' }).click()
  await page.getByRole('heading', { name: 'Сборки, которые можно повторить' }).waitFor()
  assert.equal(published, null)
  await page.getByRole('button', { name: 'Выйти' }).click()
  await page.getByRole('link', { name: 'Войти через Google' }).waitFor()

  await page.unroute(/\/api\/auth(?:[/?]|$)/)
  await page.unroute(/\/api\/community(?:[/?]|$)/)
  await page.reload()
  await page.getByText(/Сервис сообщества сейчас недоступен/).waitFor()
  await page.getByRole('button', { name: 'Мои проекты' }).click()
  await page.getByRole('heading', { name: 'Мои проекты' }).waitFor()
  await page.getByRole('heading', { name: 'Публичный багги · копия' }).waitFor()
  assert.deepEqual(errors, [])
  console.log('Community browser OK: public browsing, UI auth links/logout, safe Markdown, like/comment, local clone, publish/update/unpublish, mobile layout and offline fallback')
} finally {
  await browser?.close()
  await new Promise((resolve) => server.httpServer.close(resolve))
}
