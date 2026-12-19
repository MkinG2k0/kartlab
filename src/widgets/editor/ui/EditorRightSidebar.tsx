import { useLayoutEffect, useRef, type ComponentProps, type ReactNode } from 'react'
import { defaultRightWidth, RIGHT_PANEL_MAX, RIGHT_PANEL_MIN, type useEditorPanels } from '../model/useEditorPanels'
import { EditorInspectionControls } from './EditorInspectionOverlays'
import { EditorToolInspector } from './EditorToolInspector'
import { MeasurementsPanel } from './MeasurementsPanel'
import {
  objectInspectorMemory,
  ObjectInspectorMemoryContext,
  restoreObjectInspector,
} from './inspector/objectInspectorMemory'

type Panels = ReturnType<typeof useEditorPanels>
type Props = {
  panel: Pick<Panels, 'right' | 'rightWidth' | 'setRightWidth' | 'resizingPanel' | 'startPanelResize' | 'handleResizerKey'>
  projectId: string
  assemblyOpen: boolean
  workspace?: ComponentProps<typeof EditorInspectionControls>['inspection']
  measurements?: ComponentProps<typeof MeasurementsPanel>
  templateInspector?: { content: ReactNode }
  tools: ComponentProps<typeof EditorToolInspector>
}

export function EditorRightSidebar({ panel, projectId, assemblyOpen, workspace, measurements, templateInspector, tools }: Props) {
  const sidebar = useRef<HTMLElement>(null)
  const object = !workspace && panel.right && !assemblyOpen && !measurements && !templateInspector &&
    tools.tool !== 'measure' && !(tools.tool === 'place' && tools.placement) ? tools.object?.object : undefined
  const objectKey = object ? JSON.stringify([projectId, object.id, object.type]) : undefined
  const memory = object ? objectInspectorMemory(projectId, object.id) : undefined

  useLayoutEffect(() => {
    if (sidebar.current && memory) restoreObjectInspector(sidebar.current, memory)
  }, [objectKey, memory])

  if (workspace) {
    return (
      <aside className="inspection-workspace-controls" aria-label="Настройки режима">
        <h2>{workspace.inspectTab === 'section' ? 'Сечение' : 'Кинематика'}</h2>
        <EditorInspectionControls inspection={workspace} standalone />
      </aside>
    )
  }
  if ((!panel.right && !measurements) || assemblyOpen) return null

  return (
    <>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Изменить ширину панели свойств"
        aria-valuemin={RIGHT_PANEL_MIN}
        aria-valuemax={RIGHT_PANEL_MAX}
        aria-valuenow={panel.rightWidth}
        tabIndex={0}
        title="Потяните для изменения ширины · Двойной клик — сбросить"
        className={'panel-resizer panel-resizer-right' + (panel.resizingPanel === 'right' ? ' active' : '')}
        onPointerDown={(event) => panel.startPanelResize('right', event)}
        onDoubleClick={() => panel.setRightWidth(defaultRightWidth())}
        onKeyDown={(event) => panel.handleResizerKey('right', event)}
      />
      <aside
        className="inspector"
        ref={sidebar}
        onScroll={memory ? (event) => { memory.scrollTop = event.currentTarget.scrollTop } : undefined}
      >
        {measurements ? (
          <MeasurementsPanel {...measurements} />
        ) : templateInspector ? (
          templateInspector.content
        ) : (
          <ObjectInspectorMemoryContext.Provider key={objectKey} value={memory}>
            <EditorToolInspector {...tools} />
          </ObjectInspectorMemoryContext.Provider>
        )}
      </aside>
    </>
  )
}
