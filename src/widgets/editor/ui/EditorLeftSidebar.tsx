import type { ComponentProps, ReactNode } from 'react'
import { defaultLeftWidth, LEFT_PANEL_MAX, LEFT_PANEL_MIN, type useEditorPanels } from '../model/useEditorPanels'
import { EditorAssemblyTree } from './EditorAssemblyTree'
import { EditorMeasurementsTree } from './EditorMeasurementsTree'
import { EditorPartsTree } from './EditorPartsTree'
import { EditorTreeTabs } from './EditorTreeTabs'

type Panels = ReturnType<typeof useEditorPanels>
type Props = {
  panel: Pick<Panels, 'leftWidth' | 'setLeftWidth' | 'resizingPanel' | 'startPanelResize' | 'handleResizerKey'>
  tree:
    | { mode: 'assembly'; props: ComponentProps<typeof EditorAssemblyTree> }
    | {
        mode: 'project'
        tabs: ComponentProps<typeof EditorTreeTabs>
        measurements: ComponentProps<typeof EditorMeasurementsTree>
        parts: ComponentProps<typeof EditorPartsTree>
      }
  footer?: ReactNode
}

export function EditorLeftSidebar({ panel, tree, footer }: Props) {
  const { leftWidth, setLeftWidth, resizingPanel, startPanelResize, handleResizerKey } = panel
  return (
    <>
      <aside className="tree">
        {tree.mode === 'assembly' ? (
          <EditorAssemblyTree {...tree.props} />
        ) : (
          <>
            <EditorTreeTabs {...tree.tabs} />
            {tree.tabs.tab === 'measurements' ? (
              <EditorMeasurementsTree {...tree.measurements} />
            ) : (
              <EditorPartsTree {...tree.parts} />
            )}
          </>
        )}
        {footer}
      </aside>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Изменить ширину панели деталей"
        aria-valuemin={LEFT_PANEL_MIN}
        aria-valuemax={LEFT_PANEL_MAX}
        aria-valuenow={leftWidth}
        tabIndex={0}
        title="Потяните для изменения ширины · Двойной клик — сбросить"
        className={'panel-resizer panel-resizer-left' + (resizingPanel === 'left' ? ' active' : '')}
        onPointerDown={(event) => startPanelResize('left', event)}
        onDoubleClick={() => setLeftWidth(defaultLeftWidth())}
        onKeyDown={(event) => handleResizerKey('left', event)}
      />
    </>
  )
}
