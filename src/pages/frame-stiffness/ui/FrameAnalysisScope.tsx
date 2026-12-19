import { useMemo, useState } from 'react'
import type { Project } from '@/entities/project'
import { extractSwingarmFrame } from '@/features/frame-stiffness'

export function useFrameAnalysisScope(project: Project) {
  const arms = useMemo(() => (project.objects ?? []).filter((object) => object.type === 'rear_swingarm'), [project.objects])
  const [scopeId, setScopeId] = useState('')
  const [wall, setWall] = useState('2')
  const arm = arms.find((object) => object.id === scopeId)
  const frame = useMemo(() => {
    if (!arm) return null
    try {
      return { geometry: extractSwingarmFrame(arm, Number(wall.replace(',', '.'))), error: '' }
    } catch (error) {
      return { geometry: null, error: error instanceof Error ? error.message : 'Не удалось построить схему маятника.' }
    }
  }, [arm, wall])
  const isolated = useMemo((): Project | undefined => arm && frame?.geometry ? {
    id: project.id + ':rear-swingarm:' + arm.id, name: arm.name, date: project.date,
    parts: frame.geometry.parts, pins: frame.geometry.pins, groups: {},
  } : undefined, [arm, frame, project.id, project.date])
  return { arms, arm, scopeId, setScopeId, wall, setWall, frame, isolated }
}

export function FrameAnalysisScope({ scope, onChange }: { scope: ReturnType<typeof useFrameAnalysisScope>; onChange: () => void }) {
  const { arms, arm, scopeId, setScopeId, wall, setWall, frame } = scope
  if (!arms.length) return null
  return (
    <div className="bg-neutral-950 px-4 pt-4 text-sm text-neutral-50 sm:px-7">
      <div className="mx-auto max-w-[1444px] space-y-2 rounded-xl border border-neutral-700 bg-neutral-900/80 p-3">
        <div className="flex flex-wrap gap-3">
          <label className="flex flex-wrap items-center gap-2">Что считать
            <select className="max-w-full rounded-md border border-neutral-600 bg-neutral-950 p-2"
              value={arm ? scopeId : ''} onChange={(e) => { setScopeId(e.target.value); onChange() }}>
              <option value="">Основная рама</option>
              {arms.map((item) => <option value={item.id} key={item.id}>Рама маятника: {item.name}</option>)}
            </select>
          </label>
          {arm && <label className="flex items-center gap-2">Стенка труб, мм
            <input className="w-20 rounded-md border border-neutral-600 bg-neutral-950 p-2"
              inputMode="decimal" value={wall} onChange={(e) => setWall(e.target.value)} />
          </label>}
        </div>
        {arm && <p className="text-xs text-neutral-300">
          Отдельный условный стенд: фиксация у втулок, нагрузка у опор вала. Реальные шарниры, вал и амортизаторы не моделируются.
          Стенка не задана у объекта: замени начальные 2 мм своим размером.
        </p>}
        {frame?.error && <p role="alert" className="text-sm text-red-300">{frame.error}</p>}
      </div>
    </div>
  )
}
