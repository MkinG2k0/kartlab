import { download } from '@/shared/lib/download'
import * as T from 'three'
import { type Project } from '@/entities/project'
import { tube, release, cutGeometry } from '@/entities/project/geometry'
import { buildSceneObjectMesh } from '@/entities/project/catalog'
import { computeCad } from '../worker/cadClient'
import { cutPlanInputs } from '../model/cutPlanning'
import { manufacturingProject } from '../model/manufacturingProject'
import type { CutMesh } from '@/entities/project/geometry'
import { assertExportReady, normalizeExportFormat, type ExportCadState } from '../model/exportReadiness'
export async function export3d(
  p: Project,
  format: string,
  cuts: Map<string, CutMesh>,
  progress?: (n: number) => void,
  state: Omit<ExportCadState, 'cuts'> = {},
) {
  assertExportReady(p, format, { ...state, cuts })
  const normalized = normalizeExportFormat(format)
  if (!normalized || normalized === 'json') throw Error('Для JSON используйте экспорт проекта')
  const model = normalized === 'step' ? manufacturingProject(p) : p
  const { contextParts, outputParts: parts, rules } = cutPlanInputs(model)
  const objects = (p.objects ?? []).filter((obj) => !obj.hidden)
  if (!parts.length && !objects.length) throw Error('Нет видимых деталей')
  const file = p.name + '.' + normalized
  if (normalized === 'step') {
    const result = await computeCad(contextParts, rules, true, progress, undefined, undefined, p.objects ?? [], false,
      model === p ? undefined : p.parts)
    if (!result.blob) throw Error(result.warnings[0] ?? 'Ошибка STEP')
    download(result.blob, file)
    return
  }
  const root = new T.Group()
  const groupNode = (groupId?: string) => {
    if (!groupId) return root
    let parent = root.children.find((g) => g.userData.id === groupId) as T.Group | undefined
    if (!parent) {
      parent = new T.Group()
      parent.name = p.groups[groupId]
      parent.userData.id = groupId
      root.add(parent)
    }
    return parent
  }
  for (const part of parts) {
    const cut = cuts.get(part.id)
    const mesh = new T.Mesh(
      cut ? cutGeometry(cut) : tube(part, true),
      new T.MeshStandardMaterial({ color: part.color }),
    )
    mesh.name = part.name
    groupNode(part.group).add(mesh)
  }
  for (const obj of objects) {
    const objGroup = buildSceneObjectMesh(obj, false, { fine: true, standardMat: true }, p.parts)
    objGroup.name = obj.name
    groupNode(obj.group).add(objGroup)
  }
  try {
    if (normalized === 'stl') {
      const { STLExporter } = await import('three/examples/jsm/exporters/STLExporter.js')
      const data = new STLExporter().parse(root, { binary: true })
      download(new Blob([data.buffer as ArrayBuffer]), file)
    } else {
      const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js')
      root.rotation.x = -Math.PI / 2
      root.scale.setScalar(0.001)
      root.updateMatrixWorld()
      const data = (await new GLTFExporter().parseAsync(root, { binary: true })) as ArrayBuffer
      download(new Blob([data]), file)
    }
  } finally {
    release(root)
  }
}
