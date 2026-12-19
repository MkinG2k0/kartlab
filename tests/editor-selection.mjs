import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const server = await createServer({
  configFile: false,
  resolve: { alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) } },
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
try {
  const { base } = await server.ssrLoadModule('/src/entities/project/model/model.ts')
  const { duplicateSelection } = await server.ssrLoadModule(
    '/src/features/edit-project/model/duplicateSelection.ts',
  )
  const { groupSelection, changeVisibility, revealAll, withoutSelection } = await server.ssrLoadModule(
    '/src/features/edit-project/model/organizeSelection.ts',
  )
  const { reflectedSelection, detachedMirrors } = await server.ssrLoadModule(
    '/src/features/edit-project/model/selectionMirrors.ts',
  )
  const { captureObjectClipboard, pasteObjectClipboard } = await server.ssrLoadModule(
    '/src/features/edit-project/model/objectClipboard.ts',
  )
  const a = {
    ...base,
    id: 'a',
    name: 'Левая',
    group: 'frame',
    pts: [
      [0, 40, 0],
      [100, 40, 0],
    ],
  }
  const b = {
    ...base,
    id: 'b',
    name: 'Дальняя',
    pts: [
      [0, 80, 0],
      [100, 80, 0],
    ],
  }
  const project = {
    id: 'selection',
    name: 'Фикстура',
    date: 1,
    parts: [a, b],
    objects: [],
    groups: { frame: 'Рама' },
  }
  function selection(project, ids) {
    return {
      project,
      objects: project.objects,
      ids: new Set(ids),
      selectedParts: project.parts.filter((p) => ids.includes(p.id)),
      selectedObjects: [],
    }
  }
  const original = JSON.stringify(project)
  const input = selection(project, ['a'])
  const mirror = reflectedSelection(input, { enabled: true, axis: 1, origin: [0, 0, 0] })
  assert.ok(mirror && !mirror.split)
  const mirroredProject = { ...project, ...mirror.change }
  const twin = mirroredProject.parts.find((part) => mirror.ids.has(part.id))
  assert.equal(twin.mirror.peer, 'a')
  const source = mirroredProject.parts.find((part) => part.id === 'a')
  assert.equal(source.mirror.peer, twin.id)

  const copies = duplicateSelection(selection(mirroredProject, [a.id, twin.id]), true)
  const [copy, twinCopy] = copies.change.parts.filter((part) => copies.ids.has(part.id))
  assert.equal(copy.mirror.peer, twinCopy.id)
  assert.equal(twinCopy.mirror.peer, copy.id)
  assert.deepEqual(copy.pts[0], [0, 90, 0])
  assert.deepEqual(copy.mirror.origin, [0, 50, 0])
  assert.notEqual(copy.group, 'frame')
  assert.equal(copies.change.groups[copy.group], 'Рама · копия')
  const singleCopy = duplicateSelection(selection(mirroredProject, ['a']), false).change.parts.at(-1)
  assert.deepEqual(singleCopy.pts[0], [50, 40, 0])
  assert.equal(singleCopy.mirror, undefined)

  const mirroredInput = selection(mirroredProject, ['a'])
  assert.deepEqual(
    withoutSelection(mirroredInput).parts.map((p) => p.id),
    ['b'],
  )
  assert.ok(detachedMirrors(mirroredInput).parts.every((p) => !p.mirror))
  assert.equal(detachedMirrors(input), undefined)
  const regrouped = groupSelection(input, 'Новая группа')
  assert.equal(regrouped.groups[regrouped.parts[0].group], 'Новая группа')
  assert.equal(regrouped.parts[1], b)
  assert.equal(groupSelection(input).parts[0].group, undefined)
  const hidden = changeVisibility(input, input.ids, true)
  assert.equal(hidden.parts[0].hidden, true)
  assert.equal(hidden.parts[1], b)
  const shown = revealAll(selection({ ...project, ...hidden }, []))
  assert.equal(shown.parts[0].hidden, undefined)
  assert.equal(revealAll(input), undefined)
  const clipboard = captureObjectClipboard(mirroredProject, new Set(['a']), true)
  assert.deepEqual([...clipboard.source.ids], ['a', twin.id])
  const cutProject = { ...mirroredProject, ...withoutSelection(mirroredInput), groups: {} }
  const pastedCut = pasteObjectClipboard(clipboard, cutProject, false)
  const restored = pastedCut.change.parts.filter((part) => pastedCut.ids.has(part.id))
  assert.deepEqual(restored[0].pts, a.pts)
  assert.equal(restored[0].name, a.name)
  assert.equal(pastedCut.change.groups[restored[0].group], 'Рама')
  assert.equal(restored[0].mirror.peer, restored[1].id)
  const clipboardCopy = captureObjectClipboard(project, new Set(['a']), false)
  const pastedCopy = pasteObjectClipboard(clipboardCopy, project, false)
  assert.deepEqual(pastedCopy.change.parts.at(-1).pts[0], [50, 40, 0])
  clipboardCopy.pasted++
  const second = pasteObjectClipboard(clipboardCopy, { ...project, ...pastedCopy.change }, true)
  assert.deepEqual(second.change.parts.at(-1).pts[0], [0, 140, 0])
  assert.notEqual(second.change.parts.at(-1).id, pastedCopy.change.parts.at(-1).id)
  assert.equal(JSON.stringify(project), original)
  console.log('Selection regressions OK: mirrored copies, IDs, origin, groups, removal and visibility')
} finally {
  await server.close()
}
