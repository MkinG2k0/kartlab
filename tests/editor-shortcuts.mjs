import assert from 'node:assert/strict'
import { createServer } from 'vite'

const server = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})

try {
  const { dispatchEditorShortcut } = await server.ssrLoadModule(
    '/src/widgets/editor/model/editorShortcuts.ts',
  )
  const defaultState = {
    modalOpen: false,
    draftKind: undefined,
    measureMode: null,
    hasPickMode: false,
    hasFilletDraft: false,
    inspectOpen: false,
    rotating: false,
    assemblyOpen: false,
    hasSelection: false,
    renameTarget: undefined,
    canRemoveNode: false,
    canUseObjectClipboard: true,
  }
  function test(
    label,
    code,
    input,
    editorState,
    consumed,
    expected,
    viewportConsumes = false,
  ) {
    const calls = []
    const actions = new Proxy(
      {},
      {
        get:
          (_target, name) =>
          (...args) => {
            calls.push([name, ...args])
            if (name === 'handleViewportKey') return viewportConsumes
            if (name === 'objectClipboard') return true
          },
      },
    )
    const key = {
      code,
      key: code,
      command: false,
      shift: false,
      alt: false,
      repeat: false,
      target: 'other',
      ...input,
    }
    const handled = dispatchEditorShortcut(
      key,
      { ...defaultState, ...editorState },
      actions,
    )
    assert.equal(handled, consumed, label)
    assert.deepEqual(calls, expected, label)
  }

  test(
    'range Ctrl+Z cancels draft via history even with the range focused',
    'KeyZ',
    { command: true, target: 'range' },
    { draftKind: 'slider' },
    true,
    [['history', false, true]],
  )
  test(
    'range Meta+Shift+Z requests redo',
    'KeyZ',
    { command: true, shift: true, target: 'range' },
    { draftKind: 'slider' },
    true,
    [['history', true, true]],
  )
  test(
    'focused field routes physical KeyZ to editor undo',
    'KeyZ',
    { key: 'я', command: true, target: 'input' },
    { draftKind: 'slider' },
    true,
    [['history', false, true]],
  )
  test(
    'a modal owns Escape before any draft',
    'Escape',
    {},
    { draftKind: 'corner', modalOpen: true },
    false,
    [],
  )
  test(
    'draft Escape wins over measurement and point picking',
    'Escape',
    { target: 'select' },
    { draftKind: 'corner', hasPickMode: true, measureMode: 'points' },
    true,
    [['cancelPreview']],
  )
  test(
    'measurement Escape wins over point picking when idle',
    'Escape',
    {},
    { hasPickMode: true, measureMode: 'points' },
    true,
    [['closeMeasurements']],
  )
  test(
    'pick Escape cancels before the viewport',
    'Escape',
    {},
    { hasPickMode: true },
    true,
    [['cancelPick']],
    true,
  )
  test(
    'point measurements can hand off to the viewport',
    'KeyQ',
    {},
    { measureMode: 'points' },
    true,
    [['handleViewportKey']],
    true,
  )
  test(
    'other measurement modes fence off editor shortcuts',
    'Delete',
    {},
    { measureMode: 'item' },
    false,
    [],
  )
  test(
    'Enter applies a corner before timeline routing',
    'NumpadEnter',
    {},
    { hasFilletDraft: true, inspectOpen: true },
    true,
    [['applyFillet']],
  )
  test(
    'inspection timeline precedes assembly when both are open',
    'ArrowRight',
    { shift: true },
    { inspectOpen: true, assemblyOpen: true },
    true,
    [['stepTimeline', 0.05]],
  )
  test(
    'assembly receives arrow while rotation suppresses inspector timeline',
    'ArrowLeft',
    {},
    { inspectOpen: true, rotating: true, assemblyOpen: true },
    true,
    [['stepAssembly', -1]],
  )
  test(
    'assembly fences off editor deletion',
    'Delete',
    {},
    { assemblyOpen: true },
    false,
    [],
  )
  test(
    'assembly Space does not suppress focused button activation',
    'Space',
    { target: 'button' },
    { assemblyOpen: true },
    false,
    [],
  )
  test(
    'repeated assembly Space is consumed without repeating the action',
    'Space',
    { repeat: true },
    { assemblyOpen: true },
    true,
    [],
  )
  test(
    'line visibility remains available in assembly',
    'KeyJ',
    {},
    { assemblyOpen: true },
    true,
    [['toggleLines']],
  )
  test(
    'show-all runs before viewport handling',
    'KeyH',
    { alt: true },
    {},
    true,
    [['showAll']],
    true,
  )
  test(
    'viewport can handle Delete before the editor',
    'Delete',
    {},
    {},
    true,
    [['handleViewportKey']],
    true,
  )
  test(
    'idle Delete removes the selected node',
    'Delete',
    {},
    { canRemoveNode: true },
    true,
    [['handleViewportKey'], ['removeNode']],
  )
  test(
    'idle Ctrl+A selects visible elements',
    'KeyA',
    { command: true },
    {},
    true,
    [['handleViewportKey'], ['selectVisible']],
  )
  for (const [code, input] of [
    ['Delete', { target: 'textarea' }],
    ['ArrowRight', { target: 'textarea' }],
  ]) {
    test('text editing owns ' + code, code, input, { inspectOpen: true }, false, [])
  }
  for (const [code, action] of [['KeyC', 'copy'], ['KeyX', 'cut'], ['KeyV', 'paste']]) {
    const input = { command: true }
    test('detail clipboard: ' + action, code, input, {}, true,
      [['handleViewportKey'], ['objectClipboard', action]])
    test('text owns ' + action, code, { ...input, target: 'input' }, {}, false, [])
    test('hold does not repeat ' + action, code, { ...input, repeat: true }, {}, true,
      [['handleViewportKey']])
    test('preview blocks ' + action, code, input, { draftKind: 'corner' }, false,
      [['handleViewportKey']])
    test('node mode blocks ' + action, code, input, { canUseObjectClipboard: false }, false,
      [['handleViewportKey']])
    test('transform owns ' + action, code, input, {}, true, [['handleViewportKey']], true)
  }
  console.log(
    'Горячие клавиши редактора: приоритет черновика, фокус, замеры, сборка и View проверены',
  )
} finally {
  await server.close()
}
