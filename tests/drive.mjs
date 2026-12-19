import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createServer } from 'vite'
import { Group, Vector2, Vector3 } from 'three'
import init from 'replicad-opencascadejs'
import { setOC, measureVolume } from 'replicad'

const server = await createServer({
  configFile: false,
  resolve: { alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) } },
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
try {
  const {
    createSceneObject: make,
    objectSnapPoints,
    validateObjectParams,
  } = await server.ssrLoadModule('/src/entities/project/catalog/sceneObjects.ts')
  const { chainEnds, fitChain, syncDrive, wheelDiameter, driveTarget } =
    await server.ssrLoadModule('/src/entities/project/model/driveLinks.ts')
  const { chainMesh, chainPath, sprocketMesh, outerFactor, centers } =
    await server.ssrLoadModule('/src/entities/project/catalog/drive.ts')
  const { autoBindObjectLinks, syncObjectLinks } = await server.ssrLoadModule('/src/entities/project/model/objectLinks.ts')
  const { View } = await server.ssrLoadModule('/src/widgets/editor/lib/view.ts')
  const near = (a, b) => assert.ok(Math.abs(a - b) < 0.001, a + ' != ' + b)
  const snap = (o, label) => objectSnapPoints(o).find((s) => s.label === label).point
  const cvt = make('gearbox', [], {
    pos: [720, 141, 345],
    params: { width: 115, shaftLength: 35, centerDistance: 140 },
  })
  const a = snap(cvt, 'Посадка звезды')
  near(a.y, 207.375)
  const star = make('sprocket', [], { pos: a.toArray(), params: { holes: 4 } })
  const axle = make('rear_axle', [], {
    pos: [1010, 0, 240],
    params: { sprocketPos: a.y, sprocketTeeth: 44, sprocketDiameter: 12.7 * outerFactor(44) },
  })
  const b = snap(axle, 'Звезда (центр)')
  const chain = fitChain(make('chain', []), a, b)
  const objs = [chain, star, axle, cvt]
  const { links } = autoBindObjectLinks(objs, [], [], 0.1)
  assert.equal(links.length, 3)
  const fitted = syncDrive(objs, links)
  const [loop] = fitted
  const p = loop.params
  near(p.diameterA, wheelDiameter(star))
  near(p.diameterB, wheelDiameter(axle))
  assert.equal(validateObjectParams('chain', p), null)
  assert.ok(validateObjectParams('chain', { ...p, centerDistance: 60 }))
  assert.ok(validateObjectParams('sprocket', { ...star.params, hubDiameter: 80 }))
  const path = chainPath(p)
  near(path.sample(0).distanceTo(path.sample(path.length)), 0)
  near(chainPath({ ...p, diameterB: p.diameterA }).minimum, 2 * p.centerDistance + Math.PI * p.diameterA)
  near(chainPath({ ...p, length: path.minimum + 15 }).length, path.minimum + 15)
  near(chainPath({ ...p, length: 2 }).length, path.minimum)
  assert.equal(path.count % 2, 0)
  near(path.length, 70 * p.pitch)
  assert.ok(path.sag > 0)
  const meshes = [...chainMesh(p), ...sprocketMesh(star.params)]
  for (const { geometry } of meshes) {
    geometry.computeBoundingSphere()
    assert.ok(geometry.boundingSphere.radius > 0)
    geometry.dispose()
  }
  const moved = syncDrive(
    [loop, { ...star, params: { ...star.params, teeth: 16 } }, axle, { ...cvt, pos: [700, 141, 355] }],
    links,
  )
  const [left, right] = chainEnds(moved[0])
  near(left.distanceTo(snap(moved[3], 'Посадка звезды')), 0)
  near(right.distanceTo(b), 0)
  near(moved[0].params.diameterA, wheelDiameter(moved[1]))
  assert.deepEqual(moved[2], axle)
  for (const index of [0, 1]) {
    let edited, remaining
    const view = Object.assign(Object.create(View.prototype), {
      state: {
        selected: new Set([loop.id]),
        parts: [],
        objects: fitted,
        plane: 'XZ',
        snap: false,
        links,
        status() {},
        edit(_parts, objects, nextLinks) {
          edited = objects
          remaining = nextLinks
        },
      },
      motion: {
        rotate: false,
        point: index,
        delta: new Vector3(),
        axis: 2,
        start: new Vector2(),
        value: '35',
      },
      pos: new Vector2(),
      moveGuide: new Group(),
      snapGuide: new Group(),
      marker: {},
      clear() {},
      rebuild() {},
      screen: (v) => new Vector2(v.x, v.z),
    })
    view.apply()
    view.finish()
    assert.equal(remaining.length, 2)
    assert.equal(driveTarget(remaining, loop.id, centers[index]), undefined)
    const ends = chainEnds(syncDrive(edited, remaining)[0])
    near(ends[index].distanceTo([a, b][index]), 35)
    near(ends[1 - index].distanceTo([a, b][1 - index]), 0)
    const larger = [{ ...loop, params: { ...p, centerDistance: 315 } }, ...fitted.slice(1)]
    const resized = syncObjectLinks(larger, fitted, [], [], remaining, new Set([loop.id]), new Set())
    near(resized[0].params.centerDistance, 315)
  }
  if (process.argv[2]) {
    const { solveSuspensionKinematics, defaultKinematicsConfig } =
      await server.ssrLoadModule('/src/features/inspect-project/model/inspection.ts')
    const { parseProject } = await server.ssrLoadModule('/src/entities/project/model/model.ts')
    const { objectQuaternion } = await server.ssrLoadModule('/src/entities/project/catalog/sceneObjects.ts')
    const project = parseProject(await readFile(process.argv[2], 'utf8'))
    const orig = project.objects.find((o) => o.type === 'chain')
    let clearance = Infinity
    for (const bump of [-140, -74, 0, 74, 140]) {
      const { objects } = solveSuspensionKinematics(project.objects, project.parts, project.links, {
        ...defaultKinematicsConfig(),
        enabled: true,
        rearLeft: bump,
        rearRight: bump,
      })
      const get = (type) => objects.find((o) => o.type === type)
      const [x, y] = chainEnds(get('chain'))
      near(x.distanceTo(snap(get('gearbox'), 'Посадка звезды')), 0)
      near(y.distanceTo(snap(get('rear_axle'), 'Звезда (центр)')), 0)
      near(x.distanceTo(y), orig.params.centerDistance)
      const plate = objects.find((o) => o.name === 'Плита двигателя')
      if (!plate) continue
      const drive = get('chain')
      const q = objectQuaternion(drive.rot),
        inverse = objectQuaternion(plate.rot).invert()
      const origin = new Vector3(...drive.pos).sub(new Vector3(...plate.pos))
      const half = new Vector3(plate.params.w, plate.params.d, plate.params.thickness).multiplyScalar(0.5)
      const loop = chainPath(drive.params)
      // Sample the plate envelope around the full return run in the engine deck's coordinates.
      for (let i = 0; i < 2000; i++) {
        const point = loop
          .sample((i * loop.length) / 2000)
          .applyQuaternion(q)
          .add(origin)
          .applyQuaternion(inverse)
        const dist = Math.hypot(
          Math.max(0, Math.abs(point.x) - half.x),
          Math.max(0, Math.abs(point.y) - half.y),
          Math.max(0, Math.abs(point.z) - half.z),
        )
        clearance = Math.min(clearance, dist - drive.params.plateHeight / 2)
      }
    }
    if (Number.isFinite(clearance)) {
      console.log('IFS return run to deck (mm)', clearance)
      assert.ok(clearance > 0)
    }
    console.log('IFS drive through suspension travel OK', chainPath(orig.params).count, 'links')
  }
  setOC(await init())
  const { buildSceneObjectCad } = await server.ssrLoadModule('/src/features/manufacturing/worker/cad.ts')
  for (const obj of [star, loop, axle]) {
    const solid = buildSceneObjectCad(obj)
    assert.ok(measureVolume(solid) > 0)
    assert.ok(solid.blobSTEP().size > 1000)
    solid.delete()
  }
  console.log('Drive OK', path.count, 'links, taut length', path.minimum)
} finally {
  await server.close()
}
