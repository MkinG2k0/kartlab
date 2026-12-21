import type { Part, Project, SceneObject } from '@/entities/project'
import { deviceWorkspaceStorage, type ProjectWorkspaceStorage } from '@/entities/project/workspace'

export type AssemblyItemKind = 'part' | 'object'

export type AssemblyStep = {
  id: string
  kind: AssemblyItemKind
  name: string
  color: string
  groupKey: string
  groupTitle: string
  stepIndex: number
  part?: Part
  object?: SceneObject
}

export type AssemblyGroup = {
  key: string
  title: string
  isUserGroup: boolean
  steps: AssemblyStep[]
}

export type AssemblyPlan = {
  groups: AssemblyGroup[]
  steps: AssemblyStep[]
  byId: Map<string, AssemblyStep>
}

export type AssemblyProgress = {
  doneIds: string[]
  currentId: string | null
  ghostFuture: boolean
  autoFocus: boolean
}

export const UNGROUPED_KEY = '__ungrouped__'
export const ROUTE_GROUP_KEY = '__route__'
export const PRIMITIVE_GROUP_KEY = '__primitive__'
export const OBJECT_GROUP_KEY = '__object__'

export function defaultAssemblyProgress(): AssemblyProgress {
  return {
    doneIds: [],
    currentId: null,
    ghostFuture: true,
    autoFocus: false,
  }
}

export function loadAssemblyProgress(projectId: string, storage: ProjectWorkspaceStorage = deviceWorkspaceStorage): AssemblyProgress {
  try {
    const raw = storage.read('assembly', projectId)
    if (!raw) return defaultAssemblyProgress()
    const parsed = JSON.parse(raw) as Partial<AssemblyProgress>
    return {
      doneIds: Array.isArray(parsed.doneIds)
        ? parsed.doneIds.filter((x): x is string => typeof x === 'string')
        : [],
      currentId: typeof parsed.currentId === 'string' ? parsed.currentId : null,
      ghostFuture: typeof parsed.ghostFuture === 'boolean' ? parsed.ghostFuture : true,
      autoFocus: typeof parsed.autoFocus === 'boolean' ? parsed.autoFocus : false,
    }
  } catch {
    return defaultAssemblyProgress()
  }
}

export function saveAssemblyProgress(projectId: string, progress: AssemblyProgress, storage: ProjectWorkspaceStorage = deviceWorkspaceStorage) {
  const serialized = JSON.stringify(progress)
  if (storage !== deviceWorkspaceStorage && !storage.read('assembly', projectId) &&
      serialized === JSON.stringify(defaultAssemblyProgress())) return
  storage.write('assembly', projectId, serialized)
}

export function buildAssemblyPlan(project: Project): AssemblyPlan {
  const objects = project.objects ?? []
  const groups: AssemblyGroup[] = []
  const steps: AssemblyStep[] = []
  const byId = new Map<string, AssemblyStep>()

  const pushGroup = (
    key: string,
    title: string,
    isUserGroup: boolean,
    partList: Part[],
    objList: SceneObject[],
  ) => {
    const groupSteps: AssemblyStep[] = []
    for (const part of partList) {
      if (part.hidden) continue
      const step: AssemblyStep = {
        id: part.id,
        kind: 'part',
        name: part.name,
        color: part.color,
        groupKey: key,
        groupTitle: title,
        stepIndex: steps.length,
        part,
      }
      steps.push(step)
      groupSteps.push(step)
      byId.set(step.id, step)
    }
    for (const object of objList) {
      if (object.hidden) continue
      const step: AssemblyStep = {
        id: object.id,
        kind: 'object',
        name: object.name,
        color: object.color,
        groupKey: key,
        groupTitle: title,
        stepIndex: steps.length,
        object,
      }
      steps.push(step)
      groupSteps.push(step)
      byId.set(step.id, step)
    }
    if (groupSteps.length > 0) {
      groups.push({ key, title, isUserGroup, steps: groupSteps })
    }
  }

  for (const [id, name] of Object.entries(project.groups)) {
    pushGroup(
      id,
      name,
      true,
      project.parts.filter((x) => x.group === id),
      objects.filter((o) => o.group === id),
    )
  }

  pushGroup(
    UNGROUPED_KEY,
    'Без группы',
    false,
    project.parts.filter((x) => !x.group && !x.route),
    [],
  )
  pushGroup(
    ROUTE_GROUP_KEY,
    'Магистрали',
    false,
    project.parts.filter((x) => !x.group && Boolean(x.route)),
    [],
  )
  pushGroup(
    PRIMITIVE_GROUP_KEY,
    'Примитивы',
    false,
    [],
    objects.filter((o) => !o.group && o.category === 'primitive'),
  )
  pushGroup(
    OBJECT_GROUP_KEY,
    'Объекты',
    false,
    [],
    objects.filter((o) => !o.group && (o.category === 'object' || o.category === 'custom')),
  )

  return { groups, steps, byId }
}

export function resolveCurrentStepId(
  plan: AssemblyPlan,
  currentId: string | null,
  doneSet: Set<string>,
): string | null {
  if (!plan.steps.length) return null
  if (currentId && plan.byId.has(currentId)) return currentId
  const firstPending = plan.steps.find((s) => !doneSet.has(s.id))
  return firstPending ? firstPending.id : plan.steps[0].id
}

export function findNextPendingStepId(
  plan: AssemblyPlan,
  afterStepId: string | null,
  doneSet: Set<string>,
): string | null {
  if (!plan.steps.length) return null
  const curIdx = afterStepId ? (plan.byId.get(afterStepId)?.stepIndex ?? -1) : -1
  for (let i = curIdx + 1; i < plan.steps.length; i++) {
    if (!doneSet.has(plan.steps[i].id)) return plan.steps[i].id
  }
  for (let i = 0; i <= curIdx; i++) {
    if (i < plan.steps.length && !doneSet.has(plan.steps[i].id)) return plan.steps[i].id
  }
  if (curIdx >= 0 && curIdx + 1 < plan.steps.length) return plan.steps[curIdx + 1].id
  return plan.steps[0].id
}
