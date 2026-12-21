import { createContext, useContext, type ReactNode } from 'react'
import { cloudWorkspaceStorage, deviceWorkspaceStorage, type WorkspaceSlot, type WorkspaceState } from './workspaceState'

const WorkspaceContext = createContext(deviceWorkspaceStorage)

export function ProjectWorkspaceProvider({ projectId, state, save, children }: {
  projectId: string; state?: WorkspaceState; save: (slot: WorkspaceSlot, value: string | null) => void; children: ReactNode
}) {
  return <WorkspaceContext.Provider value={cloudWorkspaceStorage(projectId, state, save)}>{children}</WorkspaceContext.Provider>
}

export const useProjectWorkspace = () => useContext(WorkspaceContext)
