import { centers } from '@/entities/project/catalog'
import { chainEnds, driveTarget, wheelPitch } from '@/entities/project'
import { analyzeChainDiagnostics, formatChainDiagnostic } from './chainDiagnostics'
import type { ObjectLink, SceneObject } from '@/entities/project'

const wheels = ['rear_axle', 'sprocket']
const shafts = ['gearbox', 'engine']

export function driveInfo(objects: SceneObject[], links: ObjectLink[] = [], id?: string) {
  const byId = new Map(objects.map((o) => [o.id, o]))
  const chains = objects
    .filter((o) => o.type === 'chain' && (!id || o.id === id))
    .map((o) => {
      const params = o.params
      const points = chainEnds(o)
      const mates = centers.map((label) => {
        const target = driveTarget(links, o.id, label)
        return target ? byId.get(target.id) : undefined
      })
      const analysis = analyzeChainDiagnostics(o, mates)
      const path = analysis.path
      const warnings = analysis.diagnostics.map((d) => formatChainDiagnostic(d, 'mcp'))
      const ends = centers.map((label, i) => {
        const target = driveTarget(links, o.id, label)
        const obj = target && byId.get(target.id)
        const teeth = obj?.params.teeth ?? obj?.params.sprocketTeeth
        return {
          label,
          point: points[i].toArray(),
          diameterMm: i ? params.diameterB : params.diameterA,
          targetId: obj?.id ?? null,
          targetName: obj?.name,
          teeth,
        }
      })
      const [a, b] = ends.map((end) => end.teeth)
      return {
        id: o.id,
        name: o.name,
        ends,
        ratio: a && b ? b / a : null,
        centerDistanceMm: params.centerDistance,
        pitchMm: params.pitch,
        automatic: params.length === 0,
        targetMm: path.target,
        tautMm: path.minimum,
        lengthMm: path.length,
        linkCount: path.count,
        sagMm: path.sag,
        warnings,
        diagnostics: analysis.diagnostics,
        alignment: {
          angleDeg: analysis.angleDeg,
          offsetMm: analysis.offsetMm,
          tolerance: analysis.tolerance,
        },
      }
    })
  const sprockets = objects
    .filter(
      (o) =>
        wheels.includes(o.type) &&
        (!id || o.id === id || chains.some((c) => c.ends.some((e) => e.targetId === o.id))),
    )
    .map((o) => {
      const shaft = objects.find(
        (s) =>
          shafts.includes(s.type) &&
          links.some(
            (l) => (l.a.id === o.id && l.b.id === s.id) || (l.b.id === o.id && l.a.id === s.id),
          ),
      )
      return {
        id: o.id,
        name: o.name,
        type: o.type,
        teeth: o.params.teeth ?? o.params.sprocketTeeth,
        pitchMm: wheelPitch(o),
        shaftId: shaft?.id ?? null,
        shaftName: shaft?.name,
        warnings:
          o.type === 'sprocket' && shaft && shaft.params.shaftDiameter !== o.params.boreDiameter
            ? ['Посадочный диаметр отличается от диаметра вала']
            : [],
      }
    })
  if (id && !chains.length && !sprockets.length) throw Error('Цепь или звезда не найдена')
  return { chains, sprockets }
}
