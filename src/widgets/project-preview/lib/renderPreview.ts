import * as T from 'three'
import type { Part, SceneObject } from '@/entities/project'
import { fit, lighting, member, release } from '@/entities/project/geometry'
import { buildSceneObjectMesh } from '@/entities/project/catalog'

let previewRenderer: T.WebGLRenderer
export function preview(canvas: HTMLCanvasElement, parts: Part[], objects: SceneObject[] = []) {
  const width = canvas.width,
    height = canvas.height
  previewRenderer ??= new T.WebGLRenderer({ antialias: true, alpha: true })
  const r = previewRenderer
  r.setSize(width, height, false)
  const scene = new T.Scene()
  lighting(scene)
  const camera = new T.OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, 0.01, 50000)
  camera.up.set(0, 0, 1)
  camera.position.set(-5900, -10000, 5000)
  camera.lookAt(0, 0, 0)
  parts.filter((p) => !p.hidden).forEach((p) => scene.add(member(p)))
  objects.filter((o) => !o.hidden).forEach((o) => scene.add(buildSceneObjectMesh(o, false, {}, parts)))
  fit(camera, scene, 0.82)
  r.render(scene, camera)
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, width, height)
  ctx.drawImage(r.domElement, 0, 0)
  release(scene)
}
