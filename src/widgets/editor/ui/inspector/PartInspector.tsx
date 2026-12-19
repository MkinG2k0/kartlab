import { PenTool } from 'lucide-react'
import type { ComponentProps } from 'react'
import { AppearanceInspector } from './AppearanceInspector'
import { ConstructionInspector } from './ConstructionInspector'
import { DrawingPointInspector } from './DrawingPointInspector'
import { FrameNodeDiagnostics } from './FrameNodeDiagnostics'
import { InspectorGroupActions } from './InspectorGroupActions'
import { PartNodeEditingInspector } from './PartNodeEditingInspector'
import { PartSelectionHeader } from './PartSelectionHeader'
import { PenGuide } from './PenGuide'
import { ProfileInspector } from './ProfileInspector'
import { RouteInspector } from './RouteInspector'

type Profile =
  | { kind: 'route'; props: ComponentProps<typeof RouteInspector> }
  | { kind: 'profile'; props: ComponentProps<typeof ProfileInspector> }

type Props = {
  selection?: ComponentProps<typeof PartSelectionHeader>
  pen?: ComponentProps<typeof PenGuide>
  profile: Profile
  appearance: ComponentProps<typeof AppearanceInspector>
  diagnostics?: ComponentProps<typeof FrameNodeDiagnostics>
  nodes?: ComponentProps<typeof PartNodeEditingInspector>
  continuePath?: () => void
  drawing?: ComponentProps<typeof DrawingPointInspector>
  construction?: ComponentProps<typeof ConstructionInspector>
  grouping?: ComponentProps<typeof InspectorGroupActions>
}

export function PartInspector({
  selection,
  pen,
  profile,
  appearance,
  diagnostics,
  nodes,
  continuePath,
  drawing,
  construction,
  grouping,
}: Props) {
  return (
    <>
      {selection && <PartSelectionHeader {...selection} />}
      {pen && <PenGuide {...pen} />}
      {profile.kind === 'route' ? <RouteInspector {...profile.props} /> : <ProfileInspector {...profile.props} />}
      <AppearanceInspector {...appearance} />
      {diagnostics && <FrameNodeDiagnostics key={diagnostics.part.id + ':' + diagnostics.index} {...diagnostics} />}
      {nodes && <PartNodeEditingInspector {...nodes} />}
      {continuePath && (
        <section>
          <button className="btn wide" onClick={continuePath}>
            <PenTool />
            Продолжить пером
          </button>
        </section>
      )}
      {drawing && <DrawingPointInspector {...drawing} />}
      {construction && <ConstructionInspector {...construction} />}
      {grouping && <InspectorGroupActions {...grouping} />}
    </>
  )
}
