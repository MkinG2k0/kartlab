import type { Project } from '@/entities/project'
import { getCustomObjectDef } from '@/entities/project/catalog'
import type { CutMesh, Plan } from '@/entities/project/geometry'
import { cutPlanInputs, prepareCutPlan } from './cutPlanning'
import { manufacturingProject } from './manufacturingProject'

export type ExportFormat = 'json' | 'step' | 'glb' | 'stl'
export type ExportReadiness =
  | { ready: true }
  | {
      ready: false
      reason: 'unsupported' | 'busy' | 'preview' | 'empty' | 'pending' | 'cad-error' | 'missing-cuts' | 'missing-template'
      message: string
    }

export type ExportCadState = {
  cuts: ReadonlyMap<string, CutMesh>
  pending?: boolean
  warnings?: readonly string[]
  // The editor already has the authored plan; standalone exports can derive it.
  plan?: Plan
  hasPreview?: boolean
  busy?: boolean
}

export function normalizeExportFormat(format: string): ExportFormat | null {
  const normalized = format.trim().toLowerCase()
  return normalized === 'json' || normalized === 'step' || normalized === 'glb' || normalized === 'stl'
    ? normalized
    : null
}

/** One policy for the dialog, the editor/MCP adapter and the exporter itself. */
export function exportReadiness(project: Project, format: string, state: ExportCadState): ExportReadiness {
  const normalized = normalizeExportFormat(format)
  if (!normalized) return { ready: false, reason: 'unsupported', message: 'Неподдерживаемый формат экспорта: ' + format }
  if (state.busy) return { ready: false, reason: 'busy', message: 'Дождитесь завершения экспорта' }
  // JSON is a backup of the committed model, not the current preview or its CAD meshes.
  if (normalized === 'json') return { ready: true }
  if (state.hasPreview) return { ready: false, reason: 'preview', message: 'Сначала примените или отмените предварительное изменение' }
  const model = normalized === 'step' ? manufacturingProject(project) : project
  const input = cutPlanInputs(model)
  const visibleObjects = (project.objects ?? []).filter((object) => !object.hidden)
  if (!input.outputParts.length && !visibleObjects.length) {
    return { ready: false, reason: 'empty', message: 'Нет видимых деталей' }
  }
  if (state.pending) return { ready: false, reason: 'pending', message: 'Дождитесь завершения расчёта стыков' }
  // The missing-template placeholder is useful in the editor, but is not export geometry.
  const missingTemplate = visibleObjects.find((object) => object.type === 'custom' && !getCustomObjectDef(object.customId))
  if (missingTemplate) {
    const template = missingTemplate.customId ? ' «' + missingTemplate.customId + '»' : ' (идентификатор не указан)'
    return {
      ready: false,
      reason: 'missing-template',
      message: 'Для объекта «' + missingTemplate.name + '» не найден шаблон' + template + '. Добавьте его в библиотеку или скройте объект.',
    }
  }
  const plan = (model === project ? state.plan : undefined) ?? prepareCutPlan(input).plan
  const issue = state.warnings?.[0] ?? plan.issues[0]
  if (issue) return { ready: false, reason: 'cad-error', message: 'Перед экспортом исправьте ошибки в разделе «Стыки». ' + issue }
  // STEP rebuilds exact solids itself and rejects its own CAD failures. Mesh formats
  // must never replace a missing authored cut with the stock, untrimmed tube.
  if (normalized === 'glb' || normalized === 'stl') {
    const missing = input.outputParts.find((part) => plan.ends.has(part.id) && !state.cuts.has(part.id))
    if (missing) {
      return {
        ready: false,
        reason: 'missing-cuts',
        message: 'Не построена подрезка детали «' + missing.name + '». Пересчитайте стыки перед экспортом.',
      }
    }
  }
  return { ready: true }
}

export function assertExportReady(project: Project, format: string, state: ExportCadState): void {
  const result = exportReadiness(project, format, state)
  if (!result.ready) throw Error(result.message)
}
