import type { ComponentProps, ReactNode } from 'react'
import { defaultRightWidth, RIGHT_PANEL_MAX, RIGHT_PANEL_MIN, type useEditorPanels } from '../model/useEditorPanels'
import { EditorInspectionControls } from './EditorInspectionOverlays'
import { EditorToolInspector } from './EditorToolInspector'
import { MeasurementsPanel } from './MeasurementsPanel'

type Panels = ReturnType<typeof useEditorPanels>
type Props = {
  panel: Pick<Panels, 'right' | 'rightWidth' | 'setRightWidth' | 'resizingPanel' | 'startPanelResize' | 'handleResizerKey'>
  assemblyOpen: boolean
  workspace?: ComponentProps<typeof EditorInspectionControls>['inspection']
  measurements?: ComponentProps<typeof MeasurementsPanel>
  templateInspector?: { content: ReactNode }
  tools: ComponentProps<typeof EditorToolInspector>
}

export function EditorRightSidebar({ panel, assemblyOpen, workspace, measurements, templateInspector, tools }: Props) {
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
      <aside className="inspector">
        {measurements ? (
          <MeasurementsPanel {...measurements} />
        ) : templateInspector ? (
          templateInspector.content
        ) : (
          <EditorToolInspector {...tools} />
        )}
      </aside>
    </>
  )
}
