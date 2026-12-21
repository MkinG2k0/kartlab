import { useEffect, useMemo, useState } from 'react'
import { useProjectWorkspace } from '@/entities/project/workspace'
import type { Project, SceneObject } from '@/entities/project'
import {
  buildAssemblyPlan, findNextPendingStepId, loadAssemblyProgress, resolveCurrentStepId,
  saveAssemblyProgress, type AssemblyProgress, type AssemblyStep,
} from '@/features/assemble-project'
import { buildProjectReport, type PartReport } from '@/features/manufacturing'

interface AssemblyIntegration {
  project: Project
  objects: SceneObject[]
  showTree(): void
  revealStep(step: AssemblyStep, options?: { activateSelectionTool?: boolean; focus?: boolean }): void
  message(text: string): void
}

export function useAssemblyWalkthrough({ project: p, objects, showTree, revealStep, message }: AssemblyIntegration) {
  const workspace = useProjectWorkspace()
  const [assemblyOpen, setAssemblyOpen] = useState(false)
  const [assemblyProgress, setAssemblyProgress] = useState<AssemblyProgress>(() =>
    loadAssemblyProgress(p.id, workspace),
  )
  const assemblyPlan = useMemo(
    () => buildAssemblyPlan({ ...p, objects }),
    [p.parts, objects, p.groups],
  )
  const assemblyDoneSet = useMemo(
    () => new Set(assemblyProgress.doneIds.filter((id) => assemblyPlan.byId.has(id))),
    [assemblyProgress.doneIds, assemblyPlan.byId],
  )
  const currentAssemblyId = useMemo(
    () => resolveCurrentStepId(assemblyPlan, assemblyProgress.currentId, assemblyDoneSet),
    [assemblyPlan, assemblyProgress.currentId, assemblyDoneSet],
  )
  const currentAssemblyStep = currentAssemblyId ? (assemblyPlan.byId.get(currentAssemblyId) ?? null) : null
  const assemblySummary = useMemo(
    () => ({ done: assemblyDoneSet.size, total: assemblyPlan.steps.length }),
    [assemblyDoneSet.size, assemblyPlan.steps.length],
  )
  const assemblyPct =
    assemblySummary.total > 0 ? Math.round((assemblySummary.done / assemblySummary.total) * 100) : 0
  const assemblyReportById = useMemo(() => {
    if (!assemblyOpen) return new Map<string, PartReport>()
    // Assembly progress still addresses the editable source parts.
    const rep = buildProjectReport(p, 10, undefined, undefined, { physicalMirrors: false })
    return new Map(rep.parts.map((item) => [item.id, item]))
  }, [assemblyOpen, p])
  const assemblyVisual = useMemo(
    () =>
      assemblyOpen
        ? {
            active: true,
            currentId: currentAssemblyStep?.id,
            doneIds: assemblyDoneSet,
            ghostFuture: assemblyProgress.ghostFuture,
          }
        : undefined,
    [assemblyOpen, currentAssemblyStep?.id, assemblyDoneSet, assemblyProgress.ghostFuture],
  )
  useEffect(() => {
    saveAssemblyProgress(p.id, assemblyProgress, workspace)
  }, [p.id, assemblyProgress])
  const jumpToAssemblyStep = (id: string, focusCamera = assemblyProgress.autoFocus) => {
    const step = assemblyPlan.byId.get(id)
    if (!step) return
    setAssemblyProgress((prev) => ({ ...prev, currentId: id }))
    revealStep(step, { activateSelectionTool: true, focus: focusCamera })
  }
  const closeAssembly = () => setAssemblyOpen(false)
  const startAssembly = () => {
    setAssemblyOpen(true)
    showTree()
    if (currentAssemblyStep) revealStep(currentAssemblyStep)
  }
  const completeAndAdvanceAssembly = () => {
    if (!currentAssemblyStep) return
    const nextDone = new Set(assemblyProgress.doneIds)
    nextDone.add(currentAssemblyStep.id)
    const nextId = findNextPendingStepId(assemblyPlan, currentAssemblyStep.id, nextDone)
    setAssemblyProgress((prev) => ({ ...prev, doneIds: [...nextDone], currentId: nextId }))
    if (nextId) {
      const step = assemblyPlan.byId.get(nextId)
      if (step) revealStep(step, { focus: assemblyProgress.autoFocus })
    }
    if (nextDone.size === assemblyPlan.steps.length && assemblyPlan.steps.length > 0) {
      message('Вся рама собрана!')
    }
  }
  const toggleAssemblyStepDone = (id: string) => {
    const step = assemblyPlan.byId.get(id)
    if (!step) return
    const nextDone = new Set(assemblyProgress.doneIds)
    let nextCurrent = currentAssemblyStep?.id ?? id
    if (nextDone.has(id)) {
      nextDone.delete(id)
      nextCurrent = id
    } else {
      nextDone.add(id)
      if (id === currentAssemblyStep?.id) {
        nextCurrent = findNextPendingStepId(assemblyPlan, id, nextDone) ?? id
      }
    }
    setAssemblyProgress((prev) => ({ ...prev, doneIds: [...nextDone], currentId: nextCurrent }))
    const nextStep = nextCurrent ? assemblyPlan.byId.get(nextCurrent) : undefined
    if (nextStep) revealStep(nextStep, { focus: assemblyProgress.autoFocus })
  }
  const toggleAssemblyGroupDone = (groupKey: string) => {
    const grp = assemblyPlan.groups.find((g) => g.key === groupKey)
    if (!grp || !grp.steps.length) return
    const allGroupDone = grp.steps.every((s) => assemblyDoneSet.has(s.id))
    const nextDone = new Set(assemblyProgress.doneIds)
    let nextCurrent = currentAssemblyStep?.id ?? null
    if (allGroupDone) {
      for (const s of grp.steps) nextDone.delete(s.id)
      nextCurrent = grp.steps[0].id
    } else {
      for (const s of grp.steps) nextDone.add(s.id)
      if (currentAssemblyStep?.groupKey === groupKey) {
        nextCurrent = findNextPendingStepId(assemblyPlan, grp.steps.at(-1)!.id, nextDone)
      }
    }
    setAssemblyProgress((prev) => ({ ...prev, doneIds: [...nextDone], currentId: nextCurrent }))
    const nextStep = nextCurrent ? assemblyPlan.byId.get(nextCurrent) : undefined
    if (nextStep) revealStep(nextStep, { focus: assemblyProgress.autoFocus })
  }
  const stepAssemblyBy = (delta: number) => {
    if (!assemblyPlan.steps.length) return
    const curIdx = currentAssemblyStep?.stepIndex ?? 0
    const nextIdx = Math.max(0, Math.min(assemblyPlan.steps.length - 1, curIdx + delta))
    jumpToAssemblyStep(assemblyPlan.steps[nextIdx].id)
  }
  const jumpToNextAssemblyGroup = () => {
    if (assemblyPlan.groups.length <= 1 || !currentAssemblyStep) return
    const gIdx = assemblyPlan.groups.findIndex((g) => g.key === currentAssemblyStep.groupKey)
    const nextGrp = assemblyPlan.groups[(gIdx + 1) % assemblyPlan.groups.length]
    const target = nextGrp.steps.find((s) => !assemblyDoneSet.has(s.id)) ?? nextGrp.steps[0]
    if (target) jumpToAssemblyStep(target.id)
  }
  const resetAssemblyProgress = () => {
    const firstId = assemblyPlan.steps[0]?.id ?? null
    setAssemblyProgress((prev) => ({ ...prev, doneIds: [], currentId: firstId }))
    if (firstId) {
      const step = assemblyPlan.byId.get(firstId)
      if (step) revealStep(step)
    }
    message('Прогресс сборки сброшен')
  }
  return {
    assemblyOpen, assemblyProgress, setAssemblyProgress,
    assemblyPlan, assemblyDoneSet, currentAssemblyStep, assemblySummary, assemblyPct,
    assemblyReportById, assemblyVisual,
    startAssembly, closeAssembly, jumpToAssemblyStep, stepAssemblyBy, jumpToNextAssemblyGroup,
    completeAndAdvanceAssembly, toggleAssemblyStepDone, toggleAssemblyGroupDone, resetAssemblyProgress,
  }
}
