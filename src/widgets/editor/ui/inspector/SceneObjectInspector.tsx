import type { Dispatch, SetStateAction } from 'react'
import { driveTarget, fmt, type Part, type Project, type SceneObject } from '@/entities/project'
import { centers, normalizeObjectParams } from '@/entities/project/catalog'
import { resolveSkidPlateFrame } from '@/entities/project/geometry'
import type { MoveTarget } from '../../lib/view'
import type { EditorPickMode } from '../EditorStageHint'
import { AppearanceInspector } from './AppearanceInspector'
import { DriveInspector } from './DriveInspector'
import { InspectorGroupActions } from './InspectorGroupActions'
import { ObjectIdentityInspector } from './ObjectIdentityInspector'
import { ObjectLinksInspector } from './ObjectLinksInspector'
import { ObjectParameterFields } from './ObjectParameterFields'
import { ObjectTransformInspector } from './ObjectTransformInspector'
import { PlateBoundaryInspector } from './PlateBoundaryInspector'
import { ShockInspector } from './ShockInspector'
import type { SliderEvents } from './sliderEvents'

type Props = {
  object: SceneObject
  parts: Part[]
  objects: SceneObject[]
  links: Project['links']
  moveTarget: MoveTarget
  activeNode: number
  pickMode: EditorPickMode
  sliderEvents: SliderEvents
  selectNode: (index: number, focus?: boolean) => void
  setPickMode: (mode: EditorPickMode) => void
  patchObjects: (changes: Partial<SceneObject>) => void
  previewObjectParams: (params: SceneObject['params']) => void
  setHoveredParam: Dispatch<SetStateAction<{ objectId: string; key: string } | null>>
  message: (message: string) => void
  rename: () => void
  onOpenCustomBuilder: (id?: string) => void
  unlinkSymmetry: () => void
  unbindSelection: () => void
  onLinks: (links: Project['links']) => void
  reposition: () => void
  onFitShock: (fitted: SceneObject) => void
  onCreateGroup: () => void
  ungroupSelection: () => void
}

export function SceneObjectInspector({
  object,
  parts,
  objects,
  links,
  moveTarget,
  activeNode,
  pickMode,
  sliderEvents,
  selectNode,
  setPickMode,
  patchObjects,
  previewObjectParams,
  setHoveredParam,
  message,
  rename,
  onOpenCustomBuilder,
  unlinkSymmetry,
  unbindSelection,
  onLinks,
  reposition,
  onFitShock,
  onCreateGroup,
  ungroupSelection,
}: Props) {
  const normParams = normalizeObjectParams(object.type, object.params, object.customId)
  const plateFrame = object.type === 'skid_plate' ? resolveSkidPlateFrame(object, parts) : null
  const isLinkedPlate = object.type === 'skid_plate' && Boolean(object.sourcePartIds?.length)
  const chainMates = centers.map((label) => objects.find((o) => o.id === driveTarget(links, object.id, label)?.id))
  const mirrorPeerName = object.mirror ? objects.find((peer) => peer.id === object.mirror?.peer)?.name : undefined

  return (
    <>
      <ObjectIdentityInspector
        singleObj={object}
        parts={parts}
        mirrorPeerName={mirrorPeerName}
        rename={rename}
        onOpenCustomBuilder={onOpenCustomBuilder}
        unlinkSymmetry={unlinkSymmetry}
      />
      {object.type === 'skid_plate' && (
        <PlateBoundaryInspector
          singleObj={object}
          parts={parts}
          normParams={normParams}
          plateFrame={plateFrame}
          isPicking={pickMode === 'plateLines'}
          setPicking={(on) => setPickMode(on ? 'plateLines' : '')}
          patchObjects={patchObjects}
        />
      )}
      <section>
        {(object.type === 'sprocket' || object.type === 'chain') && (
          <DriveInspector
            singleObj={object}
            normParams={normParams}
            objects={objects}
            links={links}
            chainMates={chainMates}
            moveTarget={moveTarget}
            active={activeNode}
            selectNode={selectNode}
            patchObjects={patchObjects}
            onLinks={onLinks}
            reposition={reposition}
          />
        )}
        <ObjectParameterFields
          singleObj={object}
          chainMates={chainMates}
          patchObjects={patchObjects}
          previewObjectParams={previewObjectParams}
          setHoveredParam={setHoveredParam}
          message={message}
          sliderEvents={sliderEvents}
        />
      </section>
      {object.type === 'custom' && Object.keys(object.params).length > 0 && (
        <button type="button" className="btn wide" onClick={() => patchObjects({ params: {} })}>
          Сбросить параметры к шаблону
        </button>
      )}
      {isLinkedPlate && plateFrame ? (
        <section>
          <h3>Положение по линиям</h3>
          <p>
            Центр: {fmt(plateFrame.origin[0], 1)} / {fmt(plateFrame.origin[1], 1)} /{' '}
            {fmt(plateFrame.origin[2], 1)} мм. Пластина автоматически следует за привязанными линиями рамы.
          </p>
        </section>
      ) : (
        <>
          {object.type === 'shock' && (
            <ShockInspector
              singleObj={object}
              active={activeNode}
              moveTarget={moveTarget}
              selectNode={selectNode}
              reposition={reposition}
              onFit={onFitShock}
            />
          )}
          <ObjectTransformInspector
            singleObj={object}
            parts={parts}
            active={activeNode}
            moveTarget={moveTarget}
            selectNode={selectNode}
            patchObjects={patchObjects}
          />
          <ObjectLinksInspector
            singleObj={object}
            objects={objects}
            parts={parts}
            links={links}
            pickMode={pickMode}
            setPickMode={setPickMode}
            unbindSelection={unbindSelection}
            onLinks={onLinks}
            message={message}
          />
        </>
      )}
      <AppearanceInspector
        color={object.color}
        opacity={object.opacity}
        onColor={(color) => patchObjects({ color })}
        onOpacity={(opacity) => patchObjects({ opacity })}
      />
      <InspectorGroupActions onCreateGroup={onCreateGroup} ungroup={object.group ? ungroupSelection : undefined} />
    </>
  )
}
