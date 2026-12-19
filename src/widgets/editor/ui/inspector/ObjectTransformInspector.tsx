import { Vector3 } from 'three'
import { type SceneObject, type Part } from '@/entities/project'
import { transformSceneObjects } from '@/entities/project/catalog'
import { objectHasNodeHandles, objectNodeHandles } from '@/entities/project/geometry'
import { type MoveTarget } from '../../lib/view'
import { Points } from '../EditorFields'

type Props = {
  singleObj: SceneObject
  parts: Part[]
  active: number
  moveTarget: MoveTarget
  selectNode: (index: number, focus?: boolean) => void
  patchObjects: (changes: Partial<SceneObject>) => void
}

export function ObjectTransformInspector({
  singleObj,
  parts,
  active,
  moveTarget,
  selectNode,
  patchObjects,
}: Props) {
  const rotateAxis90 = (axisIdx: 0 | 1 | 2) => {
    const axisVec = new Vector3().setComponent(axisIdx, 1)
    const rotated = transformSceneObjects(
      [singleObj],
      new Set([singleObj.id]),
      new Vector3(),
      new Vector3(...singleObj.pos),
      axisVec,
      90,
    )[0]
    patchObjects({ rot: rotated.rot })
  }
  return (
    <>
      {singleObj &&
        objectHasNodeHandles(singleObj) &&
        (() => {
          const objHandles = objectNodeHandles(singleObj, parts)
          const activeH =
            moveTarget === 'node'
              ? objHandles[Math.max(0, Math.min(active, objHandles.length - 1))]
              : undefined
          return (
            <section>
              <h3>Регулируемые узлы</h3>
              <div
                className="plate-quick-seg mb-2 grid-cols-2!"
                role="group"
                aria-label="Выбор регулируемого узла"
              >
                <button
                  type="button"
                  className={moveTarget !== 'node' ? 'on' : ''}
                  onClick={() => selectNode(-1)}
                >
                  Весь
                </button>
                {objHandles.map((h, idx) => (
                  <button
                    key={h.label}
                    type="button"
                    className={moveTarget === 'node' && active === idx ? 'on' : ''}
                    onClick={() => selectNode(idx, true)}
                    title={h.hint}
                  >
                    {h.shortLabel}
                  </button>
                ))}
              </div>
              {activeH?.hint && <small className="param-hint">{activeH.hint}</small>}
            </section>
          )
        })()}
      <section>
        <h3>Позиция</h3>
        <Points a={singleObj.pos} set={(pos) => patchObjects({ pos })} />
      </section>
      <section>
        <h3>Поворот (°)</h3>
        <Points a={singleObj.rot} set={(rot) => patchObjects({ rot })} />
        <div className="rot-quick">
          <button type="button" onClick={() => rotateAxis90(0)}>
            X +90°
          </button>
          <button type="button" onClick={() => rotateAxis90(1)}>
            Y +90°
          </button>
          <button type="button" onClick={() => rotateAxis90(2)}>
            Z +90°
          </button>
          <button type="button" onClick={() => patchObjects({ rot: [0, 0, 0] })}>
            0°
          </button>
        </div>
      </section>
    </>
  )
}
