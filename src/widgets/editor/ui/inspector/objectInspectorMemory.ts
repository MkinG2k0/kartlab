import { createContext } from 'react'

type ParameterTarget = { key: string; group: string }
export type ObjectInspectorMemory = {
  scrollTop: number
  open: Record<string, boolean>
  target?: ParameterTarget
}

export const ObjectInspectorMemoryContext = createContext<ObjectInspectorMemory | undefined>(undefined)

// Session UI state only. The project document and undo stack never see this.
const projects = new Map<string, Map<string, ObjectInspectorMemory>>()

export function objectInspectorMemory(projectId: string, objectId: string): ObjectInspectorMemory {
  let objects = projects.get(projectId)
  if (!objects) projects.set(projectId, objects = new Map())
  let memory = objects.get(objectId)
  if (!memory) objects.set(objectId, memory = { scrollTop: 0, open: {} })
  return memory
}

export function restoreObjectInspector(aside: HTMLElement, memory: ObjectInspectorMemory) {
  aside.scrollTop = memory.scrollTop
  if (!memory.target || aside.clientHeight === 0) return
  const { key, group } = memory.target
  const field = [...aside.querySelectorAll<HTMLElement>('[data-inspector-parameter]')].find(
    (row) => row.dataset.inspectorParameter === key && row.dataset.inspectorGroup === group,
  )
  if (!field?.getClientRects().length) return

  // Keep the exact scroll if the row is already visible. Scroll only this
  // sidebar, without focusing the field or moving the outer page.
  const row = field.getBoundingClientRect()
  const top = aside.getBoundingClientRect().top + aside.clientTop
  const bottom = top + aside.clientHeight
  if (row.height > aside.clientHeight || row.top < top) aside.scrollTop += row.top - top
  else if (row.bottom > bottom) aside.scrollTop += row.bottom - bottom
}
