import { useEffect, useRef, useState } from 'react'
import { projectWithStableSnapLinks, type Project, type CustomObjectDef } from '@/entities/project'
import { initialize, initializeCustomObjects, write, writeCustomObject } from '@/entities/project/repository'
import { getCustomObjectRegistry, setCustomObjectRegistry } from '@/entities/project/catalog'

export function useProjectRepository() {
  const [projects, setProjects] = useState<Project[] | null>(null)
  const [customObjects, setCustomObjects] = useState<CustomObjectDef[] | null>(null)
  const [failed, setFailed] = useState(false)
  const libraryChannel = useRef<BroadcastChannel | null>(null)
  function update(source: Project, remove = false) {
    const p = projectWithStableSnapLinks(source)
    setProjects((prev) => {
      const rest = (prev ?? []).filter((x) => x.id !== p.id)
      return remove ? rest : [p, ...rest]
    })
    write(p, remove).catch(() => setFailed(true))
  }
  function applyLibraryChange(def: CustomObjectDef, remove: boolean) {
    const library = getCustomObjectRegistry()
    if (library.some((current) => current.id === def.id && current.date > def.date)) return
    const rest = library.filter((x) => x.id !== def.id)
    const next = remove ? rest : [def, ...rest]
    setCustomObjectRegistry(next)
    setCustomObjects(next)
  }
  async function saveCustomObject(def: CustomObjectDef, expectedDate?: number, remove = false) {
    try {
      await writeCustomObject(def, remove, expectedDate)
      applyLibraryChange(def, remove)
      libraryChannel.current?.postMessage({ def, remove })
    } catch (error) {
      if (expectedDate === undefined || error instanceof DOMException) setFailed(true)
      throw error
    }
  }
  useEffect(() => {
    const channel = new BroadcastChannel('kartlab-object-library')
    libraryChannel.current = channel
    channel.onmessage = ({ data }: MessageEvent<{def: CustomObjectDef; remove: boolean}>) => {
      applyLibraryChange(data.def, data.remove)
    }
    initialize().then(async (projs) => [projs, await initializeCustomObjects()] as const)
      .then(([projs, customs]) => {
        setCustomObjectRegistry(customs)
        setCustomObjects(customs)
        setProjects(projs)
      })
      .catch(() => {
        setFailed(true)
        setCustomObjectRegistry([])
        setCustomObjects([])
        setProjects([])
      })
    return () => {
      libraryChannel.current = null
      channel.close()
    }
  }, [])
  return { projects, customObjects, failed, update, saveCustomObject }
}
