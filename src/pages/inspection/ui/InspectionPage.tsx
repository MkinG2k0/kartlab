import { useEffect, useState, type ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'

const tabs = [
  ['section', 'Сечение'],
  ['kinematics', 'Кинематика'],
  ['stiffness', 'Жёсткость'],
] as const
export type InspectionMode = (typeof tabs)[number][0]
type SceneMode = Exclude<InspectionMode, 'stiffness'>

type Props = {
  projectName: string
  mode: InspectionMode
  onModeChange: (mode: InspectionMode) => void
  onBack: () => void
  renderScene: (mode: SceneMode, active: boolean) => ReactNode
  renderStiffness: () => ReactNode
}

export function InspectionPage({ projectName, mode, onModeChange, onBack, renderScene, renderStiffness }: Props) {
  const [lastSceneMode, setLastSceneMode] = useState<SceneMode | null>(null)
  const [visitedStiffness, setVisitedStiffness] = useState(false)
  const sceneMode = mode === 'stiffness' ? lastSceneMode : mode
  const sceneActive = mode !== 'stiffness'

  useEffect(() => {
    if (mode === 'stiffness') setVisitedStiffness(true)
    else setLastSceneMode(mode)
  }, [mode])

  return (
    <div className="flex h-dvh flex-col bg-neutral-950 text-neutral-50">
      <header className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-neutral-800 bg-neutral-900 px-4 py-3 sm:px-6">
        <button type="button" className="btn" onClick={onBack}>
          <ArrowLeft aria-hidden="true" /> В редактор
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="text-sm font-semibold">Инспекция</h1>
          <p className="truncate text-xs text-neutral-400" title={projectName}>{projectName}</p>
        </div>
        <nav className="flex flex-wrap gap-1" aria-label="Режимы инспекции">
          {tabs.map(([value, name]) => (
            <button type="button" key={value} className={mode === value ? 'btn primary' : 'btn'}
              aria-pressed={mode === value} onClick={() => onModeChange(value)}>{name}</button>
          ))}
        </nav>
      </header>
      {sceneMode !== null && (
        <div hidden={!sceneActive} className="min-h-0 flex-1">
          {renderScene(sceneMode, sceneActive)}
        </div>
      )}
      {(mode === 'stiffness' || visitedStiffness) && (
        <div hidden={sceneActive} className="min-h-0 flex-1 overflow-y-auto">
          {renderStiffness()}
        </div>
      )}
    </div>
  )
}
