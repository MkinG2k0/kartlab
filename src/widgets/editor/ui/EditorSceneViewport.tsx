import type { ComponentProps, Dispatch, RefObject, SetStateAction } from 'react'
import type { SceneObject, Symmetry } from '@/entities/project'
import type { useInspectionTimeline } from '@/features/inspect-project'
import type { View, Rotation } from '../lib/view'
import type { useAssemblyWalkthrough } from '../model/useAssemblyWalkthrough'
import { AssemblyPanel } from './AssemblyPanel'
import { EditorInspectionOverlay, EditorInspectionTimeline } from './EditorInspectionOverlays'
import { EditorMoveControls } from './EditorMoveControls'
import { EditorRotationPanel } from './EditorRotationPanel'
import { EditorScenePickNotice, EditorSymmetryControls } from './EditorSceneOptions'
import { EditorStageHint, type EditorPickMode } from './EditorStageHint'
import { EditorNoWebGLNotice, EditorViewport } from './EditorViewport'
import { EditorViewportControls } from './EditorViewportControls'

type Inspection = ReturnType<typeof useInspectionTimeline>
type Assembly = Pick<
  ReturnType<typeof useAssemblyWalkthrough>,
  | 'assemblyOpen'
  | 'assemblyPlan'
  | 'assemblyProgress'
  | 'assemblyDoneSet'
  | 'currentAssemblyStep'
  | 'assemblySummary'
  | 'assemblyReportById'
  | 'setAssemblyProgress'
  | 'closeAssembly'
  | 'completeAndAdvanceAssembly'
  | 'toggleAssemblyStepDone'
  | 'toggleAssemblyGroupDone'
  | 'stepAssemblyBy'
  | 'jumpToNextAssemblyGroup'
  | 'resetAssemblyProgress'
>
type StageHint = Omit<
  ComponentProps<typeof EditorStageHint>,
  'assembly' | 'pickMode' | 'selection' | 'showLines' | 'undoPen' | 'finishPen'
>
type MoveControls = Omit<ComponentProps<typeof EditorMoveControls>, 'chooseReferenceEdge'>

type Props = {
  canvas: RefObject<HTMLCanvasElement | null>
  viewport: RefObject<View | null>
  controls: Omit<ComponentProps<typeof EditorViewportControls>, 'frameSelection'>
  showLines: boolean
  noGL: boolean
  note: string
  workspace: boolean
  inspection: Inspection
  assembly: Assembly
  pickedObject?: SceneObject
  pickMode: EditorPickMode
  scenePickMode: EditorPickMode
  setPickMode: Dispatch<SetStateAction<EditorPickMode>>
  symmetry: Symmetry
  setSymmetry: Dispatch<SetStateAction<Symmetry>>
  mirrorSelection: () => void
  selection: ReadonlySet<string>
  select: (ids: Set<string>) => void
  rotation?: Rotation
  allRound: boolean
  move: MoveControls
  hint: StageHint
}

export function EditorSceneViewport({
  canvas,
  viewport,
  controls,
  showLines,
  noGL,
  note,
  workspace,
  inspection,
  assembly,
  pickedObject,
  pickMode,
  scenePickMode,
  setPickMode,
  symmetry,
  setSymmetry,
  mirrorSelection,
  selection,
  select,
  rotation,
  allRound,
  move,
  hint,
}: Props) {
  const {
    assemblyOpen,
    assemblyPlan,
    assemblyProgress,
    assemblyDoneSet,
    currentAssemblyStep,
    assemblySummary,
    assemblyReportById,
    setAssemblyProgress,
    closeAssembly,
    completeAndAdvanceAssembly,
    toggleAssemblyStepDone,
    toggleAssemblyGroupDone,
    stepAssemblyBy,
    jumpToNextAssemblyGroup,
    resetAssemblyProgress,
  } = assembly
  const { inspectOpen } = inspection
  return (
    <EditorViewport canvas={canvas} inspecting={inspectOpen} showLines={showLines}>
      <EditorViewportControls {...controls} frameSelection={() => viewport.current?.frame(true)} />
      {pickMode === 'plateLines' && (
        <EditorScenePickNotice
          mode={{ kind: 'plate', partCount: pickedObject?.sourcePartIds?.length ?? 0 }}
          done={() => setPickMode('')}
        />
      )}
      {(pickMode === 'linkObject' || pickMode === 'linkObjectKeepPos') && pickedObject && (
        <EditorScenePickNotice
          mode={{ kind: pickMode === 'linkObjectKeepPos' ? 'fixed-link' : 'link', objectName: pickedObject.name }}
          done={() => setPickMode('')}
        />
      )}
      {!workspace && !assemblyOpen && symmetry.enabled && (
        <EditorSymmetryControls
          symmetry={symmetry}
          setAxis={(axis) => setSymmetry((prev) => ({ ...prev, axis }))}
          setOrigin={(origin) => setSymmetry((prev) => ({ ...prev, origin }))}
          pickingOrigin={pickMode === 'symmetry'}
          toggleOriginPicking={() => setPickMode((mode) => (mode === 'symmetry' ? '' : 'symmetry'))}
          mirror={selection.size > 0 ? mirrorSelection : undefined}
        />
      )}
      {noGL && <EditorNoWebGLNotice />}
      {assemblyOpen && (
        <AssemblyPanel
          plan={assemblyPlan}
          doneSet={assemblyDoneSet}
          currentStep={currentAssemblyStep}
          ghostFuture={assemblyProgress.ghostFuture}
          autoFocus={assemblyProgress.autoFocus}
          reportById={assemblyReportById}
          onClose={closeAssembly}
          onCompleteAndNext={completeAndAdvanceAssembly}
          onToggleStepDone={toggleAssemblyStepDone}
          onToggleGroupDone={toggleAssemblyGroupDone}
          onPrevStep={() => stepAssemblyBy(-1)}
          onNextStep={() => stepAssemblyBy(1)}
          onNextGroup={jumpToNextAssemblyGroup}
          onFocusCurrent={() => {
            if (currentAssemblyStep) {
              select(new Set([currentAssemblyStep.id]))
              requestAnimationFrame(() => viewport.current?.frame(true))
            }
          }}
          onToggleGhostFuture={(ghostFuture) => setAssemblyProgress((prev) => ({ ...prev, ghostFuture }))}
          onToggleAutoFocus={(autoFocus) => setAssemblyProgress((prev) => ({ ...prev, autoFocus }))}
          onResetProgress={resetAssemblyProgress}
        />
      )}
      {inspectOpen && !workspace && <EditorInspectionOverlay inspection={inspection} />}
      {note && <div className="toast warning">{note}</div>}
      {rotation ? (
        <EditorRotationPanel
          rotation={rotation}
          allRound={allRound}
          chooseAxis={(axis) => viewport.current?.chooseAxis(axis)}
          inputAngle={(angle) => viewport.current?.rotationInput(angle)}
          cancel={() => viewport.current?.clear()}
          finish={() => viewport.current?.finish()}
        />
      ) : (
        <>
          {!assemblyOpen && selection.size > 0 && hint.tool === 'select' && !scenePickMode && (
            <EditorMoveControls {...move} chooseReferenceEdge={() => setPickMode('refEdge')} />
          )}
          {!inspectOpen && (
            <EditorStageHint
              {...hint}
              pickMode={scenePickMode}
              selection={selection.size > 0}
              showLines={showLines}
              assembly={
                assemblyOpen && currentAssemblyStep
                  ? {
                      current: currentAssemblyStep.stepIndex + 1,
                      total: assemblySummary.total,
                      name: currentAssemblyStep.name,
                    }
                  : undefined
              }
              undoPen={() => viewport.current?.undoPen()}
              finishPen={() => viewport.current?.finishPen()}
            />
          )}
          {inspectOpen && <EditorInspectionTimeline inspection={inspection} />}
        </>
      )}
    </EditorViewport>
  )
}
