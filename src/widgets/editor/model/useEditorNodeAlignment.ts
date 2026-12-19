import { useEffect, useState } from 'react'
import type { Part, PinRef, Project, SceneObject } from '@/entities/project'
import { alignPartNode, alignPartNodes, nodeAlignmentAnchors, straightenBetweenNodes, straightenBetweenSegments } from '@/features/edit-project'
import { axes, normal, type CameraView, type Plane } from '@/shared/lib/viewport'
import type { MoveTarget, Tool } from '../lib/view'
import type { EditorPickMode } from '../ui/EditorStageHint'

type AlignmentInputs = {
  p: Project
  objects: SceneObject[]
  single?: Part
  active: number
  selectedNodes: readonly number[]
  cameraView: CameraView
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
  p, objects, single, active, selectedNodes, cameraView, tool, moveTarget, pickMode, setPickMode,
  assemblyOpen, inspectOpen, measuring, hasPreview, rotating, noGL, commit, message, clearViewport,
}: AlignmentInputs) {
  const [nodeAlignment, setNodeAlignment] = useState<{ plane: Plane; source: PinRef; revision: number }>()
  const anchors = single ? nodeAlignmentAnchors(single) : []
  const editable = tool === 'select' && !assemblyOpen && !inspectOpen && !measuring && !hasPreview && !rotating && !noGL
  const canAlign = editable && moveTarget === 'node' && anchors.includes(active)
  const segmentCount = editable && single?.knots && !single.route && !single.hidden
    ? single.pts.length - (single.closed ? 0 : 1)
    : 0
  const canAlignNode = canAlign && selectedNodes.length === 1
  const selectionReference = selectedNodes[0]
  const canAlignSelection = canAlign && selectedNodes.length > 1 &&
    selectionReference !== undefined && selectedNodes.every((index) => anchors.includes(index))
  const nodeSpan = canAlignSelection && single?.knots && selectedNodes.length === 2 &&
    Math.abs(selectedNodes[0] - selectedNodes[1]) >= 2
    ? [Math.min(...selectedNodes), Math.max(...selectedNodes)] as const
    : undefined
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
  const straightenPlane = cameraView === '3D' ? undefined : cameraView
  function applyStraightening(first: number, second: number) {
    if (!single || segmentCount < 4) return
    try {
      const change = straightenBetweenSegments(p, objects, single.id, first, second, straightenPlane)
      if (change) commit(change)
      message(change ? 'Контур выпрямлен между участками' : 'Промежуток уже прямой')
    } catch (error) {
      message(error instanceof Error ? error.message : 'Не удалось выпрямить контур')
    }
  }
  function applyNodeStraightening() {
    if (!single || !nodeSpan) return
    try {
      const change = straightenBetweenNodes(p, objects, single.id, nodeSpan[0], nodeSpan[1], straightenPlane)
      if (change) commit(change)
      message(change ? 'Контур выпрямлен между выбранными узлами' : 'Промежуток уже прямой')
    } catch (error) {
      message(error instanceof Error ? error.message : 'Не удалось выпрямить контур')
    }
  }
  return {
    nodeSpan, applyNodeStraightening, straightenPlane,
    canAlignNode, canAlignSelection, selectionReference, activeAlignment, scenePickMode,
    startAlignment, cancelAlignment, applyAlignment, segmentCount, applyStraightening,
  }
}
