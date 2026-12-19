import type { ComponentProps, ReactNode } from 'react'
import { spec, type Part, type SceneObject } from '@/entities/project'
import type { Tool } from '../../lib/view'
import { PartInspector } from './PartInspector'

type PartControls = ComponentProps<typeof PartInspector>
type SelectionHeader = NonNullable<PartControls['selection']>
type Profile = Extract<PartControls['profile'], { kind: 'profile' }>['props']
type Route = Extract<PartControls['profile'], { kind: 'route' }>['props']

type Props = {
  tool: Tool
  selection: {
    count: number
    parts: Part[]
    objects: SceneObject[]
    single?: Part
    group?: { name: string }
    rename: (kind: 'groupName' | 'partName') => void
    openJoints: () => void
    join: () => void
    symmetry?: NonNullable<SelectionHeader['symmetry']>
    unbind?: () => void
  }
  profile: Omit<Profile, 'mixed' | 'single'>
  route: Pick<Route, 'previewRouteDiameter' | 'sliderEvents' | 'message'>
  diagnostic?: PartControls['diagnostics']
  nodes?: PartControls['nodes']
  pen: NonNullable<PartControls['pen']>
  cornerActions: ReactNode
  drawing: Omit<NonNullable<PartControls['drawing']>, 'tool'>
  construction: NonNullable<PartControls['construction']>
  continuePath: (part: Part) => void
  grouping: NonNullable<PartControls['grouping']>
}

export function EditorPartToolsInspector({
  tool,
  selection,
  profile,
  route,
  diagnostic,
  nodes,
  pen,
  cornerActions,
  drawing,
  construction,
  continuePath,
  grouping,
}: Props) {
  const { count, parts, objects, single, group, rename, openJoints, join, symmetry, unbind } = selection
  const { current, patch, setHoveredPartParam, applyProfile } = profile
  return (
    <PartInspector
      selection={count ? {
        name: group ? group.name : single?.name || 'Выбрано деталей · ' + count,
        rename: group || single ? () => rename(group ? 'groupName' : 'partName') : undefined,
        length: single ? { single, patch, message: route.message } : undefined,
        joining: count > 1 && !objects.length ? { openJoints, join, cornerActions } : undefined,
        symmetry,
        unbind,
      } : undefined}
      pen={tool === 'pen' ? pen : undefined}
      profile={single?.route ? {
        kind: 'route',
        props: { single, patch, setHoveredPartParam, ...route },
      } : {
        kind: 'profile',
        props: { ...profile, single, mixed: parts.some((part) => spec(part, 3) !== spec(current, 3)) },
      }}
      appearance={{ color: current.color, onColor: (color) => applyProfile({ color }) }}
      diagnostics={diagnostic}
      nodes={nodes}
      continuePath={single && !single.closed && !single.hidden ? () => continuePath(single) : undefined}
      drawing={tool !== 'select' ? { ...drawing, tool } : undefined}
      construction={!count && tool === 'select' ? construction : undefined}
      grouping={count ? grouping : undefined}
    />
  )
}
