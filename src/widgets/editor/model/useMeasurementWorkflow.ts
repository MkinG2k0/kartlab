import { useCallback, useMemo, useState } from 'react'
import { uid, type Coord, type MeasurementPin, type MeasurementPlane, type Project, type SceneObject } from '@/entities/project'
import { readMeasurement, type MeasurementBounds, type MeasurementMode } from '@/features/inspect-project'

const EMPTY_MEASUREMENTS: MeasurementPin[] = []

interface MeasurementWorkflow {
  project: Pick<Project, 'measurements' | 'parts'>
  objects: SceneObject[]
  hideOverlays: boolean
  commitPins(pins: MeasurementPin[]): void
  viewDirection(): Coord | undefined
  clearViewport(): void
  activateTool(mode: MeasurementMode, clearSelection: boolean): void
  prepareOpen(): void
  revealInspector(): void
  onClose(): void
}

export function useMeasurementWorkflow({
  project, objects, hideOverlays, commitPins, viewDirection, clearViewport,
  activateTool, prepareOpen, revealInspector, onClose,
}: MeasurementWorkflow) {
  const [measureMode, setMeasureMode] = useState<MeasurementMode | null>(null)
  const [measurePlane, setMeasurePlane] = useState<MeasurementPlane>('auto')
  const [measureOffset, setMeasureOffset] = useState<number | undefined>(undefined)
  const [measureItem, setMeasureItem] = useState<string>()
  const [measurePoints, setMeasurePoints] = useState<[Coord, Coord]>()
  const [selectedMeasurementId, setSelectedMeasurementId] = useState<string>()
  const [measurementBounds, setMeasurementBounds] = useState(new Map<string, MeasurementBounds>())
  const [sceneBoxes, setSceneBoxes] = useState<MeasurementBounds[]>([])
  const [measureViewDir, setMeasureViewDir] = useState<Coord | undefined>(undefined)
  function closeMeasurements() {
    setMeasureMode(null)
    setMeasureItem(undefined)
    setMeasurePoints(undefined)
    setMeasureOffset(undefined)
    setSelectedMeasurementId(undefined)
    onClose()
  }
  function changeMeasurementMode(mode: MeasurementMode) {
    if (mode === measureMode) return
    activateTool(mode, true)
    setMeasureItem(undefined)
    setMeasurePoints(undefined)
    setMeasureOffset(undefined)
    setMeasureViewDir(viewDirection())
    setMeasureMode(mode)
  }
  const measurementPins = project.measurements ?? EMPTY_MEASUREMENTS
  const activeMeasurement = useMemo<MeasurementPin | undefined>(() => {
    if (measureMode === 'item' && measureItem) return { id: 'preview', kind: 'item', itemId: measureItem }
    if (measureMode === 'points' && measurePoints) {
      return {
        id: 'preview',
        kind: 'points',
        points: measurePoints,
        plane: measurePlane,
        ...(measureOffset !== undefined ? { offset: measureOffset } : {}),
      }
    }
  }, [measureMode, measureItem, measurePoints, measurePlane, measureOffset])
  const matchingMeasurementPin = activeMeasurement?.kind === 'item'
    ? measurementPins.find((pin) => pin.kind === 'item' && pin.itemId === activeMeasurement.itemId)
    : undefined
  const currentReading = useMemo(
    () => activeMeasurement && readMeasurement(activeMeasurement, measurementBounds, project.parts, objects, sceneBoxes, measureViewDir),
    [activeMeasurement, measurementBounds, project.parts, objects, sceneBoxes, measureViewDir],
  )
  const savedReadings = useMemo(
    () => measurementPins.flatMap((pin) => readMeasurement(pin, measurementBounds, project.parts, objects, sceneBoxes, measureViewDir) ?? []),
    [measurementPins, measurementBounds, project.parts, objects, sceneBoxes, measureViewDir],
  )
  const selectedPin = useMemo(
    () => measurementPins.find((pin) => pin.id === selectedMeasurementId),
    [measurementPins, selectedMeasurementId],
  )
  const selectedReading = useMemo(
    () => savedReadings.find((r) => r.id === selectedMeasurementId),
    [savedReadings, selectedMeasurementId],
  )
  const measurementOverlays = useMemo(() => {
    if (!measureMode || hideOverlays) return
    const saved = savedReadings.flatMap(({ id, overlay }) =>
      overlay && id !== matchingMeasurementPin?.id ? [{ ...overlay, bounds: undefined }] : [],
    )
    return currentReading?.overlay ? [...saved, currentReading.overlay] : saved
  }, [measureMode, hideOverlays, savedReadings, matchingMeasurementPin, currentReading])
  function pinMeasurement() {
    if (!activeMeasurement || !currentReading?.overlay || matchingMeasurementPin) return
    const id = uid()
    commitPins([...measurementPins, { ...activeMeasurement, id }])
    setSelectedMeasurementId(id)
    setMeasureOffset(undefined)
    if (activeMeasurement.kind === 'points') clearViewport()
  }
  function updateSavedMeasurement(id: string, patch: { plane?: MeasurementPlane; offset?: number | undefined }) {
    commitPins(
      measurementPins.map((entry) => {
        if (entry.id !== id || entry.kind !== 'points') return entry
        const next: MeasurementPin = { ...entry }
        if (patch.plane !== undefined) next.plane = patch.plane
        if ('offset' in patch) {
          if (patch.offset === undefined) delete next.offset
          else next.offset = patch.offset
        }
        return next
      }),
    )
  }
  function updateMeasurementPlane(next: MeasurementPlane) {
    setMeasureViewDir(viewDirection())
    if (!activeMeasurement && selectedPin?.kind === 'points') {
      updateSavedMeasurement(selectedPin.id, { plane: next, offset: undefined })
      return
    }
    setMeasurePlane(next)
    setMeasureOffset(undefined)
  }
  function updateMeasurementOffset(next: number | undefined) {
    if (!activeMeasurement && selectedPin?.kind === 'points') {
      updateSavedMeasurement(selectedPin.id, { offset: next })
      return
    }
    setMeasureOffset(next)
  }
  function selectSavedMeasurement(pin: MeasurementPin) {
    setSelectedMeasurementId(pin.id)
    if (!measureMode) {
      prepareOpen()
      setMeasureViewDir(viewDirection())
      setMeasureMode(pin.kind === 'points' ? 'points' : 'item')
      activateTool(pin.kind === 'points' ? 'points' : 'item', false)
      revealInspector()
    }
    if (pin.kind === 'points') {
      setMeasurePoints(undefined)
      setMeasurePlane(pin.plane ?? 'auto')
      setMeasureOffset(undefined)
    } else {
      setMeasureItem(pin.itemId)
    }
  }
  const refreshMeasurementBounds = useCallback((all: { map: Map<string, MeasurementBounds>; boxes: MeasurementBounds[] }) => {
    setMeasurementBounds((prev) => (all.map.size || prev.size ? all.map : prev))
    setSceneBoxes((prev) => (all.boxes.length || prev.length ? all.boxes : prev))
  }, [])

  return {
    measureMode, measurePlane, measureOffset, measureItem, measurePoints, setMeasureItem,
    selectedMeasurementId, setSelectedMeasurementId, measurementPins, activeMeasurement,
    matchingMeasurementPin, currentReading, savedReadings, selectedPin, selectedReading, measurementOverlays,
    closeMeasurements, changeMeasurementMode, pinMeasurement, updateMeasurementPlane, updateMeasurementOffset,
    selectSavedMeasurement, refreshMeasurementBounds,
    onMeasureItem: measureMode === 'item' ? (id: string) => { setMeasureItem(id); setSelectedMeasurementId(undefined) } : undefined,
    onMeasurePoints: measureMode === 'points'
      ? (pts?: [Coord, Coord]) => {
          setMeasurePoints(pts)
          setMeasureOffset(undefined)
          if (pts) {
            setSelectedMeasurementId(undefined)
            setMeasureViewDir(viewDirection())
          }
        }
      : undefined,
  }
}
