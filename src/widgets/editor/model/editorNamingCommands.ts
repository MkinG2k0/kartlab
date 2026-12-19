import type { Part, Project, SceneObject } from '@/entities/project'
import type { EditorNameTarget } from '../ui/EditorNameDialog'

type NamingContext = {
  p: Project
  wholeGroup?: string
  single?: Part
  singleObj?: SceneObject
  commit: (change: Partial<Project>) => void
  patch: (change: Partial<Part>) => void
  patchObjects: (change: Partial<SceneObject>) => void
  makeGroup: (name: string) => void
  close: () => void
}

export function createEditorNamingCommands({ p, wholeGroup, single, singleObj, commit, patch, patchObjects, makeGroup, close }: NamingContext) {
  function initialName(target: EditorNameTarget) {
    switch (target) {
      case 'name':
        return p.name
      case 'groupName':
        return p.groups[wholeGroup!]
      case 'partName':
        return single!.name
      case 'objectName':
        return singleObj!.name
      case 'group':
        return 'Группа ' + (Object.keys(p.groups).length + 1)
    }
  }
  function saveName(target: EditorNameTarget, name: string) {
    switch (target) {
      case 'name':
        commit({ name })
        break
      case 'groupName':
        commit({ groups: { ...p.groups, [wholeGroup!]: name } })
        break
      case 'partName':
        patch({ name })
        break
      case 'objectName':
        patchObjects({ name })
        break
      case 'group':
        makeGroup(name)
        break
    }
    close()
  }
  return { initialName, saveName }
}
