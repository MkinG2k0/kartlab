import type { KeyboardEventHandler } from 'react'

/** One preview transaction ends at pointer-up, blur or an accepted key. */
export type SliderEvents = {
  onPointerCancel: () => void
  onPointerUp: () => void
  onBlur: () => void
  onKeyUp: KeyboardEventHandler<HTMLInputElement>
}
