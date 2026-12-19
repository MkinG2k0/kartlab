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
  const { createSceneObject, objectSnapPoints, setCustomObjectRegistry } =
    await server.ssrLoadModule('/src/entities/project/catalog.ts')
  const {
    connectedObjectIds, linkedObjectNodes, objectLinkNodeLabel, parseProject,
    projectWithStableSnapLinks, resolveLinkNodePos, sanitizeObjectLinks,
    snapAndLinkObjects, syncObjectLinks,
  } = await server.ssrLoadModule('/src/entities/project/index.ts')
  const { planProjectImport, ProjectImportError } = await server.ssrLoadModule('/src/entities/project/repository.ts')
  const def = {
    id: 'template', name: 'Шаблон', date: 1, defaultColor: '#ffbe18',
    items: [], parts: [],
    paramDefs: [{ key: 'visible', label: 'Видимость', kind: 'toggle', defaultValue: 1, min: 0, max: 1 }],
    bindings: [{ id: 'visibility', paramKey: 'visible', targetKind: 'snapPoint', targetId: 'ear', targetProp: 'visible' }],
    snapPoints: [{ id: 'ear', label: 'Крепление', pos: [20, 50, 100] }],
  }
  setCustomObjectRegistry([def])
  const custom = createSceneObject('custom', [], { customId: def.id, pos: [3, 5, 11], rot: [0, 0, 90] })
  const box = createSceneObject('box', [], { pos: [-47, 25, 111] })
  const ref = { kind: 'object', id: custom.id, node: 'Крепление' }
  const master = { kind: 'object', id: box.id, node: 'Центр' }
  const legacy = { name: 'Legacy', date: 1, id: 'test', groups: {}, parts: [], objects: [custom, box], links: [{ id: 'link', a: ref, b: master }] }
  const imported = parseProject(JSON.stringify(legacy))
  assert.equal(imported.links[0].a.snapId, undefined)
  const migrated = projectWithStableSnapLinks(imported)
  const links = migrated.links
  assert.deepEqual(links[0].a, { ...ref, snapId: 'point:ear' })
  assert.equal(projectWithStableSnapLinks(migrated), migrated)
  assert.deepEqual(links[0].b, master)
  assert.equal(sanitizeObjectLinks(legacy.objects, [], [legacy.links[0], links[0]]).length, 1)
  const before = resolveLinkNodePos(links[0].a, legacy.objects, [])
  assert.ok(before.distanceTo(resolveLinkNodePos(master, legacy.objects, [])) < 1e-8)
  const snapped = snapAndLinkObjects(custom, 'object', box.id, [custom, box], [], [], 'Крепление')
  assert.equal(snapped.links[0].a.snapId, 'point:ear')

  const renamed = { ...def, snapPoints: [{ ...def.snapPoints[0], label: 'Новое имя' }] }
  setCustomObjectRegistry([renamed])
  assert.deepEqual(resolveLinkNodePos(links[0].a, legacy.objects, []).toArray(), before.toArray())
  assert.equal(objectLinkNodeLabel(links[0].a, custom), 'Новое имя')
  assert.deepEqual([...linkedObjectNodes(links, custom)], ['point:ear'])

  const hidden = { ...custom, params: { visible: 0 } }
  assert.equal(resolveLinkNodePos(links[0].a, [hidden, box], []), null)
  assert.deepEqual(sanitizeObjectLinks([hidden, box], [], links), links)
  assert.deepEqual([...connectedObjectIds(links, new Set([box.id]), [hidden, box], [])], [box.id])
  assert.deepEqual(resolveLinkNodePos(links[0].a, legacy.objects, []).toArray(), before.toArray())

  const replacement = { ...renamed, snapPoints: [{ id: 'new-ear', label: 'Крепление', pos: [999, 0, 0] }], bindings: [] }
  setCustomObjectRegistry([replacement])
  assert.equal(resolveLinkNodePos(links[0].a, legacy.objects, []), null)
  assert.deepEqual(sanitizeObjectLinks(legacy.objects, [], links), links)
  const moved = { ...box, pos: [100, 25, 111] }
  const synced = syncObjectLinks([custom, moved], legacy.objects, [], [], links, new Set([box.id]), new Set())
  assert.equal(synced[0], custom, 'a stale endpoint must not drag its former peer')
  const missingDef = projectWithStableSnapLinks({ ...legacy, customDefs: [def] }, () => undefined)
  assert.equal(missingDef.links[0].a.snapId, 'point:ear')

  const originRef = { kind: 'object', id: custom.id, node: 'Центр' }
  const originLegacy = { ...legacy, links: [{ id: 'origin-link', a: originRef, b: master }] }
  const origin = projectWithStableSnapLinks(originLegacy).links[0].a
  assert.equal(origin.snapId, 'origin')
  const alternativeCenter = { ...replacement, snapPoints: [{ id: 'origin', label: 'Центр', pos: [0, 20, 0] }] }
  setCustomObjectRegistry([alternativeCenter])
  assert.equal(projectWithStableSnapLinks(originLegacy).links[0].a.snapId, 'point:origin')
  assert.equal(objectSnapPoints(custom).filter((sp) => sp.label === 'Центр').length, 1)
  assert.deepEqual(resolveLinkNodePos(origin, [custom, box], []).toArray(), custom.pos)
  assert.ok(resolveLinkNodePos(originRef, [custom, box], []).distanceTo(resolveLinkNodePos(origin, [custom, box], [])) > 1)
  assert.throws(() => parseProject(JSON.stringify({ ...legacy, links: [{ id: 'bad', a: { ...ref, snapId: 5 }, b: master }] })))
  assert.deepEqual(sanitizeObjectLinks([box], [], links), [], 'deleting the object must still remove its links')

  const savedDef = { ...def, items: [{ ...box, id: 'internal-box', pos: [0, 0, 0], color: 'accent' }] }
  const localDef = { ...savedDef, date: 2, snapPoints: replacement.snapPoints, bindings: [] }
  const backup = parseProject(JSON.stringify({ ...legacy, customDefs: [savedDef] }))
  const importPlan = planProjectImport(backup, [localDef], () => 'restored-template')
  const [restoredDef] = importPlan.definitionsToCreate
  assert.equal(restoredDef.id, 'restored-template')
  assert.deepEqual(restoredDef.items, backup.customDefs[0].items)
  assert.deepEqual(restoredDef.snapPoints, savedDef.snapPoints)
  assert.equal(localDef.snapPoints[0].id, 'new-ear')
  assert.equal(importPlan.project.objects[0].id, custom.id, 'scene object IDs must not change')
  assert.equal(importPlan.project.objects[0].customId, restoredDef.id)
  assert.equal(importPlan.project.objects[1], backup.objects[1])
  assert.equal(backup.objects[0].customId, def.id, 'only the restored project may be remapped')
  assert.ok(!Object.hasOwn(importPlan.project, 'customDefs'))
  assert.deepEqual(importPlan.project.links, links, 'legacy labels resolve against the version in the backup')
  const canonical = planProjectImport({ ...backup, links }, [localDef], () => 'another-copy')
  assert.equal(canonical.project.links, links, 'canonical endpoints are kept intact')

  const sameContent = { ...savedDef, date: 5, star: true, groups: {}, links: [],
    snapPoints: [{ pos: savedDef.snapPoints[0].pos, label: 'Крепление', id: 'ear' }] }
  const reuse = planProjectImport(backup, [sameContent])
  assert.deepEqual(reuse.definitionsToCreate, [], 'equivalent templates are reused regardless of field order and library metadata')
  assert.equal(reuse.project.objects[0].customId, def.id)
  const differentGeometry = { ...savedDef, items: [{ ...savedDef.items[0], pos: [1, 0, 0] }] }
  assert.equal(planProjectImport(backup, [differentGeometry], () => 'geometry-copy').project.objects[0].customId, 'geometry-copy')
  assert.equal(planProjectImport(backup, []).definitionsToCreate[0].id, def.id)
  assert.deepEqual(planProjectImport(legacy, [localDef]).missingTemplates, [])
  assert.deepEqual(planProjectImport(legacy, []).missingTemplates, [custom.name])
  assert.equal(planProjectImport(legacy, []).project.objects[0].customId, def.id)
  assert.throws(() => planProjectImport({ ...backup, customDefs: [savedDef, localDef] }, []), ProjectImportError)
  assert.throws(() => planProjectImport({ ...backup, customDefs: [{ ...savedDef, items: null }] }, [localDef]), ProjectImportError)
  assert.throws(() => planProjectImport({ ...backup, customDefs: {} }, [localDef]), ProjectImportError)
  console.log('Stable snap IDs OK: legacy, rename, visibility, replacement, origin, deletion and backup versions')
} finally {
  await server.close()
}
