import type { MouseEvent } from 'react'
import type { Part, Project, SceneObject } from '@/entities/project'
import { changeVisibility, duplicateSelection, groupSelection, revealAll, visibilityTargets, withoutSelection } from '@/features/edit-project'
import type { Plane } from '@/shared/lib/viewport'
import type { MoveTarget, Tool } from '../lib/view'

type SelectionContext = {
  projectSelection: Parameters<typeof duplicateSelection>[0]
  plane: Plane
  hideSceneObjects: boolean
  measureMode: string | null | undefined
  commit: (change: Partial<Project>) => void
  message: (value: string) => void
  reset: () => void
  select: (ids: Set<string>) => void
  setHideSceneObjects: (hidden: boolean) => void
  setNode: (index: number) => void
  setMoveTarget: (target: MoveTarget) => void
  switchTool: (tool: Tool) => void
  setHoveredParam: (value: null) => void
  setHoveredPartParam: (value: null) => void
  toggleLeft: (isOpen: boolean) => void
  setMeasureItem: (id?: string) => void
  chooseAssemblyStep: (id: string) => void
}

export function createEditorSelectionCommands({
  projectSelection, plane, hideSceneObjects, measureMode, commit, message, reset, select,
  setHideSceneObjects, setNode, setMoveTarget, switchTool,
  setHoveredParam, setHoveredPartParam, toggleLeft, setMeasureItem, chooseAssemblyStep,
}: SelectionContext) {
  const { project: p, ids: sel, selectedParts: selected, selectedObjects: selectedObjs, objects } = projectSelection
  function ungroupSelection() {
    commit(groupSelection(projectSelection))
  }
  function remove() {
    if (!sel.size) return
    commit(withoutSelection(projectSelection))
    reset()
  }
  function copy() {
    if (!sel.size) return
    const next = duplicateSelection(projectSelection, plane === 'YZ')
    commit(next.change)
    select(next.ids)
  }
  function makeGroup(name: string) {
    commit(groupSelection(projectSelection, name))
  }
  function setElementsHidden(ids: Set<string>, hidden: boolean) {
    const affected = visibilityTargets(projectSelection, ids)
    commit(changeVisibility(projectSelection, ids, hidden))
    select(new Set([...sel].filter((id) => !affected.has(id))))
  }
  function visibility(list: Part[], objList: SceneObject[] = []) {
    const ids = new Set([...list.map((x) => x.id), ...objList.map((o) => o.id)])
    setElementsHidden(ids, list.some((x) => !x.hidden) || objList.some((o) => !o.hidden))
  }
  function hideSelected() {
    if (!selected.length && !selectedObjs.length) return message('Выберите деталь или объект')
    setElementsHidden(new Set([...selected.map((x) => x.id), ...selectedObjs.map((o) => o.id)]), true)
  }
  function showAllElements() {
    setHideSceneObjects(false)
    const change = revealAll(projectSelection)
    if (change) commit(change)
  }
  function setSceneObjectsHidden(hidden: boolean) {
    if (hideSceneObjects === hidden) return
    if (hidden) {
      // Keep the frame selected, but deselect anything hidden by this view.
      if (selectedObjs.length || selected.some((part) => part.route)) {
        select(new Set(selected.filter((part) => !part.route).map((part) => part.id)))
        setNode(0)
        setMoveTarget('part')
      }
      setHoveredParam(null)
    }
    setHideSceneObjects(hidden)
  }
  function setSelection(ids: Set<string>) {
    if (hideSceneObjects && (objects.some((object) => ids.has(object.id)) ||
      p.parts.some((part) => part.route && ids.has(part.id)))) setHideSceneObjects(false)
    switchTool('select')
    setNode(0)
    setMoveTarget('part')
    setHoveredParam(null)
    setHoveredPartParam(null)
    select(ids)
    if (ids.size === 1) chooseAssemblyStep([...ids][0])
    if (window.innerWidth <= 1000) toggleLeft(false)
  }
  function pick(e: MouseEvent, list: Part[], objList: SceneObject[] = []) {
    if (measureMode) {
      if (measureMode === 'item') setMeasureItem((list[0] ?? objList[0])?.id)
      return
    }
    const ids = e.shiftKey || e.ctrlKey ? new Set(sel) : new Set<string>()
    const allIds = [...list.map((x) => x.id), ...objList.map((o) => o.id)]
    const clear = allIds.length > 0 && allIds.every((id) => ids.has(id))
    for (const id of allIds)
      if (clear) ids.delete(id)
      else ids.add(id)
    setSelection(ids)
  }
  return {
    ungroupSelection, remove, copy, makeGroup, visibility, hideSelected, showAllElements,
    setSceneObjectsHidden, setSelection, pick,
  }
}
