import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const harnessPath = '/__history-conflict-harness.js'
const harnessId = '\0' + harnessPath
const server = await createServer({
  server: { host: '127.0.0.1', port: 0 },
  plugins: [{
    name: 'kartlab-history-conflict-harness',
    enforce: 'pre',
    resolveId: (id) => id === harnessPath ? harnessId : undefined,
    load: (id) => id === harnessId ? `
      import { createElement, useState } from 'react'
      import { createRoot } from 'react-dom/client'
      import { flushSync } from 'react-dom'
      import { useProjectTransactions } from '/src/features/edit-project/model/useProjectTransactions.ts'
      import { beginProjectWrite, initialize } from '/src/entities/project/repository/storage.ts'

      window.mountHistoryHarness = async (initial) => {
        await initialize()
        let editor, lastWrite, conflict
        function Harness() {
          const [project, setProject] = useState(initial)
          editor = useProjectTransactions(project, (candidate) => {
            const write = beginProjectWrite(candidate, project)
            setProject(write.next)
            lastWrite = write.committed.then((outcome) => {
              conflict = outcome.conflict
              // Keep the controller mounted and swap back to the authoritative revision.
              flushSync(() => setProject(outcome.current))
              if (conflict) throw Error('Rejected stale draft')
            })
            return lastWrite
          }, true)
          return null
        }
        const root = createRoot(document.querySelector('main'))
        flushSync(() => root.render(createElement(Harness)))
        return {
          async sendStaleDraft() {
            flushSync(() => editor.commit({ name: 'UI stale draft' }))
            await lastWrite.catch(() => {})
            return conflict
          },
          undo() {
            let applied
            flushSync(() => { applied = editor.travel(false) })
            return applied
          },
        }
      }
    ` : undefined,
  }],
})
await server.listen()
let browser
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
  const context = await browser.newContext()
  const [a, b] = await Promise.all([context.newPage(), context.newPage()])
  const moduleUrl = '/src/entities/project/repository/storage.ts'
  for (const page of [a, b]) {
    await page.goto(server.resolvedUrls.local[0] + '?mcpPort=0')
    await page.evaluate(async (url) => {
      window.repo = await import(url)
      await window.repo.initialize()
    }, moduleUrl)
  }
  const created = await a.evaluate(async () => {
    const item = { id: crypto.randomUUID(), name: 'CAS', date: 1, parts: [], groups: {} }
    return (await window.repo.write(item)).current
  })
  const edit = (page, base, note) => page.evaluate(async ({ base, note }) =>
    window.repo.beginProjectWrite({ ...base, name: note, date: base.date + 1 }, base).committed, { base, note })
  const star = await b.evaluate((id) => window.repo.patchProjectMetadata(id, { star: true }), created.id)
  assert.equal(star.current.star, true)
  const { current: winner } = await edit(a, created, 'First')
  assert.equal(winner.star, true)
  const harness = await context.newPage()
  const harnessUrl = server.resolvedUrls.local[0] + '__history-conflict-harness.html'
  await harness.route(harnessUrl, (route) => route.fulfill({ contentType: 'text/html', body:
    `<main></main><script type="module" src="${harnessPath}"></script>`,
  }))
  await harness.goto(harnessUrl)
  await harness.waitForFunction(() => window.mountHistoryHarness)
  const controller = await harness.evaluate(async (stale) => {
    const mounted = await window.mountHistoryHarness(stale)
    return { conflict: await mounted.sendStaleDraft(), appliedUndo: mounted.undo() }
  }, created)
  assert.deepEqual(controller, { conflict: true, appliedUndo: false })
  const authoritative = await a.evaluate(async (id) =>
    (await window.repo.listProjects()).find((p) => p.id === id), created.id)
  assert.equal(authoritative.storageRevision, winner.storageRevision)
  assert.equal(authoritative.name, 'First')
  await harness.close()
  const conflict = await edit(b, created, 'Stale')
  assert.equal(conflict.conflict, true)
  assert.equal(conflict.current.name, 'First')
  assert.notEqual(conflict.copy.id, created.id)
  assert.match(conflict.copy.name, /Stale/)
  const deleted = await b.evaluate((p) => window.repo.beginProjectWrite(p, p, true).committed, created)
  assert.equal(deleted.conflict, true)
  assert.equal(deleted.current.storageRevision, winner.storageRevision)

  // A second optimistic edit is issued before the first transaction has settled.
  const final = await a.evaluate(async (base) => {
    const first = window.repo.beginProjectWrite({ ...base, name: 'second', date: 3 }, base)
    const second = window.repo.beginProjectWrite({ ...first.next, name: 'third', date: 4 }, first.next)
    const results = await Promise.all([first.committed, second.committed])
    return results.map((r) => ({ conflict: !!r.conflict, current: r.current }))
  }, winner)
  assert.deepEqual(final.map((r) => r.conflict), [false, false])
  await a.evaluate((p) => window.repo.beginProjectWrite(p, p, true).committed, final[1].current)
  assert.equal((await edit(b, winner, 'Late edit')).current, undefined)

  // A previously committed create left in the journal must not resurrect its ID after deletion.
  const restored = await b.evaluate(async (p) => {
    localStorage.setItem('kartlab.pending.' + p.storageRevision, JSON.stringify({
      version: 2, token: p.storageRevision, item: p, expected: null, remove: false,
    }))
    return window.repo.initialize()
  }, created)
  assert.ok(!restored.some((p) => p.id === created.id))
  assert.ok(restored.some((p) => p.id === 'recovered-' + created.storageRevision))
} finally {
  await browser?.close()
  await server.close()
}
