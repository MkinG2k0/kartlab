import type { ComponentProps } from 'react'
import type { Tool } from '../lib/view'
import { EditorPartToolsInspector } from './inspector/EditorPartToolsInspector'
import { ObjectSelectionInspector } from './inspector/ObjectSelectionInspector'
import { PlacementInspector } from './inspector/PlacementInspector'
import { SceneObjectInspector } from './inspector/SceneObjectInspector'

type Props = {
  tool: Tool
  selectedCount: number
  reset: () => void
  placement?: ComponentProps<typeof PlacementInspector>
  object?: ComponentProps<typeof SceneObjectInspector>
  objectSelection?: ComponentProps<typeof ObjectSelectionInspector>
  parts: Omit<ComponentProps<typeof EditorPartToolsInspector>, 'tool'>
}

export function EditorToolInspector({ tool, selectedCount, reset, placement, object, objectSelection, parts }: Props) {
  const title =
    tool === 'pen' ? 'Перо' :
      tool === 'measure' ? 'Замер' :
        tool === 'place' ? 'Размещение' :
          selectedCount ? 'Свойства' : 'Новая деталь'
  return (
    <>
      {(tool !== 'select' || selectedCount > 0) && (
        <header>
          <h2>{title}</h2>
          <span>мм</span>
        </header>
      )}
      {tool === 'measure' ? (
        <section>
          <h3>Расстояние между точками</h3>
          <p>
            Щёлкните по двум концам деталей или точкам сетки. Расстояние и разности координат появятся
            внизу.
          </p>
          <button className="btn wide" onClick={reset}>
            Завершить замер
          </button>
        </section>
      ) : tool === 'place' && placement ? (
        <PlacementInspector {...placement} />
      ) : object ? (
        <SceneObjectInspector {...object} />
      ) : objectSelection ? (
        <ObjectSelectionInspector {...objectSelection} />
      ) : (
        <EditorPartToolsInspector {...parts} tool={tool} />
      )}
    </>
  )
}
