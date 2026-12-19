import { Vector3 } from 'three'
import type { Coord, Part, Project, SceneObject } from '@/entities/project'
import { normalizeObjectParams, objectQuaternion, rearSwingarmLayout } from '@/entities/project/catalog'

type Pair = [Coord, Coord]
export type SwingarmFrame = {
  parts: Part[]
  pins: NonNullable<Project['pins']>
  markers: { pivotCenters: Pair; pivotFrameSites: Pair; axleCenters: Pair; axleFrameSites: Pair }
}

/** Beam centreline idealization of the catalog assembly, without chassis, pivot,
 * bearing brackets, shaft, motor, shock absorbers or decorative meshes.
 * Tube ends welded onto faces are extended to the receiving member's centreline.
 * Wall gauge is an analysis input: the parametric render specifies outer size only. */
export function extractSwingarmFrame(object: SceneObject, wallThicknessMm: number): SwingarmFrame {
  if (object.type !== 'rear_swingarm') throw new Error('Ожидается задний маятник.')
  const p = normalizeObjectParams(object.type, object.params)
  const l = rearSwingarmLayout(p)
  if (!(Number.isFinite(wallThicknessMm) && wallThicknessMm > 0 &&
    2 * wallThicknessMm < p.tubeSize * (p.trussStyle >= 1 ? 0.65 : 1))) {
    throw new Error('Проверьте толщину стенки профилей маятника.')
  }
  const rotation = objectQuaternion(object.rot)
  const origin = new Vector3(...object.pos)
  const world = (v: Coord): Coord => new Vector3(...v).applyQuaternion(rotation).add(origin).toArray()
  const at = (x: number, s: number): Coord => {
    const path = l.sideArmPath(s)
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i]
      if (x <= b[0]) {
        const f = (x - a[0]) / (b[0] - a[0])
        return [x, a[1] + f * (b[1] - a[1]), a[2] + f * (b[2] - a[2])]
      }
    }
    return path[path.length - 1]
  }
  const parts: Part[] = []
  const shared = new Map<string, { part: string; index: number }[]>()
  function tube(key: string, label: string, pts: Coord[], size = p.tubeSize) {
    const id = JSON.stringify(['rear_swingarm', object.id, key])
    const nodes = pts.filter((v, i) => !i || new Vector3(...v).distanceTo(new Vector3(...pts[i - 1])) > 1e-7)
    if (nodes.length < 2) return
    nodes.forEach((v, index) => {
      const k = v.map(n => Math.round(n * 1e6)).join(':')
      shared.set(k, [...(shared.get(k) ?? []), { part: id, index }])
    })
    parts.push({ id, name: object.name + ': ' + label, pts: nodes.map(world), knots: nodes.map(() => ({})),
      w: size, h: size, t: wallThicknessMm, round: false, color: object.color })
  }
  const gx = l.hasReinfCross ? l.reinfCrossX : Math.max(l.frontCrossX + p.tubeSize * 1.5, l.axleX * 0.45)
  const wx = l.hasReinfCross ? l.reinfCrossX : (l.frontCrossX + l.axleX) / 2
  // Distinct crossmembers may coincide in the catalog; do not double their stiffness.
  const stations = new Map<number, [string, string]>([[l.frontCrossX, ['front', 'Передняя поперечина']]])
  if (l.hasReinfCross) stations.set(l.reinfCrossX, ['reinforcement', 'Усилитель'])
  if (l.hasExtraCross && !stations.has(l.extraCrossX)) stations.set(l.extraCrossX, ['extra', 'Доп. поперечина'])
  if (l.rearClose >= 1) stations.set(p.length, ['rear', 'Задняя поперечина'])
  for (const [x, [key, name]] of stations) {
    const right = at(x, 1)
    const ys = [-right[1], right[1]]
    if (x === l.frontCrossX) {
      ys.push(-l.frontCrossHalfY, l.frontCrossHalfY)
      if (p.trussStyle >= 1) ys.push(0)
      if (l.bushingBlockPath(1)) ys.push(-l.halfBushing, l.halfBushing)
    }
    tube(key, name, ys.sort((a,b) => a-b).map(y => [x,y,right[2]]))
  }
  for (const s of [-1, 1]) {
    const side = s < 0 ? 'лев.' : 'прав.'
    const rail = l.sideArmPath(s)
    const xs = new Set([...rail.map(v => v[0]), ...stations.keys(), l.axleX])
    if (p.trussStyle >= 1) { xs.add(gx); xs.add(wx) }
    tube('rail'+s, 'Продольная балка '+side, [...xs].sort((a,b) => a-b).map(x => at(x,s)))
    if (l.bushingBlockPath(s)) {
      tube('block'+s, 'Балка втулки '+side, [[l.a0x,s*l.halfBushing,0],
        [l.frontCrossX,s*l.halfBushing,at(l.frontCrossX,s)[2]]])
    }
    if (p.trussStyle >= 1) {
      const front = at(l.frontCrossX,s), axle = at(l.axleX,s)
      const bottom: Coord = [front[0]-l.upX*p.tubeSize*2.1, front[1], front[2]-l.upZ*p.tubeSize*2.1]
      const f = Math.max(0, Math.min(1, (wx-l.frontCrossX)/(l.axleX-l.frontCrossX)))
      const webBottom: Coord = [bottom[0]+f*(axle[0]-bottom[0]),bottom[1]+f*(axle[1]-bottom[1]),bottom[2]+f*(axle[2]-bottom[2])]
      tube('truss'+s,'Нижний раскос '+side,[front,bottom,webBottom,axle],p.tubeSize*0.72)
      tube('web'+s,'Стойка раскоса '+side,[webBottom,at(wx,s)],p.tubeSize*0.65)
      tube('diagonal'+s,'Диагональ '+side,[[l.frontCrossX,0,front[2]],at(gx,s)],p.tubeSize*0.65)
    }
  }
  const pair = (fn: (s: number) => Coord): Pair => [world(fn(-1)),world(fn(1))]
  return { parts, pins: [...shared].filter(([,nodes]) => nodes.length > 1)
    .map(([k,nodes]) => ({ id: JSON.stringify([object.id,'tube-joint',k]), nodes })),
    markers: {
      pivotCenters: pair(s => [0,s*l.halfBushing,0]),
      pivotFrameSites: pair(s => [l.a0x,s*l.halfBushing,0]),
      axleCenters: pair(s => [l.axlePosX,s*l.axPt.y,l.axleZ]),
      axleFrameSites: pair(s => at(l.axleX,s)),
    } }
}
