import assert from 'node:assert/strict'
import { createServer } from 'vite'

const store = new Map()
const previous = globalThis.localStorage
globalThis.localStorage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) }
const server = await createServer({ optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true }, appType: 'custom' })
try {
  const { loadHistory, saveHistory } = await server.ssrLoadModule('/src/entities/project/repository/storage.ts')
  const id = 'same-project'
  const head = 'same-revision'
  const states = (name) => ({ undo: [{ id, name, date: 1, parts: [], groups: {} }], redo: [], head })
  saveHistory(id, states('local'))
  saveHistory(id, states('account A'), 'owner-a')
  saveHistory(id, states('account B'), 'owner-b')
  assert.equal(loadHistory(id, head).undo[0].name, 'local')
  assert.equal(loadHistory(id, head, 'owner-a').undo[0].name, 'account A')
  assert.equal(loadHistory(id, head, 'owner-b').undo[0].name, 'account B')
  assert.deepEqual(loadHistory(id, head, 'never-signed-in'), { undo: [], redo: [] })
  assert.deepEqual(loadHistory(id, 'another-revision', 'owner-a'), { undo: [], redo: [] })
  assert.deepEqual(loadHistory('another-project', head, 'owner-a'), { undo: [], redo: [] })
  console.log('Local and profile undo history are isolated by account, project and revision')
} finally {
  await server.close()
  globalThis.localStorage = previous
}
