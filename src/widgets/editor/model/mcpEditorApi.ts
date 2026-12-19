import type { Coord, Part, Project, Symmetry } from '@/entities/project'
import type { Plane } from '@/shared/lib/viewport'
import type { CornerChamferInfo, CornerFilletInfo, CornerMode, CornerTipCutInfo } from '@/entities/project/geometry'
import type {
  CornerKey, KinematicsConfig, KinematicsMarker, KinematicsTelemetry, KinematicsTrack,
  SectionConfig, SuspensionSummary, TimelineSpeed,
} from '@/features/inspect-project'

export type McpCadState = {
  warnings: string[]
  pending: boolean
  progress: number
  planCount: number
  mitres: number
  notches: number
  caps: number
}

export type McpWorkspaceParams = {
  plane?: Plane
  height?: number
  step?: number
  grid?: boolean
  snap?: boolean
  lines?: boolean
  symmetry?: boolean
  mirrorAxis?: 0 | 1 | 2
  mirrorOrigin?: Coord
  selection?: string[]
}

export type McpWorkspaceState = {
  plane: Plane
  height: number
  step: number
  grid: boolean
  snap: boolean
  lines: boolean
  symmetry: Symmetry
  selection: string[]
}

export type McpFilletOptions = {
  mode?: CornerMode
  distance?: number
  depth?: number
  cap?: boolean
  clear?: boolean
}

export type McpFilletResult =
  | (CornerFilletInfo & ({ applied: false } | { applied: true; id: string; radius: number }))
  | (CornerChamferInfo & { mode: 'chamfer' } & ({ applied: false } | { applied: true; id: string; distance: number }))
  | (CornerTipCutInfo & { mode: 'cut' } & ({ applied: false } | { applied: true; id: string; depth: number; cap: boolean }))
  | { applied: boolean; mode: 'cut'; id: string; cleared: boolean }

export type McpSectionParams = Partial<SectionConfig> & { reset?: boolean }

export type McpTimelineParams = {
  mode?: 'section' | 'kinematics'
  track?: KinematicsTrack
  playing?: boolean
  speed?: TimelineSpeed
  position?: number
  bookmark?: 'add' | 'remove'
  close?: boolean
}

export type McpInspectionState = {
  open: boolean
  tab: 'section' | 'kinematics'
  bounds: { min: Coord; max: Coord; center: Coord; size: Coord }
  section: SectionConfig & { normal: number[]; origin: number[] }
  kinematics: KinematicsConfig
  summary: Omit<SuspensionSummary, 'wheelToCorner'> & { wheelToCorner: Record<string, CornerKey> }
  telemetry: KinematicsTelemetry[]
  timeline: {
    playing: boolean
    speed: TimelineSpeed
    track: KinematicsTrack
    kinematicsPosition: number
    sectionPosition: number
    kinematicsDuration: number
    sectionDuration: number
    kinBookmarks: number[]
    secBookmarks: number[]
    markers: KinematicsMarker[]
  }
}

export type McpEditorApi = {
  assertNoPreview: () => void
  getProject: () => Project
  getCadState: () => McpCadState
  commit: (change: Partial<Project>) => void
  workspace: (params: McpWorkspaceParams) => McpWorkspaceState
  exportModel: (format: 'step' | 'glb' | 'stl') => Promise<void>
  fillet: (
    part: Part,
    nodeIndex: number,
    peerId?: string,
    radius?: number,
    opts?: McpFilletOptions,
  ) => McpFilletResult
  inspection: () => McpInspectionState
  section: (params: McpSectionParams) => void
  timeline: (params: McpTimelineParams) => void
  select: (ids: Set<string>) => void
  orient: (view: '3D' | Plane) => void
  frame: (focusSelected?: boolean) => void
  screenshot: () => string | null
  notify: (text: string) => void
  undo: () => void
  redo: () => void
  getHistoryState: () => { undoCount: number; redoCount: number }
  getKinematics: () => KinematicsConfig
  setKinematics: (cfg: Partial<KinematicsConfig> & { openPanel?: boolean }) => KinematicsConfig
}
