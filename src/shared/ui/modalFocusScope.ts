const modalScopes: HTMLElement[] = []
const focusableSelector = [
  'button',
  'a[href]',
  'input:not([type="hidden"])',
  'select',
  'textarea',
  'summary',
  '[tabindex]',
  '[contenteditable="true"]',
].join(',')

function topModal() {
  return modalScopes.at(-1)
}

/** Read at event time: app-level dialogs also suspend an already mounted editor. */
export function hasActiveModal() {
  return Boolean(topModal())
}

function focusableWithin(dialog: HTMLElement) {
  return Array.from(dialog.querySelectorAll<HTMLElement>(focusableSelector)).filter(
    (element) =>
      element.tabIndex >= 0 &&
      !element.matches(':disabled') &&
      !element.closest('[inert], [hidden]') &&
      element.getClientRects().length > 0,
  )
}

function focusInside(dialog: HTMLElement) {
  const target = focusableWithin(dialog)[0] ?? dialog
  target.focus({ preventScroll: true })
}

/** One owner per dialog; only the top scope handles Escape, Tab and outside focus. */
export function attachModalFocusScope(
  dialog: HTMLElement,
  returnFocus: HTMLElement | null,
  close: () => void,
) {
  // Child layout effects may register first when dialogs are nested in React.
  const childIndex = modalScopes.findIndex((element) => dialog.contains(element))
  if (childIndex >= 0) modalScopes.splice(childIndex, 0, dialog)
  else modalScopes.push(dialog)
  // Preserve a child input's React autoFocus when it already owns focus.
  if (topModal() === dialog && !dialog.contains(document.activeElement)) focusInside(dialog)

  const focusin = (event: FocusEvent) => {
    if (topModal() === dialog && !dialog.contains(event.target as Node | null)) {
      focusInside(dialog)
    }
  }
  const keydown = (event: KeyboardEvent) => {
    if (topModal() !== dialog || event.defaultPrevented || event.isComposing) return
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      close()
      return
    }
    if (event.key !== 'Tab') return
    const items = focusableWithin(dialog)
    const active = document.activeElement
    const current = items.indexOf(active as HTMLElement)
    if (!items.length) {
      event.preventDefault()
      dialog.focus({ preventScroll: true })
    } else if (current < 0 || (event.shiftKey ? current === 0 : current === items.length - 1)) {
      event.preventDefault()
      items[event.shiftKey ? items.length - 1 : 0].focus({ preventScroll: true })
    }
  }
  document.addEventListener('focusin', focusin)
  window.addEventListener('keydown', keydown, true)
  return () => {
    const wasTop = topModal() === dialog
    const index = modalScopes.lastIndexOf(dialog)
    if (index >= 0) modalScopes.splice(index, 1)
    document.removeEventListener('focusin', focusin)
    window.removeEventListener('keydown', keydown, true)
    if (!wasTop) return
    const parent = topModal()
    if (returnFocus?.isConnected && !returnFocus.matches(':disabled') &&
        (!parent || parent.contains(returnFocus))) {
      returnFocus.focus({ preventScroll: true })
    } else if (parent) {
      focusInside(parent)
    }
  }
}
