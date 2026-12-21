import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  base,
  type Coord,
  type Part,
  type Profile,
  type Project,
  type SceneObject,
  type Symmetry,
} from '@/entities/project'
import { useProjectTransactions } from '@/features/edit-project'
import { useJoints } from '@/features/manufacturing'
import { normal } from '@/shared/lib/viewport'
import type { PartHoverParam } from '@/entities/project/ui'
import type { View, GizmoSpace, MoveTarget, Rotation, Tool } from '../lib/view'
import type { EditorPickMode } from '../ui/EditorStageHint'
import type { FilletDraft } from './cornerPreviewCommands'
import type { EditorProps } from './editorProps'
import { useEditorPanels } from './useEditorPanels'
import { useEditorPreferences } from './useEditorPreferences'
import { useEditorExport } from './useEditorExport'

export const emptyEditorSelection = () => new Set<string>()
export const EMPTY_EDITOR_OBJECTS: SceneObject[] = []
const defaultEditorProfile: Profile = { ...base, color: '#c7d0de' }

export function useEditorSession({
  project: committedProject,
  save,
  template,
  profileOwner,
  customObjects,
}: Pick<EditorProps, 'project' | 'save' | 'template' | 'customObjects' | 'profileOwner'>) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const viewport = useRef<View | null>(null)
  const [rotation, setRotation] = useState<Rotation>()
  const [tool, setTool] = useState<Tool>('select'),
    [sel, select] = useState(emptyEditorSelection)
  const onTemplateSelection = template?.onSelection
  useEffect(() => onTemplateSelection?.(sel), [onTemplateSelection, sel])
  const [fold, collapse] = useState(emptyEditorSelection)
  const panels = useEditorPanels(template?.showInspector)
  const preferences = useEditorPreferences(message)
  const { settings } = preferences
  const [hideSceneObjects, setHideSceneObjects] = useState(false)
  const [profile, setProfile] = useState<Profile>(defaultEditorProfile)
  const presets = useRef([{ ...defaultEditorProfile }, { ...defaultEditorProfile, round: true }])
  const [custom, setCustom] = useState<Coord>([0, 0, 0])
  useLayoutEffect(() => {
    const axis = normal(settings.plane)
    setCustom((current) => {
      if (current[axis] === settings.height) return current
      const next: Coord = [...current]
      next[axis] = settings.height
      return next
    })
  }, [settings.plane, settings.height])
  const [modal, open] = useState('')
  const [status, setStatus] = useState('')
  const [note, warn] = useState('')
  const [coords, setCoords] = useState<Coord>([0, 0, 0])
  const timeout = useRef<number>(0)
  const tx = useProjectTransactions(committedProject, save, !template, profileOwner)
  const p = tx.visible
  const [noGL, setNoGL] = useState(false)
  const cad = useJoints(p)
  const exporting = useEditorExport({
    committedProject,
    cad,
    hasPreview: () => Boolean(tx.kind),
    close: () => open(''),
    message,
  })
  const [zoomSteps, setZoomSteps] = useState<{ move: number; angle: number }>(() => ({
    move: settings.step,
    angle: 5,
  }))
  const [hoveredParam, setHoveredParam] = useState<{ objectId: string; key: string } | null>(null)
  const [hoveredPartParam, setHoveredPartParam] = useState<PartHoverParam | null>(null)
  const [penCount, count] = useState(0)
  const [continuing, extend] = useState<Part>()
  const [continueFromStart, setContinueFromStart] = useState(false)
  const [symmetry, setSymmetry] = useState<Symmetry>({ enabled: false, axis: 1, origin: [0, 0, 0] })
  const [pickMode, setPickMode] = useState<EditorPickMode>('')
  const [diagnosticPoints, setDiagnosticPoints] = useState<[Coord, Coord] | null>(null)
  const [gizmoSpace, setGizmoSpace] = useState<GizmoSpace>('world')
  const [moveTarget, setMoveTarget] = useState<MoveTarget>('part')
  const [refEdgeName, setRefEdgeName] = useState('')
  const [cornerControls, setFilletDraft] = useState<FilletDraft | null>(null)
  const filletDraft = tx.kind === 'corner' ? cornerControls : null
  const [foldSections, setFoldSections] = useState<Set<string>>(() => new Set())
  const [leftTab, setLeftTab] = useState<'parts' | 'measurements'>('parts')
  const treeListRef = useRef<HTMLDivElement>(null)
  const objects = useMemo(() => {
    const list = p.objects ?? EMPTY_EDITOR_OBJECTS
    return list.some((o) => o.type === 'custom') ? [...list] : list
  }, [p.objects, customObjects])
  function message(text: string) {
    clearTimeout(timeout.current)
    warn(text)
    timeout.current = window.setTimeout(() => warn(''), 3400)
  }
  function commit(change: Partial<Project>, fromMcp = false) {
    try {
      tx.commit(change)
    } catch (error) {
      if (fromMcp) throw error
      message(error instanceof Error ? error.message : 'Не удалось сохранить изменение')
    }
  }
  function finishPreview(kind: 'slider' | 'corner', change?: Partial<Project>) {
    try {
      if (tx.apply(kind, change)) setFilletDraft(null)
    } catch (error) {
      message(error instanceof Error ? error.message : 'Не удалось применить изменение')
    }
  }
  function discardPreview() {
    tx.cancel()
    setFilletDraft(null)
  }
  return {
    canvas,
    viewport,
    rotation,
    setRotation,
    tool,
    setTool,
    sel,
    select,
    fold,
    collapse,
    panels,
    preferences,
    hideSceneObjects,
    setHideSceneObjects,
    profile,
    setProfile,
    presets,
    custom,
    setCustom,
    modal,
    open,
    status,
    setStatus,
    note,
    coords,
    setCoords,
    timeout,
    tx,
    p,
    noGL,
    setNoGL,
    cad,
    exporting,
    zoomSteps,
    setZoomSteps,
    hoveredParam,
    setHoveredParam,
    hoveredPartParam,
    setHoveredPartParam,
    penCount,
    count,
    continuing,
    extend,
    continueFromStart,
    setContinueFromStart,
    symmetry,
    setSymmetry,
    pickMode,
    setPickMode,
    diagnosticPoints,
    setDiagnosticPoints,
    gizmoSpace,
    setGizmoSpace,
    moveTarget,
    setMoveTarget,
    refEdgeName,
    setRefEdgeName,
    filletDraft,
    setFilletDraft,
    foldSections,
    setFoldSections,
    leftTab,
    setLeftTab,
    treeListRef,
    objects,
    message,
    commit,
    finishPreview,
    discardPreview,
  }
}
export type EditorSession = ReturnType<typeof useEditorSession>
