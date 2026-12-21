import { type ReactNode } from 'react'
import { ProjectWorkspaceProvider, type Project, type WorkspaceSlot } from '@/entities/project'

export function ProjectStateBoundary({ project, profile, save, children }: {
  project: Project; profile: boolean; children: ReactNode
  save: (id: string, slot: WorkspaceSlot, value: string | null) => void
}) {
  if (!profile) return children
  return <ProjectWorkspaceProvider projectId={project.id} state={project.workspaceState}
    save={(slot, value) => save(project.id, slot, value)}>{children}</ProjectWorkspaceProvider>
}
