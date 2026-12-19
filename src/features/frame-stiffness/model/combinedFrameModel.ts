import type { Project, SceneObject } from '@/entities/project'
import { objectSnapPoints, shockEndpoints } from '@/entities/project/catalog'
import { buildFrameModel, type FrameModel } from './buildFrameModel'
import type { FrameConnector } from './connectorSystem'
import type { FrameBeam, FrameNode, Vec3 } from './solveFrameStiffness'
import type { SwingarmFrame } from './extractSwingarmFrame'

export type CombinedInputs = { arm: SceneObject; frame: SwingarmFrame; rate: number; approximate: boolean }
export type CombinedModel = FrameModel & { rig?: {
  axle: readonly [string, string]
  chassisNodes: ReadonlySet<string>
  connectors: readonly FrameConnector[]
  displayBeam: FrameBeam
} }
type Mesh = { nodes: FrameNode[]; beams: FrameBeam[]; nodeLabels: Record<string, string> }
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0]-b[0], a[1]-b[1], a[2]-b[2]]
const distance = (a: Vec3, b: Vec3) => Math.hypot(...sub(a, b))
const dot = (a: Vec3, b: Vec3) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const interpolate = (a: Vec3, b: Vec3, t: number): Vec3 => [
  a[0] + (b[0]-a[0])*t, a[1] + (b[1]-a[1])*t, a[2] + (b[2]-a[2])*t,
]
const halfSize = (b: FrameBeam) => b.section.kind === 'round'
  ? b.section.diameter/2 : Math.max(b.section.width,b.section.height)/2
const snap = (object: SceneObject, label: string) => objectSnapPoints(object).find((p) => p.label === label)?.point.toArray()
const baseId = (id: string) => id.split(':mount-split:')[0]
export const combinedAxleIds = (armId: string) => [0,1].map((i) => 'stiffness-assembly:'+armId+':axle'+i) as [string,string]

function nearest(mesh: Mesh, point: Vec3, accept: (beam: FrameBeam) => boolean, max: (beam: FrameBeam) => number) {
  const pos = new Map(mesh.nodes.map((n) => [n.id, n.position]))
  let best: { beam: FrameBeam; point: Vec3; ends: readonly [Vec3, Vec3]; distance: number } | undefined
  for (const beam of mesh.beams) {
    if (!accept(beam)) continue
    const ends = beam.ends ?? [pos.get(beam.from)!, pos.get(beam.to)!]
    const axis = sub(ends[1], ends[0]), squared = dot(axis, axis)
    if (!(squared > 0)) continue
    const t = Math.min(1,Math.max(0,dot(sub(point,ends[0]),axis)/squared))
    const at = interpolate(ends[0],ends[1],t)
    const gap = distance(at,point)
    if (gap <= max(beam) && (!best || gap < best.distance)) best = { beam, point: at, ends, distance: gap }
  }
  return best
}

function mark(mesh: Mesh, site: NonNullable<ReturnType<typeof nearest>>, id: string, label: string) {
  const { beam, point, ends } = site
  if (distance(point, ends[0]) < 0.1) return beam.from
  if (distance(point, ends[1]) < 0.1) return beam.to
  const i = mesh.beams.indexOf(beam)
  mesh.nodes.push({ id, position: point })
  mesh.nodeLabels[id] = label
  mesh.beams.splice(i, 1, { ...beam, to:id, ends:[ends[0],point] },
    { ...beam, id:beam.id+':mount-split:'+id, from:id, ends:[point,ends[1]] })
  return id
}

export function buildCombinedFrameModel(project: Project, autoJoin: boolean, input: CombinedInputs): CombinedModel {
  const { arm, frame, rate, approximate } = input
  const chassis = buildFrameModel(project, autoJoin)
  if (!chassis.ok) return chassis
  const swing = buildFrameModel({ ...project, parts: frame.parts, pins: frame.pins }, false)
  const warnings = [...chassis.warnings]
  const fail = (error: string): CombinedModel => ({ ok:false, error, warnings })
  if (!swing.ok) return fail(swing.error)
  if (!(rate > 0 && rate <= 10000)) return fail('Укажи жёсткость каждой задней пружины: больше 0 и до 10 000 Н/мм.')
  const connectors: FrameConnector[] = []
  const axis = sub(frame.markers.pivotCenters[1], frame.markers.pivotCenters[0])
  const base = snap(arm,'База к раме')
  if (!base) return fail('Нужны кронштейны крепления маятника к раме. Включи их в свойствах маятника.')
  const origin: Vec3 = arm.pos
  const baseOffset = sub(base, origin)
  const sum = (a: Vec3,b: Vec3): Vec3 => [a[0]+b[0], a[1]+b[1], a[2]+b[2]]
  const prefix = 'stiffness-assembly:'+arm.id+':'
  const exact = (mesh: Mesh, position: Vec3) => mesh.nodes.find((n) => distance(n.position, position) < 1e-4)
  const disconnected = new Map(chassis.disconnectedParts.map((p) => [p.id, p]))
  const isolated = new Set(chassis.disconnectedParts.flatMap((p) => p.beamIds))
  const mainTube = (b: FrameBeam) => !isolated.has(baseId(b.id))
  for (const i of [0,1] as const) {
    const at = frame.markers.pivotCenters[i]
    const site = nearest(chassis, sum(at,baseOffset),mainTube, (b) => halfSize(b)+3)
    const a = exact(swing,frame.markers.pivotFrameSites[i])
    if (!site || !a) return fail('Не нашёл, куда опирается одна из втулок маятника. Проверь прилегание кронштейнов к трубам рамы.')
    const id = mark(chassis,site,prefix+'pivot'+i,'Крепление втулки '+(i+1))
    connectors.push({ from:id, to:a.id, kind:'hinge', atFrom:at, atTo:at, axis })
  }

  const links = project.links ?? []
  const neighbors = (id: string) => links.flatMap(({a,b}) => a.kind==='object' && a.id===id ? [b] : b.kind==='object' && b.id===id ? [a] : [])
  const armShocks = new Set(neighbors(arm.id).filter((end) => end.kind==='object').map(({id}) => id))
  const shocks = (project.objects ?? []).filter((o) => o.type==='shock' && armShocks.has(o.id))
  if (!shocks.length) return fail('Не нашёл задние амортизаторы, связанные с маятником. Привяжи нижние уши к ушам маятника в редакторе.')
  for (const shock of shocks) {
    const end = links.find(({a,b}) => (a.id===arm.id && b.id===shock.id) || (b.id===arm.id && a.id===shock.id))
    const armEnd = end && (end.a.id===arm.id ? end.a : end.b)
    const mount = armEnd && typeof armEnd.node==='string' && armEnd.node.startsWith('Ухо аморта') ? snap(arm,armEnd.node) : undefined
    const [p,q] = shockEndpoints(shock).map((v) => v.toArray())
    if (!mount || Math.min(distance(p,mount),distance(q,mount)) > 2) {
      return fail('Нижнее ухо «'+shock.name+'» не совпадает с ухом маятника. Проверь связь и положение.')
    }
    const [lo,hi] = distance(p,mount) < distance(q,mount) ? [p,q] : [q,p]
    const lower = nearest(swing, lo, () => true, (b) => halfSize(b)*2.5)
    if (!lower) return fail('Не нашёл нижнюю опору амортизатора в трубах маятника.')
    const upperTab = (project.objects ?? []).find((o) => o.id!==arm.id &&
      neighbors(shock.id).some((n) => n.kind==='object' && n.id===o.id) &&
      snap(o,'Ось болта') && distance(snap(o,'Ось болта')!,hi) < 2)
    const tabBase = upperTab && snap(upperTab,'База сварки')
    const explicitPart = upperTab && neighbors(upperTab.id).find((n) => n.kind==='part')
    const bracket = explicitPart && project.parts.find((p) => p.id===explicitPart.id)
    // Filter by model source, not a coincident tube in another assembly.
    const belongsToBracket = (b: FrameBeam) => Boolean(bracket && (b.id.startsWith(JSON.stringify([bracket.id]).slice(0,-1)+',') ||
      disconnected.get(bracket.id)?.beamIds.includes(baseId(b.id))))
    const upper = nearest(chassis,tabBase ?? hi,bracket ? belongsToBracket : mainTube,
      (b) => halfSize(b)+(tabBase ? 3 : approximate ? 35 : 5))
    if (!upper) return fail('Не нашёл опору верхнего уха «'+shock.name+'». Проверь привязку уха к кронштейну и раме.')
    if (!tabBase && upper.distance > halfSize(upper.beam)+5) {
      warnings.push('Верхнее ухо «'+shock.name+'» связано с ближайшей трубой условно.')
    }
    if (bracket && disconnected.has(bracket.id)) {
      if (!approximate) return fail('Кронштейн «'+bracket.name+'» не соединён с рамой. Исправь стык или включи условные крепления для пробного расчёта.')
      const ends = [bracket.pts[0],bracket.pts.at(-1)!]
      const candidates = ends.flatMap((point) => {
        const site = nearest(chassis,point,mainTube,(b) => halfSize(b)+20)
        const tip = exact(chassis,point)
        return site && tip ? [{ site, tip }] : []
      }).sort((a,b) => a.site.distance-b.site.distance)
      const connection = candidates[0]
      if (!connection) return fail('Кронштейн «'+bracket.name+'» слишком далеко от рамы для условного крепления.')
      const target = mark(chassis,connection.site,prefix+'bracket'+bracket.id,'Условный стык кронштейна')
      connectors.push({ from:connection.tip.id,to:target,kind:'rigid',atFrom:connection.tip.position,atTo:connection.tip.position })
      disconnected.delete(bracket.id)
      warnings.push('Кронштейн «'+bracket.name+'» связан с рамой условно, только в расчёте.')
    }
    connectors.push({
      from:mark(swing,lower,prefix+'lower'+shock.id,'Нижнее ухо '+shock.name),
      to:mark(chassis,upper,prefix+'upper'+shock.id,'Верхнее ухо '+shock.name),
      kind:'spring', atFrom:lo, atTo:hi, rate,
    })
  }
  const axle = combinedAxleIds(arm.id)
  for (const i of [0,1] as const) {
    const at = frame.markers.axleCenters[i]
    const site = exact(swing,frame.markers.axleFrameSites[i])
    if (!site) return fail('Не найдено крепление опоры вала на раме маятника.')
    swing.nodes.push({ id:axle[i], position:at })
    swing.nodeLabels[axle[i]] = i===0 ? 'Вал · левая опора' : 'Вал · правая опора'
    connectors.push({ from:site.id,to:axle[i],kind:'rigid',atFrom:at,atTo:at })
  }
  if (disconnected.size === 0 && chassis.disconnectedParts.length > 0) {
    const i = warnings.findIndex((warning) => warning.startsWith('Несвязанных групп профилей:'))
    if (i !== -1) warnings.splice(i,1)
  }
  const displayBeam: FrameBeam = { id:prefix+'shaft', from:axle[0], to:axle[1],
    section:{kind:'round',diameter:1,wall:0}, fixture:true }
  return {
    ...chassis, warnings, nodes:[...chassis.nodes,...swing.nodes], beams:[...chassis.beams,...swing.beams],
    nodeLabels:{...chassis.nodeLabels,...swing.nodeLabels}, disconnectedParts:[...disconnected.values(),...swing.disconnectedParts],
    rig:{ axle, chassisNodes:new Set(chassis.nodes.map(({id}) => id)), displayBeam, connectors },
  }
}
