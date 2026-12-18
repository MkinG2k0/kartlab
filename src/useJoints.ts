import { useEffect, useMemo, useRef, useState } from 'react'
import { computeCad } from './cadClient'
import { geometryKey, partGeometry, planJoints, type CutMesh } from './joints'
import type { Project } from './model'

// Dependencies of each cut include the cutting envelopes of its neighbours,
// but not changes to names, visibility, selection, groups, or paint.
function prepare(p: Project) {
  const rules = p.joints ?? []
  const plan = planJoints(p.parts, rules)
  const keys = new Map<string, string>()
  const geometry = new Map(p.parts.map((part) => [part.id, partGeometry(part)]))
  for (const [id, ends] of plan.ends) {
    const tools = ends
      .flatMap((e) => e.cutters ?? [])
      .map((tool) => [geometry.get(tool), plan.ends.get(tool)?.map((e) => [e.plane, e.gap])])
    keys.set(id, JSON.stringify([geometry.get(id), ends, tools]))
  }
  return { keys, plan, parts: p.parts, rules }
}
type CacheEntry = { key: string; mesh: CutMesh }
export function useJoints(p: Project, cutContours = false) {
  const signature = useMemo(() => geometryKey(p.parts, p.joints), [p.parts, p.joints])
  const prepared = useMemo(() => prepare(p), [signature])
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
