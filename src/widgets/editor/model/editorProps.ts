import type { ReactNode } from 'react'
import type { CustomObjectDef, Project } from '@/entities/project'
import type { McpStatusInfo } from '@/shared/api/mcp/mcpStatus'
import type { McpEditorApi } from './mcpEditorApi'

export type EditorProps = {
  project: Project
  save: (p: Project) => void | Promise<void>
  failed: boolean
  profileOwner?: string
  profileStatus?: string
  back: () => void
  openReport?: () => void
  openPhoto?: () => void
  openPublish?: () => void
  openInspectionWorkspace?: () => void
  inspectionWorkspace?: { mode: 'section' | 'kinematics'; active: boolean }
  customObjects: CustomObjectDef[]
  onOpenCustomBuilder: (customId?: string, newDef?: CustomObjectDef) => void
  mcpStatus?: McpStatusInfo
  mcpLogCount?: number
  onOpenMcp?: () => void
  registerMcpEditor?: (api: McpEditorApi | null) => void
  template?: {
    points?: CustomObjectDef['snapPoints']
    leftFooter?: ReactNode
    inspector: ReactNode
    showInspector: boolean
    toggleInspector: () => void
    onSelection: (ids: Set<string>) => void
  }
}
