import { useMemo, useState } from 'react'
import { coincidentNodes, pinAt, twoPoint, type Project, type SceneObject } from '@/entities/project'
import { objectHasNodeHandles, objectNodeHandles } from '@/entities/project/geometry'
import type { MoveTarget } from '../lib/view'

type SelectionInputs = {
  p: Project
  objects: SceneObject[]
  sel: Set<string>
  moveTarget: MoveTarget
  setMoveTarget: (target: MoveTarget) => void
}

export function useEditorPartSelection({ p, objects, sel, moveTarget, setMoveTarget }: SelectionInputs) {
  const [node, setNodeIndex] = useState(0)
  const [selectedNodes, setSelectedNodes] = useState<number[]>([])
  function setNode(i: number) {
    setNodeIndex(i)
    setSelectedNodes([i])
  }
  const selected = p.parts.filter((x) => sel.has(x.id)),
    selectedObjs = objects.filter((o) => sel.has(o.id)),
    single = selected.length === 1 && !selectedObjs.length ? selected[0] : undefined,
    singleObj = selectedObjs.length === 1 && !selected.length ? selectedObjs[0] : undefined
  const projectSelection = { project: p, ids: sel, selectedParts: selected, selectedObjects: selectedObjs, objects }
  const objHandleCount =
    singleObj && objectHasNodeHandles(singleObj) ? objectNodeHandles(singleObj, p.parts).length : 0
  const maxActive = twoPoint(singleObj)
    ? 1
    : objHandleCount > 0
      ? objHandleCount - 1
      : (single?.pts.length ?? 1) - 1
  const active = Math.max(0, Math.min(node, Math.max(0, maxActive)))
  const activeNodeSet = useMemo(() => {
    if (!single) return new Set<number>()
    const valid = selectedNodes.filter((i) => i >= 0 && i < single.pts.length)
    return new Set(valid.length ? valid : [active])
  }, [selectedNodes, single, active])
  const activeNodeList = useMemo(() => [...activeNodeSet].sort((a, b) => a - b), [activeNodeSet])
  const knot = single?.knots?.[active]
  const nodeCoord = single ? single.pts[active] : undefined
  const coincident = single && nodeCoord ? coincidentNodes(p.parts, nodeCoord) : []
  const activePin = single ? pinAt(p.pins, single.id, active) : undefined
  const canBindNode = Boolean(
    single &&
      moveTarget === 'node' &&
      coincident.length >= 2 &&
      (!activePin ||
        coincident.some((c) => !activePin.nodes.some((n) => n.part === c.part && n.index === c.index))),
  )
  const hasSelectedPin = Boolean(
    p.pins?.some((g) =>
      g.nodes.some((n) =>
        single && moveTarget === 'node' ? n.part === single.id && activeNodeSet.has(n.index) : sel.has(n.part),
      ),
    ) ||
      p.links?.some((l) => sel.has(l.a.id) || sel.has(l.b.id)),
  )
  const groupId = selected[0]?.group ?? selectedObjs[0]?.group
  const wholeGroup =
    groupId &&
    selected.every((x) => x.group === groupId) &&
    selectedObjs.every((o) => o.group === groupId) &&
    p.parts.filter((x) => x.group === groupId).length + objects.filter((o) => o.group === groupId).length ===
      sel.size
      ? groupId
      : undefined
  function selectNode(i: number, focus = true, mode: boolean | 'toggle' = false) {
    if (i < 0) {
      setMoveTarget('part')
      setSelectedNodes([])
      return
    }
    if (mode === true) {
      const next = new Set(moveTarget === 'node' ? activeNodeSet : [])
      next.add(i)
      setSelectedNodes([...next].sort((a, b) => a - b))
      setNodeIndex(i)
    } else if (mode === 'toggle') {
      const next = new Set(moveTarget === 'node' ? activeNodeSet : [])
      if (next.has(i) && next.size > 1) {
        next.delete(i)
        const sorted = [...next].sort((a, b) => a - b)
        setSelectedNodes(sorted)
        if (active === i) setNodeIndex(sorted[0])
      } else {
        next.add(i)
        setSelectedNodes([...next].sort((a, b) => a - b))
        setNodeIndex(i)
      }
    } else {
      setNode(i)
    }
    if (focus) setMoveTarget('node')
  }
  return {
    selected, selectedObjs, single, singleObj, projectSelection, active,
    activeNodeSet, activeNodeList, knot, coincident, activePin, canBindNode,
    hasSelectedPin, wholeGroup, setNode, selectNode,
  }
}
