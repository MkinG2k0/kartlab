import { useEffect, useRef, useState } from 'react'
import { type Project, type CustomObjectDef } from '@/entities/project'
import { initialize, initializeCustomObjects, writeCustomObject } from '@/entities/project/repository'
import { getCustomObjectRegistry, setCustomObjectRegistry } from '@/entities/project/catalog'

import { useProjectWrites } from './useProjectWrites'

export function useProjectRepository(home: boolean) {
  const [projects, setProjects] = useState<Project[] | null>(null)
  const [customObjects, setCustomObjects] = useState<CustomObjectDef[] | null>(null)
  const [upgradeBlocked, setUpgradeBlocked] = useState(false)
  const [failed, setFailed] = useState(false)
  const libraryChannel = useRef<BroadcastChannel | null>(null)
  const writes = useProjectWrites(setProjects, setFailed, home, projects !== null)
  function applyLibraryChange(def: CustomObjectDef, remove: boolean) {
    const library = getCustomObjectRegistry()
    if (library.some((current) => current.id === def.id && current.date > def.date)) return
    const rest = library.filter((x) => x.id !== def.id)
    const next = remove ? rest : [def, ...rest]
    setCustomObjectRegistry(next)
    setCustomObjects(next)
  }
  async function saveCustomObject(def: CustomObjectDef, expectedDate?: number | null, remove = false) {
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
    initialize(() => setUpgradeBlocked(true), () => setFailed(true))
      .then(async (projs) => [projs, await initializeCustomObjects()] as const)
      .then(([projs, customs]) => {
        setUpgradeBlocked(false)
        setCustomObjectRegistry(customs)
        setCustomObjects(customs)
        setProjects(projs)
      })
      .catch(() => {
        setUpgradeBlocked(false)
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
  return { projects, customObjects, failed, upgradeBlocked, ...writes, saveCustomObject }
}
