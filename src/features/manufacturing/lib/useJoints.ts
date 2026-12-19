import { useEffect, useMemo, useRef, useState } from 'react'
import { computeCad } from '../worker/cadClient'
import { geometryKey, partGeometry, type CutMesh } from '@/entities/project/geometry'
import type { Project } from '@/entities/project'
import { cutPlanInputs, prepareCutPlan, type CutPlanningMode } from '../model/cutPlanning'

// Dependencies of each cut include the cutting envelopes of its neighbours,
// but not changes to names, selection, groups, or paint. Visibility
// affects which parts receive meshes, not which authored parts are cutters.
function prepare(input: ReturnType<typeof cutPlanInputs>, cutContours: boolean) {
  const { plan, contextParts, outputParts, rules } = prepareCutPlan(input)
  const keys = new Map<string, string>()
  const geometry = new Map(contextParts.map((part) => [part.id, partGeometry(part)]))
  for (const { id } of outputParts) {
    const ends = plan.ends.get(id)
    if (!ends) continue
    const tools = ends
      .flatMap((e) => e.cutters ?? [])
      .map((tool) => [geometry.get(tool), plan.ends.get(tool)?.map((e) => [e.plane, e.gap])])
    keys.set(id, JSON.stringify([geometry.get(id), ends, tools, cutContours]))
  }
  return { keys, plan, parts: contextParts, rules }
}
type CacheEntry = { key: string; mesh: CutMesh }
export function useJoints(p: Project, cutContours = false, mode: CutPlanningMode = 'authored') {
  const input = useMemo(() => cutPlanInputs(p, mode), [p.parts, p.joints, mode])
  const signature = useMemo(() => JSON.stringify([
    geometryKey(input.contextParts, input.rules),
    input.rules.length ? input.outputParts.map((part) => part.id) : [],
    cutContours,
  ]), [input, cutContours])
  const prepared = useMemo(() => prepare(input, cutContours), [signature])
  const cache = useRef(new Map<string, CacheEntry>())
  const [progress, setProgress] = useState(0)
  const [completed, setCompleted] = useState<{
    data: typeof prepared
    meshes: Map<string, CutMesh>
    warnings: string[]
  }>()
  const available = useMemo(() => {
    const meshes = new Map<string, CutMesh>()
    for (const [id, key] of prepared.keys) {
      const prev = cache.current.get(id)
      if (prev?.key === key) meshes.set(id, prev.mesh)
    }
    return meshes
  }, [prepared])
  const [retry, again] = useState(0)
  useEffect(() => {
    const abort = new AbortController()
    const changed = new Set([...prepared.keys.keys()].filter((id) => !available.has(id)))
    setProgress(0)
    if (!changed.size) {
      setCompleted({ data: prepared, meshes: available, warnings: prepared.plan.issues })
      return
    }
    const timer = window.setTimeout(async () => {
      try {
        const result = await computeCad(
          prepared.parts,
          prepared.rules,
          false,
          setProgress,
          abort.signal,
          changed,
          [],
          cutContours,
        )
        if (abort.signal.aborted) return
        const meshes = new Map([...available, ...result.meshes])
        cache.current = new Map([...meshes].map(([id, mesh]) => [id, { key: prepared.keys.get(id)!, mesh }]))
        setCompleted({ data: prepared, meshes, warnings: result.warnings })
      } catch (e) {
        if (!abort.signal.aborted)
          setCompleted({
            data: prepared,
            meshes: available,
            warnings: [e instanceof Error ? e.message : 'Ошибка CAD'],
          })
      }
    }, 180)
    return () => {
      clearTimeout(timer)
      abort.abort()
    }
  }, [prepared, available, retry, cutContours])
  const ready = completed?.data === prepared
  return {
    cuts: ready ? completed.meshes : available,
    plan: prepared.plan,
    progress,
    pending: !ready && available.size < prepared.keys.size,
    warnings: ready ? completed.warnings : prepared.plan.issues,
    retry: () => {
      setCompleted(undefined)
      again((i) => i + 1)
    },
  }
}
