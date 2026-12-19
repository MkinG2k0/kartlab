import type { Part, SceneObject } from '@/entities/project'
import { objectHasNodeHandles, objectNodeHandles } from '@/entities/project/geometry'
import type { GizmoSpace, MoveTarget } from '../lib/view'

type Props = {
  gizmoSpace: GizmoSpace
  setGizmoSpace: (space: GizmoSpace) => void
  refEdgeName: string
  chooseReferenceEdge: () => void
  moveTarget: MoveTarget
  part?: { move: (target: MoveTarget) => void; bind?: { count: number; apply: () => void } }
  object?: {
    value: SceneObject
    parts: Part[]
    activeNode: number
    selectNode: (index: number, focus?: boolean) => void
  }
  unbind?: () => void
}

export function EditorMoveControls({
  gizmoSpace,
  setGizmoSpace,
  refEdgeName,
  chooseReferenceEdge,
  moveTarget,
  part,
  object,
  unbind,
}: Props) {
  return (
    <div className="gizmo-bar" role="group" aria-label="Оси перемещения">
      <button className={gizmoSpace === 'world' ? 'on' : ''} onClick={() => setGizmoSpace('world')}>
        Оси XYZ
      </button>
      <button className={gizmoSpace === 'local' ? 'on' : ''} onClick={() => setGizmoSpace('local')}>
        Вдоль грани
      </button>
      <button
        className={gizmoSpace === 'ref' ? 'on' : ''}
        onClick={chooseReferenceEdge}
        title="Выбрать другую трубу как направляющую грань"
      >
        {gizmoSpace === 'ref' && refEdgeName ? 'Грань: ' + refEdgeName : 'Указать грань'}
      </button>
      {part && (
        <>
          <i />
          <button className={moveTarget === 'part' ? 'on' : ''} onClick={() => part.move('part')}>
            Деталь
          </button>
          <button className={moveTarget === 'node' ? 'on' : ''} onClick={() => part.move('node')}>
            Узел
          </button>
          {part.bind && (
            <button
              className="pin-btn"
              title="Привязать все совпадающие точки в этом узле"
              onClick={part.bind.apply}
            >
              Привязать ({part.bind.count})
            </button>
          )}
        </>
      )}
      {object &&
        objectHasNodeHandles(object.value) &&
        (() => {
          const objHandles = objectNodeHandles(object.value, object.parts)
          const activeH =
            moveTarget === 'node'
              ? objHandles[Math.max(0, Math.min(object.activeNode, objHandles.length - 1))]
              : undefined
          return (
            <>
              <i />
              <button className={moveTarget === 'part' ? 'on' : ''} onClick={() => object.selectNode(-1)}>
                Объект
              </button>
              <button
                className={moveTarget === 'node' ? 'on' : ''}
                onClick={() =>
                  object.selectNode(Math.max(0, Math.min(object.activeNode, objHandles.length - 1)), true)
                }
                title={activeH?.hint ?? 'Регулировка отдельного узла стрелками без переноса всего объекта'}
              >
                {activeH ? 'Узел: ' + activeH.shortLabel : 'Узел'}
              </button>
            </>
          )
        })()}
      {unbind && (
        <button
          className="pin-btn warn"
          title="Отвязать точку или деталь, чтобы двигать её отдельно"
          onClick={unbind}
        >
          Разделить привязку
        </button>
      )}
    </div>
  )
}
