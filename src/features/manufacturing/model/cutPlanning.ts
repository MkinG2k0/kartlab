import type { JointRule, Part, Project } from '@/entities/project'
import { planJoints } from '@/entities/project/geometry'

export type CutPlanningMode = 'authored' | 'suggested'
export const DEFAULT_REPORT_CUT_MODE: CutPlanningMode = 'suggested'

type CutProject = Pick<Project, 'parts' | 'joints'>

/** The output set is not necessarily the set of members that shape it. */
export function cutPlanInputs(project: CutProject, mode: CutPlanningMode = 'authored') {
  const visible = cutOutputParts(project.parts)
  const rules = project.joints ?? []
  if (mode === 'authored') {
    // STEP and the editor have always kept hidden members as cutter context.
    return { mode, contextParts: project.parts, outputParts: visible, rules }
  }

  // Preserve the historic report suggestion: visible structural members only,
  // with an implicit auto rule unless the author already supplied a global rule.
  const structural = visible.filter((part) => !part.route)
  const implicitRule: JointRule = { mode: 'auto', gap: 0, caps: false }
  return {
    mode,
    contextParts: structural,
    outputParts: structural,
    rules: rules.some((rule) => !rule.ids) ? rules : [implicitRule, ...rules],
  }
}

export function prepareCutPlan(input: ReturnType<typeof cutPlanInputs>) {
  return { ...input, plan: planJoints(input.contextParts, input.rules) }
}

export function cutOutputParts<T extends Pick<Part, 'hidden'>>(parts: T[]) {
  return parts.filter((part) => !part.hidden)
}
