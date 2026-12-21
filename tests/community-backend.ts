import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { test } from 'node:test'
import { db } from '../server/db.js'
import { allowMutation, jsonBody, type BodyRequest } from '../server/community/http.js'
import * as store from '../server/community/store.js'
import { commentBody, pageOf, publication } from '../server/community/validation.js'
import { spiderCartsArachnidV1 } from '../src/entities/project/repository/presets/spiderCartsArachnidV1.js'

const payload = {
  title: 'Arachnid',
  description: '# Сборка\n\n1. Рама',
  kind: 'buggy',
  localProjectId: spiderCartsArachnidV1.id,
  snapshot: spiderCartsArachnidV1,
}

test('publishes the shipped Arachnid model and excludes local state and unknown fields', () => {
  const validated = publication({
    ...payload,
    snapshot: { ...payload.snapshot, storageRevision: 'mine', star: true, localPrivateNotes: 'private', workspaceState: { assembly: '{"doneIds":["private-mark"]}' } },
  })
  assert.equal(validated.kind, 'buggy')
  assert.equal(validated.description, payload.description)
  assert.deepEqual(validated.snapshot.parts, payload.snapshot.parts)
  assert.equal(validated.snapshot.storageRevision, undefined)
  assert.equal(validated.snapshot.star, undefined)
  assert.equal(validated.snapshot.workspaceState, undefined)
  assert.equal(validated.snapshot.localPrivateNotes, undefined)
})

test('rejects invalid text, model shape, dangerous nested object keys, and unbounded depth', () => {
  assert.throws(() => publication({ ...payload, title: ' \n ' }), /Название/)
  assert.throws(() => publication({ ...payload, localProjectId: 'other' }), /модель KartLab/)
  assert.throws(() => publication({ ...payload, snapshot: { ...payload.snapshot, parts: [null] } }), /модель KartLab/)
  assert.throws(() => publication({
    ...payload,
    snapshot: { ...payload.snapshot, groups: JSON.parse('{"__proto__":"bad"}') as unknown },
  }), /модель KartLab/)
  let nested: unknown = {}
  for (let i = 0; i < 50; i++) nested = [nested]
  assert.throws(() => publication({ ...payload, snapshot: { ...payload.snapshot, groups: nested } }), /сложная/)
  assert.throws(() => pageOf('101'), /страницы/)
  assert.throws(() => commentBody({ body: 'x'.repeat(2001) }), /Комментарий/)
})

test('rejects cross-origin changes and bounds stream and platform-parsed JSON', async () => {
  const headers = { host: 'kartlab-gamma.vercel.app', origin: 'https://kartlab-gamma.vercel.app', 'content-type': 'application/json' }
  const check = (changed: Record<string, string>) => allowMutation({ headers: { ...headers, ...changed } } as BodyRequest)
  assert.doesNotThrow(() => check({}))
  assert.throws(() => check({ origin: 'https://not-kartlab.invalid' }), /отправлен с KartLab/)
  assert.throws(() => check({ 'sec-fetch-site': 'cross-site' }), /отправлен с KartLab/)
  assert.throws(() => check({ origin: '' }), /источник/)
  const parsed = { body: { value: 'hello' }, headers } as unknown as BodyRequest
  assert.deepEqual(await jsonBody(parsed, 50), parsed.body)
  await assert.rejects(() => jsonBody(parsed, 5), { status: 413 })
  const malformed = {
    headers,
    get body() { throw new SyntaxError('invalid JSON') },
  } as unknown as BodyRequest
  await assert.rejects(() => jsonBody(malformed, 50), { status: 400 })
  const stream = Object.assign(Readable.from([Buffer.from('{"x":'), Buffer.from('12345}')]), { headers }) as BodyRequest
  await assert.rejects(() => jsonBody(stream, 8), { status: 413 })
})

test('PostgreSQL: idempotent publish/like, owner permissions, quota, feeds and cascades', {
  skip: !process.env.TEST_DATABASE_URL && 'Set TEST_DATABASE_URL to a disposable migrated PostgreSQL instance',
}, async () => {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL!
  const client = db()
  const author = await client.user.create({ data: { name: 'Author', email: 'private-author@example.invalid' } })
  const reader = await client.user.create({ data: { name: 'Reader' } })
  try {
    const input = publication(payload)
    const result = await Promise.all([store.publishBuild(author.id, input), store.publishBuild(author.id, input)])
    const [first, second] = result.map(({ build }) => build)
    assert.equal(first.id, second.id)
    assert.equal(first.localProjectId, payload.localProjectId)

    const original = (await store.getBuild(first.id, 1, author.id)).build
    const expected = { owner: author.id, build: { id: first.id, updatedAt: original.updatedAt } }
    await assert.rejects(() => store.publishBuild(reader.id, { ...input, expected }), { status: 409 })
    await assert.rejects(() => store.publishBuild(author.id, { ...input, expected: { owner: author.id, build: null } }), { status: 409 })
    const writes = await Promise.allSettled(Array.from({ length: 2 }, () =>
      store.publishBuild(author.id, { ...input, expected, description: 'Проверенная инструкция' })))
    assert.equal(writes.filter(w => w.status === 'fulfilled').length, 1)
    assert.equal(writes.find(w => w.status === 'rejected')?.reason.status, 409)
    await assert.rejects(() => store.publishBuild(author.id, { ...input, expected }), { status: 409 })
    assert.equal((await store.getBuild(first.id, 1)).build.description, 'Проверенная инструкция')

    const publicFeed = await store.listBuilds('latest', 1)
    const published = publicFeed.builds.find((build) => build.id === first.id)!
    assert.equal(published.localProjectId, null)
    assert.deepEqual(published.author, { name: 'Author' })
    assert.equal('snapshot' in published, false)
    assert.equal('authorId' in published, false)
    assert.equal((await store.listBuilds('mine', 1, reader.id)).builds.length, 0)
    assert.equal((await store.listBuilds('mine', 1, author.id, payload.localProjectId)).builds[0]?.id, first.id)
    await assert.rejects(() => store.unpublishBuild(first.id, reader.id), { status: 404 })

    const likes = await Promise.all([
      store.setLike(first.id, reader.id, true),
      store.setLike(first.id, reader.id, true),
    ])
    assert.deepEqual(likes, [{ liked: true, likeCount: 1 }, { liked: true, likeCount: 1 }])
    const reactions = await store.listBuilds('top', 1, reader.id)
    const popular = reactions.builds.find((build) => build.id === first.id)
    assert.equal(popular?.liked, true)

    const { comment } = await store.addComment(first.id, reader.id, 'Вопрос по раме')
    const { build } = await store.getBuild(first.id, 1, author.id)
    assert.equal(build.snapshot.id, first.id)
    assert.equal(build.snapshot.name, first.title)
    assert.notEqual(build.snapshot.date, payload.snapshot.date)
    assert.equal(build.comments[0]?.id, comment.id)
    assert.equal(build.comments[0]?.canDelete, true)
    assert.equal((await store.getBuild(first.id, 1)).build.comments[0]?.canDelete, false)
    await store.deleteComment(first.id, comment.id, author.id)

    const quotaResults = await Promise.allSettled(Array.from({ length: 10 }, () => store.consumeAllowance(reader.id, 'comment')))
    assert.equal(quotaResults.filter((item) => item.status === 'fulfilled').length, 8)
    assert.equal(quotaResults.filter((item) => item.status === 'rejected' && item.reason.status === 429).length, 2)

    await store.addComment(first.id, reader.id, 'Отклик')
    await store.unpublishBuild(first.id, author.id)
    assert.equal(await client.buildComment.count({ where: { buildId: first.id } }), 0)
    assert.equal(await client.buildLike.count({ where: { buildId: first.id } }), 0)
    await assert.rejects(() => store.getBuild(first.id, 1), { code: 'P2025' })
  } finally {
    await client.user.deleteMany({ where: { id: { in: [author.id, reader.id] } } })
    await client.$disconnect()
  }
})
