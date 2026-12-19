import type { KeyboardEvent, RefObject } from 'react'
import {
  syncAll, syncLinkedEndpoints, syncObjectLinks, validPart, validProfile, validSceneObject,
  type Part, type PinGroup, type Profile, type Project, type SceneObject,
} from '@/entities/project'
import { routeProfile, syncObjectMirrors, validateObjectParams } from '@/entities/project/catalog'
import type { useProjectTransactions } from '@/features/edit-project'

type Tx = ReturnType<typeof useProjectTransactions>
type ProfileContext = {
  p: Project
  objects: SceneObject[]
  sel: Set<string>
  single?: Part
  singleObj?: SceneObject
  profile: Profile
  presets: RefObject<Profile[]>
  current: Profile
  selected: Part[]
  selectedObjs: SceneObject[]
  commit: (change: Partial<Project>) => void
  preview: Tx['preview']
  finishPreview: (kind: 'slider') => void
  discardPreview: () => void
  message: (value: string) => void
  setProfile: (value: Profile) => void
}

export function createEditorProfileCommands({
  p, objects, sel, single, singleObj, profile, presets, current, selected, selectedObjs,
  commit, preview, finishPreview, discardPreview, message, setProfile,
}: ProfileContext) {
  function patch(changes: Partial<Part>, nextPins?: PinGroup[]) {
    const mapped = p.parts.map((x) => (sel.has(x.id) ? { ...x, ...changes } : x))
    const nextParts = syncAll(mapped, p.parts, nextPins ?? p.pins, sel)
    const nextObjects = p.links?.length
      ? syncObjectLinks(objects, objects, nextParts, p.parts, p.links, new Set(), sel)
      : objects
    commit({
      parts: nextParts,
      ...(nextObjects !== objects ? { objects: nextObjects } : {}),
      ...(nextPins !== undefined ? { pins: nextPins } : {}),
    })
  }
  function patchObjects(changes: Partial<SceneObject>) {
    const mapped = objects.map((o) => (sel.has(o.id) ? { ...o, ...changes } : o))
    const mirrored = syncObjectMirrors(mapped, sel)
    const synced = syncObjectLinks(mirrored, objects, p.parts, p.parts, p.links, sel, new Set())
    commit({ objects: synced })
  }
  function previewRouteDiameter(diameter: number) {
    if (!single?.route) return
    const prof = routeProfile(single.route, diameter, single.color)
    const mapped = p.parts.map((x) => (sel.has(x.id) ? { ...x, ...prof } : x))
    const synced = syncAll(mapped, p.parts, p.pins, sel)
    if (!synced.every(validPart)) return
    const nextObjects = p.links?.length
      ? syncObjectLinks(objects, objects, synced, p.parts, p.links, new Set(), sel)
      : objects
    preview('slider', { ...p, parts: synced, objects: nextObjects !== objects ? nextObjects : p.objects })
  }
  function previewObjectParams(nextParams: Record<string, number>) {
    if (!singleObj) return
    const mapped = objects.map((o) => (sel.has(o.id) ? { ...o, params: nextParams } : o))
    const mirrored = syncObjectMirrors(mapped, sel)
    const synced = syncObjectLinks(mirrored, objects, p.parts, p.parts, p.links, sel, new Set())
    if (!synced.every(validSceneObject) || synced.some(o=>o.type==='chain' && validateObjectParams(o.type,o.params))) return
    preview('slider', { ...p, parts: syncLinkedEndpoints(p.parts, synced, p.links), objects: synced.length ? synced : undefined })
  }
  function commitSliderUndo() {
    finishPreview('slider')
  }
  const sliderEvents = { onPointerCancel: discardPreview, onPointerUp: commitSliderUndo, onBlur: commitSliderUndo, onKeyUp: finishSliderKey }
  function finishSliderKey(e: KeyboardEvent<HTMLInputElement>) {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(e.key)) {
      commitSliderUndo()
    }
  }
  function applyProfile(changes: Partial<Profile>) {
    if (!sel.size && changes.round !== undefined) {
      setProfile({ ...presets.current[Number(changes.round)], color: profile.color })
      return
    }
    if (
      !validProfile({ ...current, ...changes }) ||
      selected.some((x) => !validProfile({ ...x, ...changes }))
    ) {
      message('Стенка должна быть тоньше половины каждой стороны. Размеры должны быть положительными.')
      return
    }
    if (sel.size) {
      if (changes.color && selectedObjs.length) {
        const mappedParts = p.parts.map((x) => (sel.has(x.id) ? { ...x, ...changes } : x))
        const mappedObjs = objects.map((o) => (sel.has(o.id) ? { ...o, color: changes.color! } : o))
        commit({
          parts: syncAll(mappedParts, p.parts, p.pins, sel),
          objects: syncObjectMirrors(mappedObjs, sel),
        })
      } else {
        patch(changes)
      }
    }
    const { w, h, t, round, color } = { ...current, ...changes }
    const next = { w, h, t, round, color }
    presets.current[Number(round)] = next
    setProfile(next)
  }

  return { patch, patchObjects, previewRouteDiameter, previewObjectParams, sliderEvents, applyProfile }
}
