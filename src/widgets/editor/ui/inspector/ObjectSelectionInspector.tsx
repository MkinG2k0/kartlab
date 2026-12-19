import { FlipHorizontal2, Pencil } from 'lucide-react'
import type { SceneObject } from '@/entities/project'
import { AppearanceInspector } from './AppearanceInspector'
import { InspectorGroupActions } from './InspectorGroupActions'

type Props = {
  objects: SceneObject[]
  group?: { name: string; rename: () => void }
  onCreateGroup: () => void
  ungroupSelection: () => void
  unlinkSymmetry: () => void
  patchObjects: (changes: Partial<SceneObject>) => void
  saveAsTemplate?: { disabled: boolean; run: () => void }
}

export function ObjectSelectionInspector({
  objects,
  group,
  onCreateGroup,
  ungroupSelection,
  unlinkSymmetry,
  patchObjects,
  saveAsTemplate,
}: Props) {
  const first = objects[0]
  if (!first) return null
  return (
    <>
      <section className="ins-name">
        <button disabled={!group} onClick={group?.rename}>
          <span>{group ? group.name : 'Выбрано элементов · ' + objects.length}</span>
          {group && <Pencil />}
        </button>
        {objects.some((o) => o.mirror) && (
          <div className="sym-link-box">
            <span>Есть связанные по симметрии элементы</span>
            <button className="btn wide" onClick={unlinkSymmetry}>
              <FlipHorizontal2 />
              Отвязать симметрию
            </button>
          </div>
        )}
      </section>
      <AppearanceInspector
        color={first.color}
        opacity={first.opacity}
        onColor={(color) => patchObjects({ color })}
        onOpacity={(opacity) => patchObjects({ opacity })}
      />
      <InspectorGroupActions
        onCreateGroup={onCreateGroup}
        ungroup={objects.some((o) => o.group) ? ungroupSelection : undefined}
        saveAsTemplate={saveAsTemplate}
      />
    </>
  )
}
