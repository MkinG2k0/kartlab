import { Quaternion } from 'three'
import { segments, sideAxes, validPart, vec, xyz, type Part, type Project } from '@/entities/project'
import { projectContinuousMirrors } from '@/entities/project/geometry'
import { autoFrameJoints } from './autoFrameJoints'
import { MAX_STIFFNESS_BEAMS, type FrameBeam, type FrameNode, type FrameSection } from './solveFrameStiffness'

export type DisconnectedPart = { id: string; name: string; beamIds: string[] }

export type FrameModel =
  | { ok: true; nodes: FrameNode[]; beams: FrameBeam[]; nodeLabels: Record<string, string>; warnings: string[]; disconnectedParts: DisconnectedPart[]; autoJointCount: number }
  | { ok: false; error: string; warnings: string[] }

const COINCIDENT_MM = 1e-6
const anchorId = (partId: string, index: number) => JSON.stringify([partId, index])
const partList = (parts: Part[]) =>
  parts.slice(0, 4).map((part) => part.name || part.id).join(', ') +
  (parts.length > 4 ? ` и ещё ${parts.length - 4}` : '')

class Components {
  private readonly parent = new Map<string, string>()
  private readonly ranks = new Map<string, number>()

  root(id: string): string {
    const parent = this.parent.get(id)
    if (parent === undefined) return id
    const root = this.root(parent)
    this.parent.set(id, root)
    return root
  }

  join(a: string, b: string) {
    const x = this.root(a)
    const y = this.root(b)
    if (x === y) return
    const rankX = this.ranks.get(x) ?? 0
    const rankY = this.ranks.get(y) ?? 0
    if (rankX < rankY) this.parent.set(x, y)
    else {
      this.parent.set(y, x)
      if (rankX === rankY) this.ranks.set(x, rankX + 1)
    }
  }
}

export function buildFrameModel(project: Project, autoJoin = true): FrameModel {
  // Presentation settings must not change the structural model.
  const parts = project.parts.filter((part) => !part.route)
  const warnings: string[] = []
  const fail = (error: string): FrameModel => ({ ok: false, error, warnings })
  if (!parts.length) return fail('В проекте нет профилей рамы.')

  const invalid = parts.filter((part) => !validPart(part))
  if (invalid.length) return fail(`Некорректная геометрия профилей: ${partList(invalid)}.`)
  if (new Set(parts.map((part) => part.id)).size !== parts.length) {
    return fail('У профилей рамы есть повторяющиеся идентификаторы.')
  }
  const curved = parts.filter((part) => segments(part).some((span) => span.length !== 2))
  if (curved.length) {
    return fail(`Первая версия считает только прямые участки. Есть кривые в профилях: ${partList(curved)}.`)
  }

  if (parts.some((part) => part.hidden)) warnings.push('Скрытые профили рамы включены в расчёт.')
  if (parts.some((part) => part.knots?.some((knot) => knot.cut) || part.corners?.length) || project.joints?.length) {
    warnings.push('Подрезки и местное изменение сечения у стыков не учитываются.')
  }

  const routeIds = new Set(project.parts.filter((part) => part.route).map((part) => part.id))
  type Anchor = { node: FrameNode; label: string }
  const anchors = new Map<string, Anchor>()
  for (const part of parts) {
    part.pts.forEach((point, index) => {
      const id = anchorId(part.id, index)
      anchors.set(id, { node: { id, position: [...point] }, label: `${part.name || part.id} · узел ${index + 1}` })
    })
  }
  const welds = new Components()
  for (const pin of project.pins ?? []) {
    const tied: Anchor[] = []
    for (const ref of pin.nodes) {
      if (routeIds.has(ref.part)) continue
      const anchor = anchors.get(anchorId(ref.part, ref.index))
      if (!anchor) return fail('В проекте есть привязка без соответствующего узла рамы. Проверьте привязки.')
      if (!tied.some(({ node }) => node.id === anchor.node.id)) tied.push(anchor)
    }
    const [first, ...others] = tied
    for (const anchor of others) {
      if (vec([...first.node.position]).distanceTo(vec([...anchor.node.position])) > COINCIDENT_MM) {
        return fail(`Привязанные точки не совпадают: ${first.label} и ${anchor.label}. Проверьте их в редакторе.`)
      }
      welds.join(first.node.id, anchor.node.id)
    }
  }
  // Keep the editable half-node IDs and all authored pins. A physically
  // continuous mirror seam shares the same beam node, just like a rigid pin.
  for (const { seams } of projectContinuousMirrors(project).byPhysicalId.values()) {
    for (const { refs: [a, b] } of seams) {
      welds.join(anchorId(a.part, a.index), anchorId(b.part, b.index))
    }
  }
  const nodes: FrameNode[] = []
  const labels = new Map<string, string[]>()
  for (const [id, anchor] of anchors) {
    const root = welds.root(id)
    const existing = labels.get(root)
    if (existing) existing.push(anchor.label)
    else {
      nodes.push(anchors.get(root)!.node)
      labels.set(root, [anchor.label])
    }
  }
  const nodeLabels = Object.fromEntries([...labels].map(([id, names]) => [
    id, names.length > 2 ? `${names.slice(0, 2).join(' / ')} и ещё ${names.length - 2}` : names.join(' / '),
  ]))

  const beams: FrameBeam[] = []
  const spansByPart: DisconnectedPart[] = []
  for (const part of parts) {
    const spans = segments(part)
    const beamIds: string[] = []
    const axes = spans.map(([a, b]) => vec(b).sub(vec(a)).normalize())
    const section: FrameSection = part.round
      ? { kind: 'round', diameter: part.w, wall: part.t }
      : { kind: 'rect', width: part.w, height: part.h, wall: part.t }
    const up = sideAxes(part, axes[0]).v
    const initialUp = up.clone()
    const orientation = new Quaternion()
    for (let i = 0; i < spans.length; i++) {
      if (i > 0) up.applyQuaternion(orientation.setFromUnitVectors(axes[i - 1], axes[i]))
      const from = welds.root(anchorId(part.id, i))
      const to = welds.root(anchorId(part.id, (i + 1) % part.pts.length))
      if (from === to) return fail(`У профиля «${part.name}» привязка схлопнула участок в одну точку.`)
      const id = anchorId(part.id, i)
      beams.push({ id, from, to, section, up: xyz(up) })
      beamIds.push(id)
    }
    spansByPart.push({ id: part.id, name: part.name || part.id, beamIds })
    // A non-planar closed sweep can distribute its end-frame mismatch along each span.
    // Constant-orientation beams cannot reproduce this for a rectangular section.
    if (part.closed && !part.round && part.w !== part.h) {
      up.applyQuaternion(orientation.setFromUnitVectors(axes.at(-1)!, axes[0]))
      if (up.distanceTo(initialUp) > 1e-6) {
        return fail(`Замкнутый профиль «${part.name}» с переменным поворотом сечения пока не поддерживается.`)
      }
    }
  }
  const useAutoJoints = autoJoin && beams.length <= MAX_STIFFNESS_BEAMS
  if (autoJoin && !useAutoJoints) warnings.push('Автостыки пропущены: слишком много участков для расчёта.')
  const mesh = useAutoJoints ? autoFrameJoints(nodes, beams, nodeLabels, spansByPart)
    : { nodes, beams, sources: spansByPart, jointCount: 0 }
  const connectivity = new Components()
  for (const { from, to } of mesh.beams) connectivity.join(from, to)
  const beamComponents = new Map(mesh.beams.map((beam) => [beam.id, connectivity.root(beam.from)]))
  const componentSizes = new Map<string, number>()
  for (const root of beamComponents.values()) componentSizes.set(root, (componentSizes.get(root) ?? 0) + 1)
  const islands = componentSizes.size
  let disconnectedParts: DisconnectedPart[] = []
  if (islands > 1) {
    // When the two biggest groups are tied, there is no unambiguous main frame.
    const [main, second] = [...componentSizes].sort((a, b) => b[1] - a[1])
    disconnectedParts = main[1] === second[1] ? mesh.sources
      : mesh.sources.filter((part) => beamComponents.get(part.beamIds[0]) !== main[0])
    warnings.push(
      `Несвязанных групп профилей: ${islands}. Для расчёта соедините нужные узлы командой «Привязать точки» в редакторе. ${useAutoJoints ? 'Трубы с зазором или пересечением только на экране остаются раздельными.' : 'Использованы только заданные связи.'}`,
    )
  }
  return {
    ok: true, nodes: mesh.nodes, beams: mesh.beams, nodeLabels, warnings, disconnectedParts, autoJointCount: mesh.jointCount,
  }
}
