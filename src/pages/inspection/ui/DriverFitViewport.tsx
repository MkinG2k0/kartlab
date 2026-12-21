import { useEffect, useRef, useState } from 'react'
import { Box, Focus } from 'lucide-react'
import type { Project, SceneObject } from '@/entities/project'
import type { DriverPose } from '@/features/driver-fit'
import { createDriverFitScene } from '../model/driverFitScene'

export function DriverFitViewport({ project, seat, pose, radius }: {
  project: Project; seat?: SceneObject; pose?: DriverPose; radius: number
}) {
  const stage = useRef<HTMLDivElement>(null)
  const view = useRef<ReturnType<typeof createDriverFitScene> | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  useEffect(() => {
    if (!stage.current) return
    try {
      const renderer = createDriverFitScene(stage.current, () => setUnavailable(true))
      view.current = renderer
      return () => { view.current = null; renderer.dispose() }
    } catch { setUnavailable(true) }
  }, [])
  useEffect(() => {
    try { view.current?.setProject(project) } catch { setUnavailable(true) }
  }, [project.parts, project.objects]) // Model geometry does not depend on stored fit settings.
  useEffect(() => { view.current?.setPose(pose, seat, radius) }, [pose, seat, radius])
  return <section className="relative overflow-hidden rounded-xl border border-neutral-800 bg-[#20232b]" aria-label="Вид примерки">
    <div ref={stage} className="h-[min(60dvh,630px)] min-h-[280px]" />
    {unavailable && <p role="status" className="absolute inset-0 grid place-items-center bg-neutral-900 px-6 text-center text-sm text-neutral-300">
      3D-вид недоступен. Числа примерки остаются доступны.
    </p>}
    {!unavailable && <div className="absolute left-3 top-3 flex flex-wrap gap-2">
      <button type="button" className="btn" onClick={() => view.current?.frame(true)}><Focus size={16} /> Сбоку</button>
      <button type="button" className="btn" onClick={() => view.current?.frame(false)}><Box size={16} /> 3D</button>
    </div>}
  </section>
}
