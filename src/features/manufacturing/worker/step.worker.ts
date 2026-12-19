import init from 'replicad-opencascadejs'
import wasm from 'replicad-opencascadejs/wasm?url'
import { setOC, makeCompound, type Shape3D } from 'replicad'
import { builder, buildSceneObjectCad } from './cad'
import { setCustomObjectRegistry } from '@/entities/project/catalog'
import { planJoints, type CadResult } from '@/entities/project/geometry'
import { cutOutputParts } from '../model/cutPlanning'
import type { Part, JointRule, SceneObject, CustomObjectDef } from '@/entities/project'

self.onmessage = async ({
  data,
}: {
  data: {
    parts: Part[]
    objects?: SceneObject[]
    rules: JointRule[]
    step: boolean
    changed?: Set<string>
    customObjects?: CustomObjectDef[]
    cutContours?: boolean
    objectContextParts?: Part[]
  }
}) => {
  let current = ''
  try {
    setCustomObjectRegistry(data.customObjects ?? [])
    setOC(await init({ locateFile: () => wasm }))
    const { parts, objects = [], rules, step } = data
    const plan = planJoints(parts, rules)
    const build = builder(parts, plan)
    const jobs = step
      ? cutOutputParts(parts)
      : parts.filter((p) => plan.ends.has(p.id) && (!data.changed || data.changed.has(p.id)))
    const objJobs = step ? objects.filter((o) => !o.hidden) : []
    const totalCount = Math.max(1, jobs.length + objJobs.length)
    const result: CadResult = { meshes: new Map(), warnings: [...plan.issues] }
    const solids: Shape3D[] = []
    for (const [index, p] of jobs.entries()) {
      current = p.name
      try {
        const body = build(p)
        if (step) solids.push(body)
        else {
          const { vertices, normals, triangles } = body.mesh({ tolerance: 0.025, angularTolerance: 0.12 })
          if (!triangles.length || !vertices.every(Number.isFinite)) throw Error('Пустая сетка')
          result.meshes.set(p.id, { vertices, normals, triangles })
          if (data.cutContours && plan.ends.get(p.id)?.some((end) => end.cutters?.length)) {
            result.meshes.get(p.id)!.cutEdges = body.meshEdges({ tolerance: 0.02, angularTolerance: 0.08 }).lines
          }
        }
      } catch (e) {
        const reason =
          e instanceof Error && /^[А-Я]/.test(e.message)
            ? e.message
            : 'Проверьте угол, сечение и радиус изгиба'
        result.warnings.push('«' + current + '» — ' + reason)
      }
      self.postMessage({ progress: Math.round(((index + 1) * 100) / totalCount) })
    }
    for (const [index, o] of objJobs.entries()) {
      current = o.name
      try {
        solids.push(buildSceneObjectCad(o, data.objectContextParts ?? parts))
      } catch (e) {
        const reason =
          e instanceof Error && /^[А-Я]/.test(e.message) ? e.message : 'Не удалось построить объект для STEP'
        result.warnings.push('«' + current + '» — ' + reason)
      }
      self.postMessage({ progress: Math.round(((jobs.length + index + 1) * 100) / totalCount) })
    }
    if (step && !result.warnings.length) result.blob = makeCompound(solids).blobSTEP()
    self.postMessage({ result })
  } catch {
    self.postMessage({
      error: current
        ? 'Не удалось построить модель. Проверьте деталь «' + current + '».'
        : 'Не удалось запустить OpenCascade',
    })
  }
}
