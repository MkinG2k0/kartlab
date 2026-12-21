import {
  defaultKinematicsConfig,
  defaultSectionConfig,
  type useInspectionTimeline,
} from '@/features/inspect-project'
import { EditorInspectionPanel } from './EditorInspectionPanel'
import { EditorKinematicsPanel } from './EditorKinematicsPanel'
import { EditorSectionPanel } from './EditorSectionPanel'
import { InspectTimeline } from './InspectTimeline'

type Inspection = ReturnType<typeof useInspectionTimeline>

export function EditorInspectionControls({
  inspection,
  standalone = false,
}: {
  inspection: Inspection
  standalone?: boolean
}) {
  const {
    inspectTab,
    section,
    setSection,
    secMin,
    secMax,
    modelBounds,
    secTRef,
    setSecT,
    kinematics,
    setKinematics,
    suspSummary,
    kinResult,
    setKinTrack,
    setKinT,
    kinTRef,
    timelinePlaying,
    setTimelinePlaying,
    toggleTimelinePlay,
    closeInspect,
  } = inspection
  return inspectTab === 'section' ? (
    <EditorSectionPanel
      section={section}
      bounds={{ min: secMin, max: secMax }}
      onEnabledChange={(checked) => {
        if (!checked) setTimelinePlaying(false)
        setSection((prev) => ({ ...prev, enabled: checked }))
      }}
      onAxisChange={(axis) => {
        setTimelinePlaying(false)
        secTRef.current = 0.5
        setSecT(0.5)
        const idx = axis === 'Y' ? 1 : axis === 'Z' ? 2 : 0
        setSection((prev) => ({ ...prev, enabled: true, axis, offset: Math.round(modelBounds.center[idx]) }))
      }}
      onOffsetChange={(offset) => {
        setTimelinePlaying(false)
        setSection((prev) => ({ ...prev, enabled: true, offset }))
      }}
      onOptionsChange={(options) => setSection((prev) => ({ ...prev, ...options }))}
      reset={() => {
        setTimelinePlaying(false)
        secTRef.current = 0.5
        setSecT(0.5)
        setSection((prev) => ({
          ...defaultSectionConfig(),
          enabled: prev.enabled,
          offset: Math.round(modelBounds.center[0]),
        }))
      }}
      close={standalone ? undefined : closeInspect}
    />
  ) : (
    <EditorKinematicsPanel
      sourceProject={inspection.sourceProject}
      kinematics={kinematics}
      suspension={suspSummary}
      telemetry={kinResult.telemetry}
      playing={timelinePlaying && inspectTab === 'kinematics'}
      changeBump={(corner, bump) => {
        setTimelinePlaying(false)
        setKinematics((prev) => {
          if (corner === 'swingarm') return { ...prev, enabled: true, rearLeft: bump, rearRight: bump }
          const next = { ...prev, enabled: true, [corner]: bump }
          if (prev.linkFront && corner === 'frontLeft') next.frontRight = bump
          if (prev.linkFront && corner === 'frontRight') next.frontLeft = bump
          if (prev.linkRear && corner === 'rearLeft') next.rearRight = bump
          if (prev.linkRear && corner === 'rearRight') next.rearLeft = bump
          return next
        })
      }}
      linkAxle={(axle, linked) =>
        setKinematics((prev) =>
          axle === 'front'
            ? { ...prev, linkFront: linked, ...(linked ? { frontRight: prev.frontLeft } : {}) }
            : { ...prev, linkRear: linked, ...(linked ? { rearRight: prev.rearLeft } : {}) },
        )
      }
      applyPreset={(preset) => {
        setTimelinePlaying(false)
        setKinTrack(preset)
        const position = preset === 'roll' ? 0.75 : 0.25
        kinTRef.current = position
        setKinT(position)
        const values =
          preset === 'bump'
            ? { frontLeft: 80, frontRight: 80, rearLeft: 80, rearRight: 80 }
            : preset === 'diagonal'
              ? { frontLeft: 85, frontRight: -45, rearLeft: -45, rearRight: 85 }
              : { frontLeft: -60, frontRight: 60, rearLeft: -60, rearRight: 60 }
        setKinematics((prev) => ({ ...prev, enabled: true, ...values }))
      }}
      togglePlay={toggleTimelinePlay}
      reset={() => {
        setTimelinePlaying(false)
        kinTRef.current = 0
        setKinT(0)
        setKinematics((prev) => ({
          ...defaultKinematicsConfig(),
          enabled: true,
          linkFront: prev.linkFront,
          linkRear: prev.linkRear,
        }))
      }}
      close={standalone ? undefined : closeInspect}
    />
  )
}

export function EditorInspectionOverlay({ inspection }: { inspection: Inspection }) {
  const { inspectTab, setInspectTab, setTimelinePlaying, setKinematics, closeInspect } = inspection
  return (
    <EditorInspectionPanel
      tab={inspectTab}
      chooseTab={(tab) => {
        setTimelinePlaying(false)
        setInspectTab(tab)
        if (tab === 'kinematics') setKinematics((prev) => ({ ...prev, enabled: true }))
      }}
      close={closeInspect}
    >
      <EditorInspectionControls inspection={inspection} />
    </EditorInspectionPanel>
  )
}

export function EditorInspectionTimeline({ inspection }: { inspection: Inspection }) {
  const {
    inspectTab,
    activeSecT,
    kinT,
    timelinePlaying,
    timelineSpeed,
    section,
    secMin,
    secMax,
    kinTrack,
    kinResult,
    kinMarkers,
    secBookmarks,
    kinBookmarks,
    toggleTimelinePlay,
    scrubTimeline,
    stepTimeline,
    resetTimelineStart,
    setTimelineSpeed,
    setKinTrack,
    applyKinematicsT,
    kinTRef,
    toggleTimelineBookmark,
    removeTimelineBookmark,
  } = inspection
  return (
    <InspectTimeline
      mode={inspectTab}
      t={inspectTab === 'section' ? activeSecT : kinT}
      playing={timelinePlaying}
      speed={timelineSpeed}
      section={section}
      sectionBounds={{ min: secMin, max: secMax }}
      kinTrack={kinTrack}
      kinTelemetry={kinResult.telemetry}
      kinMarkers={kinMarkers}
      bookmarks={inspectTab === 'section' ? secBookmarks : kinBookmarks}
      onTogglePlay={toggleTimelinePlay}
      onScrub={scrubTimeline}
      onStep={stepTimeline}
      onResetStart={resetTimelineStart}
      onSpeedChange={setTimelineSpeed}
      onKinTrackChange={(track) => {
        setKinTrack(track)
        applyKinematicsT(kinTRef.current, track)
      }}
      onToggleBookmark={toggleTimelineBookmark}
      onRemoveBookmark={removeTimelineBookmark}
    />
  )
}
