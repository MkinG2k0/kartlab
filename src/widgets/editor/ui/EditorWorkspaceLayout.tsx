import type { CSSProperties, ReactNode } from 'react'
import type { useEditorPanels } from '../model/useEditorPanels'

export function EditorWorkspaceLayout({
  inspectionWorkspace,
  children,
}: {
  inspectionWorkspace: boolean
  children: ReactNode
}) {
  return <div className={inspectionWorkspace ? 'editor editor-inspection-workspace' : 'editor'}>{children}</div>
}

export function EditorWorkArea({
  panel,
  inspectionMode,
  children,
}: {
  panel: Pick<ReturnType<typeof useEditorPanels>, 'workRef' | 'resizingPanel' | 'leftWidth' | 'rightWidth'>
  inspectionMode?: 'section' | 'kinematics'
  children: ReactNode
}) {
  const { workRef, resizingPanel, leftWidth, rightWidth } = panel
  return (
    <main
      aria-label={
        inspectionMode === 'section' ? 'Сечение' : inspectionMode === 'kinematics' ? 'Кинематика' : undefined
      }
      ref={workRef}
      className={'work' + (resizingPanel ? ' is-resizing' : '')}
      style={{ '--tree-w': `${leftWidth}px`, '--inspector-w': `${rightWidth}px` } as CSSProperties}
    >
      {children}
    </main>
  )
}
