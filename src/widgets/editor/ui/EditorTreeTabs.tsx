export type EditorTreeTab = 'parts' | 'measurements'

type Props = {
  tab: EditorTreeTab
  partCount: number
  measurementCount: number
  chooseTab: (tab: EditorTreeTab) => void
}

export function EditorTreeTabs({ tab, partCount, measurementCount, chooseTab }: Props) {
  return (
    <div
      className="tree-tabs"
      role="tablist"
      aria-label="Раздел левой панели"
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault()
          const next = tab === 'parts' ? 'measurements' : 'parts'
          chooseTab(next)
        }
      }}
    >
      <button
        type="button"
        id="left-tab-parts"
        role="tab"
        className="tree-tab"
        aria-selected={tab === 'parts'}
        tabIndex={tab === 'parts' ? 0 : -1}
        onClick={() => chooseTab('parts')}
      >
        Детали <small>{partCount}</small>
      </button>
      <button
        type="button"
        id="left-tab-measurements"
        role="tab"
        className="tree-tab"
        aria-selected={tab === 'measurements'}
        tabIndex={tab === 'measurements' ? 0 : -1}
        onClick={() => chooseTab('measurements')}
      >
        Замеры <small>{measurementCount}</small>
      </button>
    </div>
  )
}
