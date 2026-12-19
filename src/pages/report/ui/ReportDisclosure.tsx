import { useId, useState, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'

type Props = { headingId: string; title: string; children: ReactNode }

export function ReportDisclosure({ headingId, title, children }: Props) {
  const panelId = useId()
  const [open, setOpen] = useState(false)

  return (
    <section className="report-section report-disclosure" aria-labelledby={headingId}>
      <h2 id={headingId} className="m-0 text-[15px] font-semibold">
        <button
          type="button"
          className="report-disclosure-head flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((previous) => !previous)}
        >
          <ChevronRight
            className="report-disclosure-icon"
            aria-hidden="true"
          />
          {title}
        </button>
      </h2>
      <div id={panelId} className="report-disclosure-panel" data-open={open} inert={!open}>
        <div className="report-disclosure-clip">
          <div className="report-disclosure-content">{children}</div>
        </div>
      </div>
    </section>
  )
}
