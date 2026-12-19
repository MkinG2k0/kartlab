import { useEffect, useState } from 'react'
import type { Part, PinRef, Project, SceneObject } from '@/entities/project'
import { alignPartNode, alignPartNodes, nodeAlignmentAnchors } from '@/features/edit-project'
import { axes, normal, type Plane } from '@/shared/lib/viewport'
import type { MoveTarget, Tool } from '../lib/view'
import type { EditorPickMode } from '../ui/EditorStageHint'

type AlignmentInputs = {
  p: Project
  objects: SceneObject[]
  single?: Part
  active: number
  selectedNodes: readonly number[]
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
  p, objects, single, active, selectedNodes, tool, moveTarget, pickMode, setPickMode,
  assemblyOpen, inspectOpen, measuring, hasPreview, rotating, noGL, commit, message, clearViewport,
}: AlignmentInputs) {
  const [nodeAlignment, setNodeAlignment] = useState<{ plane: Plane; source: PinRef; revision: number }>()
  const anchors = single ? nodeAlignmentAnchors(single) : []
  const canAlign = tool === 'select' && moveTarget === 'node' && anchors.includes(active) &&
    !assemblyOpen && !inspectOpen && !measuring && !hasPreview && !rotating && !noGL
  const canAlignNode = canAlign && selectedNodes.length === 1
  const selectionReference = selectedNodes[0]
  const canAlignSelection = canAlign && selectedNodes.length > 1 &&
    selectionReference !== undefined && selectedNodes.every((index) => anchors.includes(index))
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
    if (single && canAlignSelection) {
      const axis = axes[normal(plane)]
      const source = { part: single.id, index: selectionReference }
      const targets = selectedNodes.filter((index) => index !== selectionReference).map((index) => ({ part: single.id, index }))
      try {
        const change = alignPartNodes(p, objects, source, targets, plane)
        if (change) commit(change)
        message(change ? 'Выбранные узлы выровнены по ' + axis : 'Узлы уже выровнены по ' + axis)
      } catch (error) {
        message(error instanceof Error ? error.message : 'Не удалось выровнять узлы')
      }
      return
    }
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
  return { canAlignNode, canAlignSelection, selectionReference, activeAlignment, scenePickMode, startAlignment, cancelAlignment, applyAlignment }
}
