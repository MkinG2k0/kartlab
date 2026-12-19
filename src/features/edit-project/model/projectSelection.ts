import type { Part, Project, SceneObject } from '@/entities/project'

/** One render's resolved selection; 'objects' also contains unselected scene objects. */
export type ProjectSelection = {
  project: Project
  ids: Set<string>
  selectedParts: Part[]
  selectedObjects: SceneObject[]
  objects: SceneObject[]
}
