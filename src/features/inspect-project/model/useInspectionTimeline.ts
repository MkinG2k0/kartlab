import { useEffect, useMemo, useRef, useState } from 'react'
import type { Project, SceneObject } from '@/entities/project'
import {
  analyzeSuspension, computeModelBounds, defaultKinematicsConfig, defaultSectionConfig,
  evaluateKinematicsTrack, KINEMATICS_DURATION_S, sampleKinematicsMarkers, SECTION_DURATION_S,
  sectionOffsetFromT, sectionTFromOffset, solveSuspensionKinematics,
  type KinematicsConfig, type KinematicsTrack, type SectionConfig, type TimelineSpeed,
} from './inspection'

// Inspection is a transient projection of the project. Its cursor refs are synchronous
// for viewport/MCP commands; animation never writes into the saved geometry.
export function useInspectionTimeline(
  p: Project,
  objects: SceneObject[],
  workspace?: { mode: 'section' | 'kinematics'; active: boolean },
) {
  const [panelOpen, setInspectOpen] = useState(false)
  const [panelTab, setInspectTab] = useState<'section' | 'kinematics'>('section')
  const inspectOpen = workspace?.active ?? panelOpen
  const inspectTab = workspace?.mode ?? panelTab
  const [section, setSection] = useState<SectionConfig>(() => defaultSectionConfig())
  const [kinematics, setKinematics] = useState<KinematicsConfig>(() => defaultKinematicsConfig())
  const kinematicsRef = useRef(kinematics)
  kinematicsRef.current = kinematics
  const [timelinePlaying, setTimelinePlaying] = useState(false)
  const [timelineSpeed, setTimelineSpeed] = useState<TimelineSpeed>(1)
  const [kinTrack, setKinTrack] = useState<KinematicsTrack>('wave')
  const [kinT, setKinT] = useState(0)
  const kinTRef = useRef(0)
  const [secT, setSecT] = useState(0.5)
  const secTRef = useRef(0.5)
  const [kinBookmarks, setKinBookmarks] = useState<number[]>([])
  const [secBookmarks, setSecBookmarks] = useState<number[]>([])
  const modelBounds = useMemo(() => computeModelBounds(p.parts, objects), [p.parts, objects])
  const secAxIdx = section.axis === 'Y' ? 1 : section.axis === 'Z' ? 2 : 0
  const secMin = modelBounds.min[secAxIdx]
  const secMax = modelBounds.max[secAxIdx]
  const activeSecT =
    timelinePlaying && inspectTab === 'section' ? secT : sectionTFromOffset(section.offset, secMin, secMax)
  const suspSummary = useMemo(
    () => analyzeSuspension(objects, p.parts, p.links),
    [objects, p.parts, p.links],
  )
  const kinResult = useMemo(
    () => solveSuspensionKinematics(objects, p.parts, p.links, kinematics),
    [objects, p.parts, p.links, kinematics],
  )
  const kinMarkers = useMemo(
    () =>
      inspectOpen && inspectTab === 'kinematics'
        ? sampleKinematicsMarkers(
            objects,
            p.parts,
            p.links,
            kinTrack,
            { linkFront: kinematics.linkFront, linkRear: kinematics.linkRear },
            suspSummary.hasRearIndep,
          )
        : [],
    [
      inspectOpen,
      inspectTab,
      objects,
      p.parts,
      p.links,
      kinTrack,
      kinematics.linkFront,
      kinematics.linkRear,
      suspSummary.hasRearIndep,
    ],
  )
  const kinematicsVisible = kinematics.enabled && (!workspace || (workspace.active && inspectTab === 'kinematics'))
  const inspectObjects = useMemo(
    () => (kinematicsVisible ? kinResult.objects : objects),
    [kinematicsVisible, kinResult.objects, objects],
  )
  const inspectParts = useMemo(
    () => (kinematicsVisible ? kinResult.parts : p.parts),
    [kinematicsVisible, kinResult.parts, p.parts],
  )
  const applySectionT = (nextT: number, enable = true) => {
    const clamped = Math.max(0, Math.min(1, nextT))
    secTRef.current = clamped
    setSecT(clamped)
    const offset = sectionOffsetFromT(clamped, secMin, secMax)
    setSection((prev) => ({
      ...prev,
      ...(enable ? { enabled: true } : {}),
      offset,
    }))
  }
  const applyKinematicsT = (nextT: number, trackOverride?: KinematicsTrack) => {
    const clamped = ((nextT % 1) + 1) % 1
    kinTRef.current = clamped
    setKinT(clamped)
    const track = trackOverride ?? kinTrack
    setKinematics((prev) => evaluateKinematicsTrack(clamped, track, prev, suspSummary.hasRearIndep))
  }
  const toggleTimelinePlay = () => {
    if (timelinePlaying) {
      setTimelinePlaying(false)
      return
    }
    if (inspectTab === 'section') {
      secTRef.current = activeSecT
      setSecT(activeSecT)
      setSection((prev) => (prev.enabled ? prev : { ...prev, enabled: true }))
      setTimelinePlaying(true)
    } else {
      setKinematics((prev) => (prev.enabled ? prev : { ...prev, enabled: true }))
      setTimelinePlaying(true)
    }
  }
  const stepTimeline = (deltaT: number) => {
    setTimelinePlaying(false)
    if (inspectTab === 'section') {
      applySectionT(activeSecT + deltaT, true)
    } else {
      applyKinematicsT(kinTRef.current + deltaT)
    }
  }
  const scrubTimeline = (nextT: number) => {
    setTimelinePlaying(false)
    if (inspectTab === 'section') {
      applySectionT(nextT, true)
    } else {
      applyKinematicsT(Math.max(0, Math.min(1, nextT)))
    }
  }
  const resetTimelineStart = () => {
    setTimelinePlaying(false)
    if (inspectTab === 'section') {
      applySectionT(0, true)
    } else {
      applyKinematicsT(0)
    }
  }
  const toggleTimelineBookmark = () => {
    const cur = inspectTab === 'section' ? activeSecT : kinT
    const setList = inspectTab === 'section' ? setSecBookmarks : setKinBookmarks
    setList((prev) => {
      const existing = prev.find((b) => Math.abs(b - cur) <= 0.008)
      if (existing !== undefined) return prev.filter((b) => b !== existing)
      return [...prev, Number(cur.toFixed(4))].sort((a, b) => a - b)
    })
  }
  const removeTimelineBookmark = (bt: number) => {
    const setList = inspectTab === 'section' ? setSecBookmarks : setKinBookmarks
    setList((prev) => prev.filter((b) => Math.abs(b - bt) > 0.002))
  }
  useEffect(() => {
    if (!timelinePlaying || !inspectOpen) return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000))
      last = now
      if (inspectTab === 'section') {
        const next = (secTRef.current + (dt * timelineSpeed) / SECTION_DURATION_S) % 1
        secTRef.current = next
        setSecT(next)
        const offset = sectionOffsetFromT(next, secMin, secMax)
        setSection((prev) =>
          prev.offset === offset && prev.enabled ? prev : { ...prev, enabled: true, offset },
        )
      } else {
        const next = (kinTRef.current + (dt * timelineSpeed) / KINEMATICS_DURATION_S) % 1
        kinTRef.current = next
        setKinT(next)
        setKinematics((prev) => evaluateKinematicsTrack(next, kinTrack, prev, suspSummary.hasRearIndep))
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [
    timelinePlaying,
    inspectOpen,
    inspectTab,
    timelineSpeed,
    kinTrack,
    secMin,
    secMax,
    suspSummary.hasRearIndep,
  ])
  const closeInspect = () => {
    setTimelinePlaying(false)
    setInspectOpen(false)
    setSection((prev) => (prev.enabled ? { ...prev, enabled: false } : prev))
    setKinematics((prev) => (prev.enabled ? { ...prev, enabled: false } : prev))
  }
  const startInspect = () => {
    setInspectOpen(true)
    if (inspectTab === 'section') {
      const axIdx = section.axis === 'Y' ? 1 : section.axis === 'Z' ? 2 : 0
      setSection((prev) => ({
        ...prev,
        offset: prev.offset === 0 ? Math.round(modelBounds.center[axIdx]) : prev.offset,
      }))
    } else {
      setKinematics((prev) => ({ ...prev, enabled: true }))
    }
  }
  return {
    sourceProject: p, inspectOpen, setInspectOpen, inspectTab, setInspectTab,
    section, setSection, kinematics, setKinematics, kinematicsRef,
    timelinePlaying, setTimelinePlaying, timelineSpeed, setTimelineSpeed,
    kinTrack, setKinTrack, kinT, setKinT, kinTRef, setSecT, secTRef,
    kinBookmarks, secBookmarks, setKinBookmarks, setSecBookmarks,
    modelBounds, secMin, secMax, activeSecT, suspSummary, kinResult, kinMarkers,
    inspectParts, inspectObjects, kinematicsVisible, applySectionT, applyKinematicsT,
    toggleTimelinePlay, stepTimeline, scrubTimeline, resetTimelineStart,
    toggleTimelineBookmark, removeTimelineBookmark, closeInspect, startInspect,
  }
}
