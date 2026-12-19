import { useLayoutEffect, useRef, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import type { Project, SceneObject, Symmetry } from '@/entities/project'
import type { useProjectTransactions } from '@/features/edit-project'
import { assertExportReady, export3d, type useJoints } from '@/features/manufacturing'
import type { Settings, View } from '../lib/view'
import { createMcpCornerCommand } from './mcpCornerCommand'
import type { McpCadState, McpEditorApi } from './mcpEditorApi'
import { mcpInspectionCommands } from './mcpInspectionCommands'
import { useMcpEditorPort } from './useMcpEditorPort'

type Props = {
  committedProject: Project
  scene: Project
  objects: SceneObject[]
  tx: Pick<ReturnType<typeof useProjectTransactions>, 'assertIdle' | 'history' | 'kind'>
  cad: ReturnType<typeof useJoints>
  busy: string
  setBusy: (value: string) => void
  setStepProgress: (progress: number) => void
  settings: Settings
  workingSettings: Settings
  axisSettings: (next: Partial<Settings>, durable?: boolean) => void
  symmetry: Symmetry
  setSymmetry: (symmetry: Symmetry) => void
  selection: ReadonlySet<string>
  setSelection: (ids: Set<string>) => void
  viewport: RefObject<View | null>
  orientView: McpEditorApi['orient']
  inspection: Parameters<typeof mcpInspectionCommands>[0]
  commit: (change: Partial<Project>, fromMcp?: boolean) => void
  message: McpEditorApi['notify']
  history: (forward: boolean) => void
}

export function useEditorMcpCommands(
  registerMcpEditor: ((api: McpEditorApi | null) => void) | undefined,
  {
    committedProject,
    scene,
    objects,
    tx,
    cad,
    busy,
    setBusy,
    setStepProgress,
    settings,
    workingSettings,
    axisSettings,
    symmetry,
    setSymmetry,
    selection,
    setSelection,
    viewport,
    orientView,
    inspection,
    commit,
    message,
    history,
  }: Props,
) {
  const { assertIdle, history: undoStack, kind } = tx
  const cadSummary: McpCadState = {
    warnings: cad.warnings,
    pending: cad.pending,
    progress: cad.progress,
    planCount: cad.plan.count,
    mitres: cad.plan.mitres,
    notches: cad.plan.notches,
    caps: cad.plan.caps,
  }
  const lastCommittedCad = useRef(cadSummary)
  useLayoutEffect(() => {
    if (!kind) lastCommittedCad.current = cadSummary
  })

  const commitMcp: McpEditorApi['commit'] = (change) => flushSync(() => commit(change, true))
  useMcpEditorPort(registerMcpEditor, {
    assertNoPreview: assertIdle,
    getProject: () => committedProject,
    getCadState: () => (kind ? lastCommittedCad.current : cadSummary),
    commit: commitMcp,
    workspace: (params) => {
      const hasParams = Object.keys(params).length > 0
      if (hasParams) assertIdle()
      const { selection: requestedIds, symmetry: enabled, mirrorAxis, mirrorOrigin, ...patch } = params
      // An unqualified height refers to the plane reported by the workspace getter.
      const workingPatch =
        patch.height !== undefined && patch.plane === undefined ? { ...patch, plane: settings.plane } : patch
      const changesWorkingPlane = workingPatch.plane !== undefined
      const next = { ...(changesWorkingPlane ? workingSettings : settings), ...workingPatch }
      if (Math.abs(next.height) > 1e7 || next.step < 0.001 || next.step > 1e5) {
        throw Error('Проверьте высоту и шаг сетки')
      }
      if (
        requestedIds?.some(
          (id) => !scene.parts.some((part) => part.id === id) && !objects.some((obj) => obj.id === id),
        )
      ) {
        throw Error('Деталь не найдена')
      }
      const nextSymmetry = {
        enabled: enabled ?? symmetry.enabled,
        axis: mirrorAxis ?? symmetry.axis,
        origin: mirrorOrigin ?? symmetry.origin,
      }
      if (hasParams) {
        flushSync(() => {
          if (Object.keys(workingPatch).length) axisSettings(workingPatch, changesWorkingPlane)
          setSymmetry(nextSymmetry)
          if (requestedIds) setSelection(new Set(requestedIds))
        })
      }
      return { ...next, symmetry: nextSymmetry, selection: requestedIds ?? [...selection] }
    },
    exportModel: async (format) => {
      assertExportReady(committedProject, format, { ...cad, hasPreview: Boolean(kind), busy: Boolean(busy) })
      setBusy(format)
      setStepProgress(0)
      try {
        await export3d(committedProject, format, cad.cuts, setStepProgress, cad)
      } finally {
        setBusy('')
      }
    },
    fillet: createMcpCornerCommand(committedProject, assertIdle, commitMcp),
    ...mcpInspectionCommands(inspection, assertIdle),
    select: (ids) => {
      assertIdle()
      setSelection(ids)
    },
    orient: (view) => {
      assertIdle()
      flushSync(() => orientView(view))
    },
    frame: (focusSelected = true) => {
      assertIdle()
      viewport.current?.frame(focusSelected)
    },
    screenshot: () => viewport.current?.screenshot() ?? null,
    notify: message,
    undo: () => {
      assertIdle()
      history(false)
    },
    redo: () => {
      assertIdle()
      history(true)
    },
    getHistoryState: () => ({ undoCount: undoStack.undo.length, redoCount: undoStack.redo.length }),
  })
}
