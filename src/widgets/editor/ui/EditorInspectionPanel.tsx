import type { ReactNode } from 'react'
import { ArrowUpRight, ScanEye, X } from 'lucide-react'

type InspectionTab = 'section' | 'kinematics'
type Props = {
  tab: InspectionTab
  chooseTab: (tab: InspectionTab) => void
  close: () => void
  openStiffness?: () => void
  children: ReactNode
}

export function EditorInspectionPanel({ tab, chooseTab, close, openStiffness, children }: Props) {
  return (
    <div className="inspect-panel" role="region" aria-label="Режим инспекции">
      <div className="inspect-head">
        <span className="inspect-title">
          <ScanEye size={15} />
          Инспекция CAD
        </span>
        <button
          type="button"
          className="icon"
          aria-label="Закрыть инспекцию"
          title="Закрыть инспекцию"
          onClick={close}
        >
          <X size={15} />
        </button>
      </div>
      <div className="plate-quick-seg inspect-tabs" role="tablist" aria-label="Инструменты инспекции">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'section'}
          className={tab === 'section' ? 'on' : ''}
          onClick={() => chooseTab('section')}
        >
          Сечение
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'kinematics'}
          className={tab === 'kinematics' ? 'on' : ''}
          onClick={() => chooseTab('kinematics')}
        >
          Кинематика
        </button>
      </div>
      {openStiffness && (
        <button type="button" className="btn compact mb-2 w-full" onClick={openStiffness}>
          Жёсткость рамы <ArrowUpRight size={14} aria-hidden="true" />
        </button>
      )}
      {children}
    </div>
  )
}
