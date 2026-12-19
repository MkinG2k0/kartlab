import { useLayoutEffect, type RefObject } from 'react'
import { View } from './view'

type ViewState = ConstructorParameters<typeof View>[1]

/** Own the canvas adapter's lifetime without owning the editor's model or tools. */
export function useEditorViewport(
  canvas: RefObject<HTMLCanvasElement | null>,
  viewport: RefObject<View | null>,
  state: ViewState,
  onUnavailable: () => void,
  cleanup: () => void,
) {
  useLayoutEffect(() => {
    try {
      viewport.current = new View(canvas.current!, state)
    } catch (error) {
      console.error(error)
      onUnavailable()
    }
    return () => {
      viewport.current?.destroy()
      cleanup()
    }
  }, [])
  useLayoutEffect(() => viewport.current?.update(state))
}
