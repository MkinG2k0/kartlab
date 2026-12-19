import { useLayoutEffect, useRef } from 'react'
import type { McpEditorApi } from './mcpEditorApi'

/** The bridge keeps one port identity but calls the most recent render's handlers. */
export function useMcpEditorPort(
  registerMcpEditor: ((api: McpEditorApi | null) => void) | undefined,
  api: McpEditorApi,
) {
  const mcpApiRef = useRef(api)
  mcpApiRef.current = api
  useLayoutEffect(() => {
    registerMcpEditor?.({
      assertNoPreview: () => mcpApiRef.current.assertNoPreview(),
      getProject: () => mcpApiRef.current.getProject(),
      workspace: (args) => mcpApiRef.current.workspace(args),
      exportModel: (format) => mcpApiRef.current.exportModel(format),
      fillet: (...args) => mcpApiRef.current.fillet(...args),
      inspection: () => mcpApiRef.current.inspection(),
      section: (args) => mcpApiRef.current.section(args),
      timeline: (args) => mcpApiRef.current.timeline(args),
      getCadState: () => mcpApiRef.current.getCadState(),
      commit: (change) => mcpApiRef.current.commit(change),
      select: (ids) => mcpApiRef.current.select(ids),
      orient: (view) => mcpApiRef.current.orient(view),
      frame: (focusSelected) => mcpApiRef.current.frame(focusSelected),
      screenshot: () => mcpApiRef.current.screenshot(),
      notify: (text) => mcpApiRef.current.notify(text),
      undo: () => mcpApiRef.current.undo(),
      redo: () => mcpApiRef.current.redo(),
      getHistoryState: () => mcpApiRef.current.getHistoryState(),
      getKinematics: () => mcpApiRef.current.getKinematics(),
      setKinematics: (patch) => mcpApiRef.current.setKinematics(patch),
    })
    return () => registerMcpEditor?.(null)
  }, [registerMcpEditor])
}
