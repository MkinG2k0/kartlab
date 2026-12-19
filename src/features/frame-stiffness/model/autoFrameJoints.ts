import { Vector3 } from 'three'
import { contactParameters, contactSpan } from './frameContact'
import type { FrameBeam, FrameNode, Vec3 } from './solveFrameStiffness'

const mergeDistance = 0.08
type Cut = { t: number; id: string; point: Vec3 }
type Source = { id: string; name: string; beamIds: string[] }

export function autoFrameJoints(
  nodes: FrameNode[], beams: FrameBeam[], labels: Record<string, string>, sources: Source[],
) {
  const nodeById = new Map(nodes.map((node) => [node.id, node]))
  const sourceByBeam = new Map(sources.flatMap((source) => source.beamIds.map((id) => [id, source] as const)))
  const aliases = new Map<string, string>()
  function root(id: string): string {
    let current = id
    while (aliases.has(current)) current = aliases.get(current)!
    while (id !== current) {
      const next = aliases.get(id)!
      aliases.set(id, current)
      id = next
    }
    return current
  }
  function join(a: string, b: string) {
    const x = root(a), y = root(b)
    if (x === y) return false
    // Pick an original CAD anchor as the reference if possible.
    if (x.startsWith('joint:') && !y.startsWith('joint:')) aliases.set(x, y)
    else aliases.set(y, x)
    return true
  }
  const spans = beams.map((beam) => {
    const first = nodeById.get(beam.from)!, last = nodeById.get(beam.to)!
    const geometry = contactSpan(beam, first.position, last.position)
    const cuts: Cut[] = [{ id: first.id, t: 0, point: first.position }, { id: last.id, t: 1, point: last.position }]
    return { beam, geometry, cuts, length: geometry.a.distanceTo(geometry.b) }
  })
  let jointCount = 0
  function cut(span: typeof spans[number], t: number) {
    const existing = span.cuts.find((c) => Math.abs(c.t - t) * span.length < mergeDistance)
    if (existing) return existing.id
    const id = 'joint:' + span.beam.id + ':' + span.cuts.length
    const point = span.geometry.a.clone().lerp(span.geometry.b, t).toArray()
    span.cuts.push({ t, id, point })
    nodeById.set(id, { id, position: point })
    labels[id] = (sourceByBeam.get(span.beam.id)?.name ?? span.beam.id) + ' · автостык'
    return id
  }
  for (let i = 0; i < spans.length; i++) {
    const a = spans[i]
    for (let j = i + 1; j < spans.length; j++) {
      const b = spans[j]
      if (sourceByBeam.get(a.beam.id) === sourceByBeam.get(b.beam.id)) continue
      if ([a.beam.from, a.beam.to].some((id) => id === b.beam.from || id === b.beam.to)) continue
      const contact = contactParameters(a.geometry, b.geometry)
      if (contact && join(cut(a, contact[0]), cut(b, contact[1]))) jointCount++
    }
  }
  if (!jointCount) return { nodes, beams, sources, jointCount }
  const resultBeams: FrameBeam[] = []
  const sourceMap = new Map(sources.map((source) => [source.id, { ...source, beamIds: [] as string[] }]))
  const used = new Set<string>()
  for (const { beam, cuts } of spans) {
    cuts.sort((a, b) => a.t - b.t)
    for (let i = 1; i < cuts.length; i++) {
      const a = cuts[i - 1], b = cuts[i]
      const from = root(a.id), to = root(b.id)
      if (from === to) continue
      const id = i === 1 ? beam.id : beam.id + ':split:' + (i - 1)
      const ends = new Vector3(...nodeById.get(from)!.position).distanceToSquared(new Vector3(...a.point)) > 1e-12 ||
        new Vector3(...nodeById.get(to)!.position).distanceToSquared(new Vector3(...b.point)) > 1e-12
        ? [a.point, b.point] as const : undefined
      resultBeams.push({ ...beam, id, from, to, ...(ends ? { ends } : {}) })
      used.add(from)
      used.add(to)
      const source = sourceByBeam.get(beam.id)!
      sourceMap.get(source.id)!.beamIds.push(id)
    }
  }
  for (const id of aliases.keys()) {
    const to = root(id)
    if (!used.has(to) || !labels[id] || labels[to]?.includes(labels[id])) continue
    const combined = labels[to] + ' / ' + labels[id]
    if (combined.length < 190) labels[to] = combined
  }
  return {
    nodes: [...nodeById.values()].filter((node) => used.has(node.id)), beams: resultBeams,
    sources: [...sourceMap.values()].filter((source) => source.beamIds.length), jointCount,
  }
}
