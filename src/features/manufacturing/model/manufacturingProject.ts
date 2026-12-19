import type { Project } from '@/entities/project'
import { projectContinuousMirrors } from '@/entities/project/geometry'

/** One transient structural model for cut maps and STEP; never written back to the editor. */
export function manufacturingProject(project: Project): Project {
  const projection = projectContinuousMirrors(project)
  return projection.byPhysicalId.size
    ? { ...project, parts: projection.parts, joints: projection.joints }
    : project
}
