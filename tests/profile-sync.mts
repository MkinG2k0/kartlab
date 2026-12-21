import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ProfileRequestError, type ProfileApi } from '../src/entities/project/profile/api'
import { currentToken, entryFor, visibleSnapshot, type Entries, type RemoteProject, type Snapshot } from '../src/entities/project/profile/contracts'
import { profileEngine } from '../src/entities/project/profile/engine'

function fixture() {
  let entries: Entries = {}
  let online = true
  const owner = new AbortController()
  const records = new Map<string, RemoteProject>()
  const accepted = new Map<string, RemoteProject>()
  const snapshot = (name: string, id = 'a'): Snapshot => ({
    project: { id, name, groups: {}, parts: [], date: 1 }, customObjects: [],
  })
  let updates: Entries = {}
  let status = ''
  let loseAck = false
  const engine = profileEngine({
    async read() { return structuredClone(entries) },
    async write(change) {
      const current = structuredClone(entries)
      change(current)
      entries = current
      return structuredClone(entries)
    },
  }, {
    async list() {
      if (!online) throw new TypeError('offline')
      return [...records.values()]
    },
    async apply(id, job) {
      if (!online) throw new TypeError('offline')
      if (accepted.has(job.mutationId)) return accepted.get(job.mutationId)
      const current = records.get(id)
      if (job.revision !== (current?.revision ?? 0)) throw new ProfileRequestError(409)
      if (!job.snapshot) {
        records.delete(id)
        return
      }
      const saved = { id, revision: job.revision + 1, updatedAt: '', snapshot: job.snapshot }
      records.set(id, saved)
      accepted.set(job.mutationId, saved)
      if (loseAck) {
        loseAck = false
        throw new TypeError('Connection dropped after commit')
      }
      return saved
    },
  } satisfies ProfileApi, owner.signal, (state) => {
    updates = state.entries
    status = state.status
  })
  const put = (name: string, expected = currentToken(entryFor(updates, 'a'))) => engine.change(
    'a', { snapshot: snapshot(name), mutationId: crypto.randomUUID(), revision: 0 }, expected)
  return {
    ...engine, put, records, owner, snapshot,
    token: () => currentToken(entryFor(updates, 'a')),
    view: (id = 'a') => visibleSnapshot(entryFor(updates, id))?.project.name,
    status: () => status,
    online: (next: boolean) => { online = next },
    loseAck: () => { loseAck = true },
  }
}

test('online create/edit keeps editing token and offline queue is durable before sync', async () => {
  const x = fixture()
  await x.refresh()
  await x.put('Initial')
  const token = x.token()
  assert.equal(x.view(), 'Initial')
  assert.equal(x.status(), 'pending')
  await x.refresh()
  assert.equal(x.records.get('a')?.snapshot.project.name, 'Initial')
  assert.equal(x.token(), token)
  x.online(false)
  await x.put('Offline edit')
  await x.refresh()
  assert.equal(x.view(), 'Offline edit')
  assert.equal(x.status(), 'offline')
  assert.equal(x.records.get('a')?.snapshot.project.name, 'Initial')
  x.online(true)
  await x.refresh()
  assert.equal(x.records.get('a')?.snapshot.project.name, 'Offline edit')
  assert.equal(x.status(), 'synced')
})

test('cross-device conflict saves a separate copy without replacing remote work', async () => {
  const x = fixture()
  await x.put('Initial')
  await x.refresh()
  await x.put('Mine')
  x.records.set('a', { id: 'a', revision: 2, updatedAt: '', snapshot: x.snapshot('Other device') })
  await x.refresh()
  assert.equal(x.status(), 'conflict')
  assert.equal(x.view(), 'Mine')
  assert.equal(x.records.get('a')?.snapshot.project.name, 'Other device')
  await x.resolve('a', 'keep-local')
  assert.equal(x.view(), 'Other device')
  const copies = [...x.records.values()].filter((row) => row.id !== 'a')
  assert.equal(copies.length, 1)
  assert.equal(copies[0].snapshot.project.name, 'Mine (конфликтная копия)')
})

test('missing network ACK retries the exact mutation before later edits', async () => {
  const x = fixture()
  x.loseAck()
  await x.put('Server receives this')
  await x.refresh()
  assert.equal(x.status(), 'offline')
  assert.equal(x.records.get('a')?.revision, 1)
  await x.put('Then keep editing')
  await x.refresh()
  assert.equal(x.records.get('a')?.revision, 2)
  assert.equal(x.records.get('a')?.snapshot.project.name, 'Then keep editing')
})

test('abort on account switch never sends old queued operations as new user', async () => {
  const x = fixture()
  await x.put('Private draft')
  x.owner.abort()
  await x.refresh()
  assert.equal(x.records.size, 0)
  await assert.rejects(() => x.put('Should not stage'))
  assert.equal(x.view(), 'Private draft')
})

test('two diverging local revisions are both recovered without losing the cloud original', async () => {
  const x = fixture()
  await x.put('Initial')
  await x.refresh()
  const original = x.token()
  await x.put('Tab one')
  await x.put('Tab two', original)
  await x.refresh()
  assert.equal(x.status(), 'conflict')
  assert.equal(x.records.get('a')?.snapshot.project.name, 'Initial')
  await x.resolve('a', 'keep-local')
  assert.deepEqual([...x.records.values()].map((row) => row.snapshot.project.name).sort(), [
    'Initial', 'Tab one (конфликтная копия)', 'Tab two (конфликтная копия)',
  ])
})

test('editor-issued undo head survives acknowledgment and concurrent workspace-only changes', async () => {
  const x = fixture()
  await x.put('Initial')
  await x.refresh()
  const base = x.token()
  const editorHead = crypto.randomUUID()
  await x.change('a', { snapshot: x.snapshot('Editor revision'), mutationId: editorHead, revision: 0 }, base)
  await Promise.all(['assembly', 'cut'].map((slot) => x.amend('a', (previous) => ({
    ...previous, project: {
      ...previous.project,
      workspaceState: { ...previous.project.workspaceState, [slot]: '{}' },
    },
  }))))
  await x.refresh()
  assert.equal(x.token(), editorHead)
  const saved = x.records.get('a')?.snapshot.project
  assert.equal(saved?.name, 'Editor revision')
  assert.deepEqual(saved?.workspaceState, { assembly: '{}', cut: '{}' })
  const before = x.records.get('a')?.revision
  await x.amend('a', () => undefined)
  await x.refresh()
  assert.equal(x.records.get('a')?.revision, before)
})

test('geometry edits preserve slots amended while editor still holds the old snapshot', async () => {
  const x = fixture()
  await x.put('Initial')
  await x.refresh()
  const base = x.token()
  await x.amend('a', (before) => ({
    ...before, project: { ...before.project, workspaceState: { assembly: '{}' } },
  }))
  const editorHead = crypto.randomUUID()
  await x.change('a', { snapshot: x.snapshot('Geometry'), mutationId: editorHead, revision: 0 }, base, true)
  await x.refresh()
  assert.equal(x.token(), editorHead)
  assert.deepEqual(x.records.get('a')?.snapshot.project.workspaceState, { assembly: '{}' })
})
