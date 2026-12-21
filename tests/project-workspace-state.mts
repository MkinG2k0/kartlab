import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  cloudWorkspaceStorage, deviceProjectWorkspaceState, restoreDeviceProjectWorkspaceState,
  validWorkspaceState, type WorkspaceSlot, type WorkspaceState,
} from '../src/entities/project/model/workspaceState.ts'

const value = JSON.stringify({ doneIds: ['mark-1'] })
const rig = JSON.stringify({ version: 1, force: '300' })

test('cloud sidecars only read their own exact project and allowed rig scopes', () => {
  const calls: [WorkspaceSlot, string | null][] = []
  const a = cloudWorkspaceStorage('cloud-a', {
    assembly: value, 'rig:assembled:rear': rig,
  }, (slot, content) => calls.push([slot, content]))
  const b = cloudWorkspaceStorage('cloud-b', undefined, () => { throw new Error('unexpected write') })
  assert.equal(a.read('assembly', 'cloud-a'), value)
  assert.equal(a.read('rig', 'cloud-a:assembled:rear'), rig)
  assert.equal(a.read('assembly', 'cloud-ab'), null)
  assert.equal(a.read('assembly', 'cloud-b:assembled:rear'), null)
  assert.equal(b.read('assembly', 'cloud-a'), null)
  assert.equal(a.write('assembly', 'cloud-a:assembled:rear', value), false)
  assert.equal(a.write('rig', 'cloud-a:wrong:rear', value), false)
  assert.equal(a.write('assembly', 'cloud-a', value), true)
  assert.deepEqual(calls, [['assembly', value]])
  assert.equal(a.write('assembly', 'cloud-a', null), true)
  assert.deepEqual(calls, [['assembly', value], ['assembly', null]])
})

test('explicit device copy uses only known settings of the selected project', () => {
  const local = new Map([
    ['kartlab.assembly.source', value], ['kartlab:frame-stiffness:rig:v1:source:assembled:rear', rig],
    ['kartlab.assembly.other', '{"doneIds":["other"]}'], ['kartlab:frame-stiffness:rig:v1:source:assembled:other', rig],
  ])
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, value: {
      getItem: (key: string) => local.get(key), setItem: (key: string, value: string) => local.set(key, value),
    },
  })
  try {
    const state = deviceProjectWorkspaceState({ id: 'source', objects: [{ id: 'rear', type: 'rear_swingarm' }] })
    assert.deepEqual(state, { assembly: value, 'rig:assembled:rear': rig })
    restoreDeviceProjectWorkspaceState({ id: 'copy', workspaceState: state })
    assert.equal(local.get('kartlab.assembly.copy'), value)
    assert.equal(local.get('kartlab:frame-stiffness:rig:v1:copy:assembled:rear'), rig)
    assert.equal(local.has('kartlab:frame-stiffness:rig:v1:copy:assembled:other'), false)
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  }
})

test('rejects unknown keys, non-object JSON, and oversized sidecar values', () => {
  assert.equal(validWorkspaceState({ privateToken: '{}' }), false)
  assert.equal(validWorkspaceState({ assembly: '[]' }), false)
  assert.equal(validWorkspaceState({ assembly: false }), false)
  assert.equal(validWorkspaceState({ assembly: '{"name":"x'.padEnd(210_000, 'x') + '"}' }), false)
  assert.equal(validWorkspaceState({ assembly: value } satisfies WorkspaceState), true)
})
