import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { attachModalFocusScope } from './modalFocusScope'
import { X } from 'lucide-react'
export function Logo({ back }: { back?: () => void }) {
  return (
    <button className="logo flex items-center" onClick={back} title="KartLab · Проекты">
      <img src="/mark.svg" alt="" />
      Kart<span>Lab</span>
    </button>
  )
}
export function Modal({
  title,
  close,
  wide = false,
  full = false,
  children,
}: {
  title: string
  close: () => void
  wide?: boolean
  full?: boolean
  children: ReactNode
}) {
  const dialog = useRef<HTMLElement>(null)
  const closeRef = useRef(close)
  closeRef.current = close
  // Capture before the dialog's child autoFocus runs during the commit.
  const returnFocus = useRef<HTMLElement | null>(
    typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null,
  )
  useLayoutEffect(() => {
    if (!dialog.current) return
    return attachModalFocusScope(dialog.current, returnFocus.current, () => closeRef.current())
  }, [])
  return (
    <div
      className="cover"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <section
        ref={dialog}
        tabIndex={-1}
        className={'modal' + (wide ? ' wide' : '') + (full ? ' full' : '')}
        role="dialog"
        aria-modal
        aria-label={title}
      >
        <header className="flex items-center justify-between">
          <h2>{title}</h2>
          <button className="icon" aria-label="Закрыть" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </section>
    </div>
  )
}
export function NameForm({
  initial,
  close,
  save,
  title,
  action,
  busy = false,
  error,
}: {
  initial: string
  close: () => void
  save: (n: string) => void
  title: string
  action: string
  busy?: boolean
  error?: string
}) {
  return (
    <Modal title={title} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const n = String(new FormData(e.currentTarget).get('name')).trim()
          if (n && !busy) save(n)
        }}
      >
        <input
          className="field w-full"
          aria-label="Название"
          name="name"
          required
          maxLength={70}
          autoFocus
          onFocus={(e) => e.target.select()}
          defaultValue={initial}
        />
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <button type="button" className="btn" disabled={busy} onClick={close}>
            Отмена
          </button>
          <button className="btn primary" disabled={busy}>{action}</button>
        </div>
      </form>
    </Modal>
  )
}
