import type { ComponentProps } from 'react'
import { closePathNodes, insertPathNode, openPathNode, splitPathNode } from '@/features/edit-project'
import type { PinGroup } from '@/entities/project'
import type { EditorViewContext } from '../model/editorViewContext'
import { CornerActionsInspector } from './inspector/CornerActionsInspector'
import type { EditorRightSidebar } from './EditorRightSidebar'

const EMPTY_PINS: PinGroup[] = []
type PartInspector = ComponentProps<typeof EditorRightSidebar>['tools']['parts']

export function editorPartInspectorBindings({
  props,
  session,
  drawing,
  modes,
  editing,
}: EditorViewContext): PartInspector {
  const { template } = props
  const {
    p,
    sel,
    tool,
    custom,
    setCustom,
    viewport,
    moveTarget,
    setHoveredPartParam,
    message,
    open,
    commit,
    select,
    tx,
    penCount,
    continuing,
    rotation,
    filletDraft,
    setDiagnosticPoints,
    preferences: { settings, changeAddTab },
  } = session
  const {
    switchTool,
    current,
    selection: {
      selected,
      selectedObjs,
      single,
      active,
      selectNode,
      wholeGroup,
      hasSelectedPin,
      activeNodeList,
      activeNodeSet,
      knot,
      setNode,
      activePin,
      coincident,
      canBindNode,
    },
  } = drawing
  const {
    inspection: { inspectOpen },
    physicalMirrors,
  } = modes
  const {
    filletTarget,
    saveSelectionAsObject,
    selectionCommands: { ungroupSelection },
    profileCommands: { patch, previewRouteDiameter, sliderEvents, applyProfile },
    topologyCommands: {
      unlinkSymmetry,
      unbindSelection,
      join,
      continuePath,
      mirrorPeer,
      canSnapToSymmetry,
      snapNodeToSymmetry,
      canMergeMirror,
      mergeWithMirror,
      setKnot,
      removeNode,
      setSelectedKnotsSmooth,
      bindCurrentNode,
    },
    cornerCommands: {
      startFillet,
      clearCornerCut,
      updateCornerDraft,
      applyFillet,
      cancelFillet,
      restoreExistingCorner,
      editExistingCorner,
    },
    alignment: {
      canAlignNode, canAlignSelection, selectionReference, activeAlignment,
      startAlignment, cancelAlignment, segmentCount, applyStraightening, nodeSpan, applyNodeStraightening, straightenPlane,
    },
  } = editing
  const cornerActions = filletTarget && (
    <CornerActionsInspector target={filletTarget} startFillet={startFillet} clearCornerCut={clearCornerCut} />
  )
  return {
    selection: {
      count: sel.size,
      parts: selected,
      objects: selectedObjs,
      single,
      group: wholeGroup ? { name: p.groups[wholeGroup] } : undefined,
      rename: open,
      openJoints: () => open('joints'),
      join,
      symmetry: selected.some((part) => part.mirror)
        ? {
            axis: single?.mirror?.axis,
            peerName: mirrorPeer?.name,
            continuous: !!single && physicalMirrors.bySourceId.has(single.id),
            snap: canSnapToSymmetry ? snapNodeToSymmetry : undefined,
            merge: canMergeMirror ? mergeWithMirror : undefined,
            unlink: unlinkSymmetry,
          }
        : undefined,
      unbind: hasSelectedPin ? unbindSelection : undefined,
    },
    pen: { continuing: !!continuing, penCount, finish: (closed) => viewport.current?.finishPen(closed) },
    profile: { current, rotation, applyProfile, patch, setHoveredPartParam },
    route: { message, previewRouteDiameter, sliderEvents },
    diagnostic:
      single &&
      !single.route &&
      tool === 'select' &&
      moveTarget === 'node' &&
      activeNodeList.length === 1 &&
      !tx.kind &&
      !inspectOpen &&
      !template
        ? {
            part: single,
            index: active,
            parts: p.parts,
            pins: p.pins ?? EMPTY_PINS,
            plane: settings.plane,
            onHighlight: setDiagnosticPoints,
          }
        : undefined,
    nodes: single
      ? {
          points: {
            single,
            active,
            activeNodeList,
            activeNodeSet,
            selectNode,
            patch,
            moveTarget,
            begin: (rotate) => viewport.current?.begin(rotate),
          },
          knot,
          cornerDraft: filletDraft
            ? {
                filletDraft,
                updateCornerDraft,
                applyFillet,
                cancelFillet,
                restoreExistingCorner,
              }
            : undefined,
          knotActions: { setKnot, editExistingCorner, restoreExistingCorner },
          topology: {
            removeNode,
            insert: () => {
              const next = insertPathNode(single, active, p.pins)
              patch(next.changes, next.pins)
              setNode(next.index)
            },
            open: () => {
              const next = openPathNode(single, active, p.pins)
              patch(next.changes, next.pins)
              setNode(0)
              message('Контур разомкнут в узле ' + (active + 1))
            },
            split: () => {
              const next = splitPathNode(single, active, p)
              commit(next.changes)
              select(new Set([next.secondId]))
              setNode(0)
            },
            close: () => {
              const next = closePathNodes(single, p.pins)
              patch(next.changes, next.pins)
            },
          },
          setSelectedKnotsSmooth,
          pinActions: {
            pinSize: activePin?.nodes.length,
            canBind: canBindNode,
            coincidentCount: coincident.length,
            bindCurrentNode,
            unbindSelection,
          },
          alignment: canAlignNode || canAlignSelection || segmentCount >= 4
            ? {
                plane: activeAlignment?.plane,
                start: startAlignment,
                cancel: cancelAlignment,
                referenceIndex: canAlignSelection ? selectionReference : undefined,
                allowAxis: canAlignNode || canAlignSelection,
                span: segmentCount >= 4 ? { count: segmentCount, totalNodes: single.pts.length, apply: applyStraightening } : undefined,
                partKey: single.id,
                straightenPlane,
                nodeSpan: nodeSpan ? { range: nodeSpan, apply: applyNodeStraightening } : undefined,
              }
            : undefined,
          cornerActions,
        }
      : undefined,
    cornerActions,
    continuePath,
    drawing: { coords: custom, setCoords: setCustom, place: () => viewport.current?.place(custom) },
    construction: {
      switchTool,
      add: (tab) => {
        changeAddTab(tab)
        open('addObject')
      },
    },
    grouping: {
      onCreateGroup: () => open('group'),
      ungroup: selected.some((x) => x.group) || selectedObjs.some((o) => o.group) ? ungroupSelection : undefined,
      saveAsTemplate: template
        ? undefined
        : {
            disabled: !!tx.kind,
            run: () => saveSelectionAsObject(wholeGroup ? p.groups[wholeGroup] : single?.name),
          },
    },
  }
}
