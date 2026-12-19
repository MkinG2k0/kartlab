import type { Part, JointRule, SceneObject } from '@/entities/project'
import type { CadResult } from '@/entities/project/geometry'
import { getCustomObjectRegistry } from '@/entities/project/catalog'

export function computeCad(
  parts: Part[],
  rules: JointRule[],
  step = false,
  onProgress?: (n: number) => void,
  signal?: AbortSignal,
  changed?: Set<string>,
  objects: SceneObject[] = [],
  cutContours = false,
  objectContextParts?: Part[],
) {
  const worker = new Worker(new URL('./step.worker.ts', import.meta.url), { type: 'module' })
  const customObjects = step ? getCustomObjectRegistry() : []
  return new Promise<CadResult>((resolve, reject) => {
    const abort = () => reject(new DOMException('Расчёт отменён', 'AbortError'))
    signal?.addEventListener('abort', abort, { once: true })
    worker.onmessage = ({ data }) => {
      if (data.progress !== undefined) onProgress?.(data.progress)
      else if (data.error) reject(Error(data.error))
      else resolve(data.result)
    }
    worker.onerror = () => reject(Error('Не удалось загрузить ядро CAD'))
    worker.postMessage({ parts, objects, rules, step, changed, customObjects, cutContours, objectContextParts })
  }).finally(() => worker.terminate())
}
