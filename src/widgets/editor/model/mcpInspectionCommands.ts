import { flushSync } from 'react-dom'
import {
  computeSectionPlane,
  defaultKinematicsConfig,
  defaultSectionConfig,
  KINEMATICS_DURATION_S,
  SECTION_DURATION_S,
  type KinematicsConfig,
  type useInspectionTimeline,
} from '@/features/inspect-project'
import type { McpEditorApi } from './mcpEditorApi'

type Inspection = ReturnType<typeof useInspectionTimeline>
type Commands = Pick<McpEditorApi, 'inspection' | 'section' | 'timeline' | 'getKinematics' | 'setKinematics'>

export function mcpInspectionCommands(inspection: Inspection, assertIdle: () => void): Commands {
  const {
    inspectOpen,
    inspectTab,
    setInspectOpen,
    setInspectTab,
    closeInspect,
    section,
    setSection,
    modelBounds,
    kinematics,
    setKinematics,
    kinematicsRef,
    suspSummary,
    kinResult,
    timelinePlaying,
    setTimelinePlaying,
    timelineSpeed,
    setTimelineSpeed,
    kinTrack,
    setKinTrack,
    kinT,
    kinTRef,
    activeSecT,
    secTRef,
    kinBookmarks,
    secBookmarks,
    setKinBookmarks,
    setSecBookmarks,
    kinMarkers,
    applySectionT,
    applyKinematicsT,
  } = inspection

  return {
    inspection: () => {
      const plane = computeSectionPlane(section)
      return {
        open: inspectOpen,
        tab: inspectTab,
        bounds: modelBounds,
        section: { ...section, normal: plane.clipNormal.toArray(), origin: plane.origin.toArray() },
        kinematics,
        summary: { ...suspSummary, wheelToCorner: Object.fromEntries(suspSummary.wheelToCorner) },
        telemetry: kinResult.telemetry,
        timeline: {
          playing: timelinePlaying,
          speed: timelineSpeed,
          track: kinTrack,
          kinematicsPosition: kinT,
          sectionPosition: activeSecT,
          kinematicsDuration: KINEMATICS_DURATION_S,
          sectionDuration: SECTION_DURATION_S,
          kinBookmarks,
          secBookmarks,
          markers: kinMarkers,
        },
      }
    },
    section: ({ reset, ...patch }) => {
      assertIdle()
      const next = { ...(reset ? defaultSectionConfig() : section), ...patch, enabled: patch.enabled ?? !reset }
      flushSync(() => {
        setTimelinePlaying(false)
        setInspectOpen(true)
        setInspectTab('section')
        setSection(next)
      })
    },
    timeline: (args) => {
      assertIdle()
      if (args.close) {
        flushSync(closeInspect)
        return
      }
      const mode = args.mode ?? (args.track ? 'kinematics' : inspectTab)
      if (mode === 'section' && args.track) throw Error('Трек доступен только для кинематики')
      const position = args.position ?? (mode === 'section' ? activeSecT : kinTRef.current)
      flushSync(() => {
        setInspectOpen(true)
        setInspectTab(mode)
        if (args.speed !== undefined) setTimelineSpeed(args.speed)
        if (args.track) setKinTrack(args.track)
        if (mode === 'section') {
          if (args.position !== undefined) applySectionT(position)
          else {
            secTRef.current = position
            setSection((prev) => ({ ...prev, enabled: true }))
          }
        } else if (args.position !== undefined || args.track) applyKinematicsT(position, args.track)
        else setKinematics((prev) => ({ ...prev, enabled: true }))
        if (args.bookmark) {
          const rounded = Number(position.toFixed(4))
          const update = mode === 'section' ? setSecBookmarks : setKinBookmarks
          update((prev) => {
            const kept = prev.filter((x) => Math.abs(x - rounded) > 0.008)
            return args.bookmark === 'add' ? [...kept, rounded].sort((a, b) => a - b) : kept
          })
        }
        setTimelinePlaying(
          args.playing ?? (mode === inspectTab && args.position === undefined && !args.track && timelinePlaying),
        )
      })
    },
    getKinematics: () => kinematicsRef.current,
    setKinematics: (patch) => {
      assertIdle()
      const { openPanel, ...rest } = patch
      const base = rest.enabled === false ? defaultKinematicsConfig() : kinematicsRef.current
      const next: KinematicsConfig = { ...base, ...rest }
      kinematicsRef.current = next
      flushSync(() => {
        setTimelinePlaying(false)
        setKinematics(next)
        if (openPanel) {
          setInspectOpen(true)
          setInspectTab('kinematics')
        }
      })
      return next
    },
  }
}
