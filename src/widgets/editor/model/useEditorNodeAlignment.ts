import { useEffect, useState } from 'react'
import type { Part, PinRef, Project, SceneObject } from '@/entities/project'
import { alignPartNode, nodeAlignmentAnchors } from '@/features/edit-project'
import type { Plane } from '@/shared/lib/viewport'
import type { MoveTarget, Tool } from '../lib/view'
import type { EditorPickMode } from '../ui/EditorStageHint'

type AlignmentInputs = {
  p: Project
  objects: SceneObject[]
  single?: Part
  active: number
  selectedNodeCount: number
  tool: Tool
  moveTarget: MoveTarget
  pickMode: EditorPickMode
  setPickMode: (value: EditorPickMode) => void
  assemblyOpen: boolean
  inspectOpen: boolean
  measuring: boolean
  hasPreview: boolean
  rotating: boolean
  noGL: boolean
  commit: (change: Partial<Project>) => void
  message: (value: string) => void
  clearViewport: () => void
}

export function useEditorNodeAlignment({
  p, objects, single, active, selectedNodeCount, tool, moveTarget, pickMode, setPickMode,
  assemblyOpen, inspectOpen, measuring, hasPreview, rotating, noGL, commit, message, clearViewport,
}: AlignmentInputs) {
  const [nodeAlignment, setNodeAlignment] = useState<{ plane: Plane; source: PinRef; revision: number }>()
  const canAlignNode = Boolean(
    single && tool === 'select' && moveTarget === 'node' && selectedNodeCount === 1 &&
      nodeAlignmentAnchors(single).includes(active) && !assemblyOpen && !inspectOpen && !measuring &&
      !hasPreview && !rotating && !noGL,
  )
  const activeAlignment =
    pickMode === 'alignNode' && canAlignNode && nodeAlignment &&
      nodeAlignment.source.part === single?.id && nodeAlignment.source.index === active &&
      nodeAlignment.revision === p.date
      ? nodeAlignment
      : undefined
  const scenePickMode = pickMode === 'alignNode' && !activeAlignment ? '' : pickMode
  useEffect(() => {
    if (pickMode === 'alignNode' && !activeAlignment) setPickMode('')
  }, [pickMode, activeAlignment])
  function startAlignment(plane: Plane) {
    if (!canAlignNode || !single) return
    clearViewport()
    setNodeAlignment({ plane, source: { part: single.id, index: active }, revision: p.date })
    setPickMode('alignNode')
  }
  function cancelAlignment() {
    setPickMode('')
  }
  function applyAlignment(target: PinRef) {
    if (!activeAlignment) return
    const { source, plane } = activeAlignment
    try {
      const change = alignPartNode(p, objects, source, target, plane)
      if (change) commit(change)
      cancelAlignment()
      message(change ? 'Узел выровнен · ' + plane : 'Узлы уже на одной плоскости · ' + plane)
    } catch (error) {
      message(error instanceof Error ? error.message : 'Не удалось выровнять узел')
    }
  }
  return { canAlignNode, activeAlignment, scenePickMode, startAlignment, cancelAlignment, applyAlignment }
}
