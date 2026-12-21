import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { test } from 'node:test'
import projects from '../api/profile/projects.js'
import { issueSession } from '../server/auth/session.js'
import { db } from '../server/db.js'
import { MAX_ACCOUNT_BYTES } from '../server/profile/store.js'
import { MAX_PROFILE_BYTES, saveInput } from '../server/profile/validation.js'
import { spiderCartsArachnidV1 } from '../src/entities/project/repository/presets/spiderCartsArachnidV1.js'

const projectId = spiderCartsArachnidV1.id
const snapshot = {
  project: { ...spiderCartsArachnidV1, star: true, storageRevision: 'not-for-server', workspaceState: { assembly: '{"doneIds":["private-mark"]}' } },
  customObjects: [],
  thumbnail: 'data:image/png;base64,AAAA',
}

test('repository validates native private snapshots, keeps metadata and rejects unsafe shape', () => {
  const write = { ownerId: 'owner', revision: 0, snapshot }
  const input = saveInput('owner', projectId, write)
  assert.deepEqual(input.snapshot.project,
    Object.fromEntries(Object.entries(snapshot.project).filter(([key]) => key !== 'storageRevision')))
  assert.equal(input.snapshot.thumbnail, snapshot.thumbnail)
  assert.throws(() => saveInput('other', projectId, write), { status: 409 })
  assert.throws(() => saveInput('owner', 'different-id', write), { status: 400 })
  assert.throws(() => saveInput('owner', projectId, { ...write, revision: -1 }), { status: 400 })
  assert.throws(() => saveInput('owner', projectId, {
    ...write, snapshot: { ...snapshot, thumbnail: 'data:image/svg+xml;base64,AAAA' },
  }), { status: 400 })
  assert.throws(() => saveInput('owner', projectId, {
    ...write, snapshot: { ...snapshot, project: { ...snapshot.project, groups: JSON.parse('{"__proto__":"bad"}') } },
  }), { status: 400 })
  assert.throws(() => saveInput('owner', projectId, {
    ...write, snapshot: { ...snapshot, project: { ...snapshot.project, workspaceState: { unrelated: '{}' } } },
  }), { status: 400 })
})

test('PostgreSQL HTTP: private snapshots, CAS, retry, pagination, delete and separation from publication', {
  skip: !process.env.TEST_DATABASE_URL && 'Set TEST_DATABASE_URL to a disposable migrated PostgreSQL instance',
}, async () => {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL!
  const client = db()
  const run = 'profile-test-' + crypto.randomUUID()
  const server = createServer((req, res) => {
    // Loopback-only test creates normal application session cookies. This route is not shipped.
    if (req.url === '/fixture/first' || req.url === '/fixture/second') {
      void issueSession(req, res, 'google', run + req.url, 'QA').then(() => res.end(), () => res.writeHead(500).end())
      return
    }
    void projects(req, res)
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  assert.ok(address && typeof address === 'object')
  const origin = 'http://127.0.0.1:' + address.port
  const path = origin + '/api/profile/projects'
  const makeCookie = async (side: string) => {
    const response = await fetch(origin + '/fixture/' + side)
    assert.equal(response.status, 200)
    return response.headers.getSetCookie()[0].split(';')[0]
  }
  async function get(cookie?: string, search = '') {
    return await fetch(path + search, { headers: cookie ? { cookie } : undefined })
  }
  async function write(method: 'PUT' | 'DELETE', cookie: string, id: string, body: unknown, from = origin) {
    return await fetch(path + '?id=' + id, {
      method, headers: { cookie, origin: from, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  }
  try {
    assert.equal((await get()).status, 401)
    const owner = await makeCookie('first')
    const reader = await makeCookie('second')
    const ownList = await get(owner)
    assert.match(ownList.headers.get('cache-control')!, /no-store/)
    const { ownerId } = await ownList.json()
    const { ownerId: otherId } = await (await get(reader)).json()
    assert.notEqual(ownerId, otherId)
    const creation = { ownerId, revision: 0, snapshot, mutationId: 'initial' }
    assert.equal((await write('PUT', owner, projectId, creation, 'http://other.invalid')).status, 403)
    assert.equal((await write('PUT', reader, projectId, creation)).status, 409)
    const created = await write('PUT', owner, projectId, creation)
    assert.equal(created.status, 200)
    const { project: first } = await created.json()
    assert.equal(first.revision, 1)
    assert.equal(first.snapshot.project.star, true)
    assert.deepEqual(first.snapshot.project.workspaceState, snapshot.project.workspaceState)
    assert.equal(first.snapshot.project.storageRevision, undefined)
    assert.equal((await write('PUT', owner, projectId, creation)).status, 200)
    assert.equal((await write('PUT', owner, projectId, {
      ...creation, snapshot: { ...snapshot, project: { ...snapshot.project, name: 'Accidental retry token reuse' } },
    })).status, 409)
    assert.equal((await get(reader, '?id=' + projectId)).status, 404)
    assert.deepEqual((await (await get(reader)).json()).projects, [])
    assert.equal((await write('DELETE', reader, projectId, { ownerId: otherId, revision: 1 })).status, 404)
    assert.equal(await client.build.count({ where: { authorId: ownerId } }), 0)

    const writes = await Promise.all(['One', 'Two'].map((name) =>
      write('PUT', owner, projectId, {
        ownerId, revision: 1, mutationId: 'write-' + name,
        snapshot: { ...snapshot, project: { ...snapshot.project, name } },
      })))
    assert.deepEqual(writes.map(r => r.status).sort(), [200, 409])
    const current = await (await get(owner, '?id=' + projectId)).json()
    assert.equal(current.project.revision, 2)
    assert.equal((await write('DELETE', owner, projectId, { ownerId, revision: 1 })).status, 409)

    for (let i = 0; i < 7; i++) {
      const id = 'page-' + i
      const newSnapshot = { project: { id, name: id, date: Date.now(), groups: {}, parts: [] }, customObjects: [] }
      assert.equal((await write('PUT', owner, id, { ownerId, revision: 0, snapshot: newSnapshot })).status, 200)
    }
    const firstPage = await (await get(owner)).json()
    assert.equal(firstPage.projects.length, 6)
    const secondPage = await (await get(owner, '?after=' + firstPage.nextCursor)).json()
    assert.equal(secondPage.projects.length, 2)
    assert.equal(secondPage.nextCursor, null)
    assert.equal(new Set([...firstPage.projects, ...secondPage.projects].map(row => row.id)).size, 8)
    const tooBig = { ...creation, snapshot: { ...snapshot, extra: 'x'.repeat(MAX_PROFILE_BYTES) } }
    assert.equal((await write('PUT', owner, projectId, tooBig)).status, 413)

    const quotaFixture = await client.profileProject.create({
      data: { ownerId, id: 'quota-fixture', snapshotBytes: MAX_ACCOUNT_BYTES },
    })
    const blocked = await write('PUT', owner, 'quota-probe', {
      ownerId, revision: 0,
      snapshot: { project: { id: 'quota-probe', name: 'Probe', date: Date.now(), groups: {}, parts: [] }, customObjects: [] },
    })
    assert.equal(blocked.status, 507)
    assert.equal((await write('DELETE', owner, quotaFixture.id, { ownerId, revision: 1 })).status, 204)

    const deletion = { ownerId, revision: 2 }
    assert.equal((await write('DELETE', owner, projectId, deletion)).status, 204)
    assert.equal((await write('DELETE', owner, projectId, deletion)).status, 204)
    assert.equal((await get(owner, '?id=' + projectId)).status, 404)
    assert.equal((await write('PUT', owner, projectId, creation)).status, 409)
    const tombstone = await client.profileProject.findUnique({ where: { ownerId_id: { ownerId, id: projectId } } })
    assert.equal(tombstone?.snapshot, null)
    assert.equal(tombstone?.revision, 3)
    assert.equal(tombstone?.snapshotBytes, 0)
  } finally {
    try {
      await client.user.deleteMany({ where: { accounts: { some: { subject: { startsWith: run } } } } })
    } finally {
      await client.$disconnect()
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
    }
  }
})
