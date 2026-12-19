import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { Group, Mesh, BackSide, DoubleSide } from 'three'
import { createServer } from 'vite'

const server = await createServer({
  configFile: false,
  resolve: { alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) } },
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})

try {
  const { ViewModelLayer } = await server.ssrLoadModule('/src/widgets/editor/lib/viewModelLayer.ts')
  const { ViewSectionLayer } = await server.ssrLoadModule('/src/widgets/editor/lib/viewSectionLayer.ts')
  const { base } = await server.ssrLoadModule('/src/entities/project/index.ts')
  const { createSceneObject } = await server.ssrLoadModule('/src/entities/project/catalog.ts')
  const { defaultSectionConfig } = await server.ssrLoadModule('/src/features/inspect-project/index.ts')

  const rail = {
    ...base,
    id: 'rail',
    name: 'Рама',
    pts: [
      [0, 0, 0],
      [300, 0, 0],
    ],
  }
  const box = createSceneObject('box', [], { pos: [450, 0, 0] })
  const parts = [rail]
  const objects = [box]
  const group = new Group()
  const layer = new ViewModelLayer(group)
  const sections = new ViewSectionLayer()
  const captured = []
  const show = {
    reset: () => captured.push('reset'),
    part: ({ id }) => captured.push(id),
    object: ({ id }) => captured.push(id),
  }
  const baseState = { selected: new Set(), cuts: new Map(), pins: [], lines: false }
  const rebuild = (patch, moving = false) =>
    layer.rebuild(parts, objects, { ...baseState, ...patch }, moving, show)
  const mesh = () => layer.parts.get(rail.id).mesh
  const objGroup = () => layer.objects.get(box.id).group
  const meshMaterial = () => mesh().material

  rebuild()
  const initialPart = mesh()
  const initialObject = objGroup()
  let initialDisposals = 0
  initialPart.geometry.addEventListener('dispose', () => initialDisposals++)
  assert.deepEqual(group.children, [initialPart, initialObject], 'part/object drawing order remains stable')
  assert.deepEqual(captured, ['reset'])
  const initialBounds = layer.measurementBounds(rail.id)
  assert.ok(initialBounds.max[0] - initialBounds.min[0] >= 299)
  assert.deepEqual(layer.allMeasurementBounds().boxes, [initialBounds, layer.measurementBounds(box.id)])

  rebuild({ lines: true })
  assert.equal(mesh(), initialPart)
  assert.equal(objGroup(), initialObject)
  assert.equal(initialDisposals, 0, 'retained meshes are not disposed')
  const colorInLinesMode = meshMaterial().color.clone()
  rebuild()
  assert.notDeepEqual(meshMaterial().color, colorInLinesMode)

  captured.length = 0
  const selected = new Set([rail.id])
  rebuild({ selected })
  assert.notEqual(mesh(), initialPart, 'selected state changes part geometry and appearance')
  assert.equal(objGroup(), initialObject)
  assert.equal(initialDisposals, 1)
  assert.deepEqual(captured, ['reset', rail.id])

  const cut = {
    vertices: [0, 0, 0, 300, 0, 0, 0, 15, 0],
    normals: [0, 0, 1, 0, 0, 1, 0, 0, 1],
    triangles: [0, 1, 2],
  }
  const cuts = new Map([[rail.id, cut]])
  rebuild({ selected, cuts })
  assert.equal(layer.parts.get(rail.id).cut, cut)
  const cutPart = mesh()
  rebuild({ selected, cuts }, true)
  assert.equal(layer.parts.get(rail.id).cut, undefined, 'selected dragged parts do not reuse old CAD cuts')
  assert.notEqual(mesh(), cutPart)

  const currentId = box.id
  const assembly = { active: true, currentId, doneIds: new Set(), ghostFuture: true }
  rebuild({ assembly })
  const future = mesh()
  assert.equal(meshMaterial().transparent, true)
  assert.equal(meshMaterial().opacity, 0.12)
  assert.equal(meshMaterial().depthWrite, false)
  assert.deepEqual(group.children, [future, objGroup()])

  rebuild({ assembly: { ...assembly, ghostFuture: false } })
  assert.equal(mesh(), future, 'assembly visibility does not discard its cached mesh')
  assert.deepEqual(group.children, [objGroup()])
  assert.ok(layer.measurementBounds(rail.id), 'detached cached assembly members remain measurable')

  rebuild()
  assert.equal(mesh(), future)
  assert.equal(meshMaterial().transparent, false)
  assert.equal(meshMaterial().opacity, 1)
  assert.equal(meshMaterial().depthWrite, true)
  meshMaterial().side = BackSide
  const config = { ...defaultSectionConfig(), enabled: true, offset: 100 }
  const handle = sections.update(group, parts, objects, config)
  assert.ok(handle && handle.tip.distanceTo(handle.origin) >= 130)
  assert.equal(sections.sectionVisual.children.length, 7)
  assert.ok(sections.sectionContours.children.length > 0)
  assert.equal(meshMaterial().side, DoubleSide)
  assert.equal(meshMaterial().clippingPlanes.length, 1)
  assert.equal(sections.update(group, parts, objects, { ...config, enabled: false }), undefined)
  assert.equal(sections.sectionVisual.children.length, 0)
  assert.equal(sections.sectionContours.children.length, 0)
  assert.equal(meshMaterial().side, BackSide)
  assert.equal(meshMaterial().clippingPlanes, null)

  rebuild({ assembly: { ...assembly, ghostFuture: false } })
  let detachedDisposed = 0
  let attachedDisposed = 0
  future.geometry.addEventListener('dispose', () => detachedDisposed++)
  objGroup().traverse((node) => {
    if (node instanceof Mesh) node.geometry.addEventListener('dispose', () => attachedDisposed++)
  })
  layer.dispose()
  assert.equal(detachedDisposed, 1)
  assert.ok(attachedDisposed > 0)
  assert.equal(group.children.length, 0)
  assert.equal(layer.parts.size, 0)
  assert.equal(layer.objects.size, 0)
  assert.equal(layer.measurementBounds(rail.id), undefined)
  layer.dispose()
  assert.equal(detachedDisposed, 1, 'cached detached geometry is released exactly once')

  console.log(
    'View layers OK: draw order, mesh identity, CAD cuts, assembly visibility, bounds, clipping and disposal',
  )
} finally {
  await server.close()
}
