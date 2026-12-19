import { bindNodesAt, pinAt, unbindObjectLinks, unbindPins } from '@/entities/project'
import type { Coord, Knot, Part, PinGroup, Profile, Project, Symmetry } from '@/entities/project'
import {
  joinParts, near, sanitizeObjectSourceParts, shiftCornersOnRemove, simplifyCollinearPath, smoothKnot,
} from '@/entities/project/geometry'
import { detachedMirrors, reflectedSelection } from '@/features/edit-project'
import type { MoveTarget, Tool } from '../lib/view'

type TopologyContext = {
  projectSelection: Parameters<typeof reflectedSelection>[0]
  symmetry: Symmetry
  single?: Part
  moveTarget: MoveTarget
  active: number
  activeNodeList: number[]
  activeNodeSet: Set<number>
  hasAutoJoint: boolean
  commit: (change: Partial<Project>) => void
  patch: (change: Partial<Part>, pins?: PinGroup[]) => void
  message: (value: string) => void
  select: (ids: Set<string>) => void
  setSelection: (ids: Set<string>) => void
  setNode: (index: number) => void
  switchTool: (tool: Tool) => void
  setProfile: (value: Profile) => void
  extend: (part: Part) => void
  setContinueFromStart: (value: boolean) => void
}

export function createEditorTopologyCommands({
  projectSelection, symmetry, single, moveTarget, active, activeNodeList, activeNodeSet,
  hasAutoJoint, commit, patch, message, select, setSelection, setNode, switchTool,
  setProfile, extend, setContinueFromStart,
}: TopologyContext) {
  const { project: p, ids: sel, selectedParts: selected, objects } = projectSelection
  function mirrorSelection() {
    if (!sel.size) return
    const next = reflectedSelection(projectSelection, symmetry)
    if (!next) return message('Выбранные элементы уже лежат на плоскости симметрии')
    commit(next.change)
    select(next.ids)
    if (next.split) {
      setNode(0)
      message('Контур разделён по плоскости симметрии и связан зеркально')
    }
  }
  function unlinkSymmetry() {
    const change = detachedMirrors(projectSelection)
    if (!change) return
    commit(change)
    message('Симметрия отвязана')
  }
  const mirrorPeer = single?.mirror ? p.parts.find((x) => x.id === single.mirror!.peer) : undefined
  const snapIndices = (() => {
    if (!single?.mirror || single.closed || moveTarget !== 'node') return []
    const last = single.pts.length - 1
    const { axis, origin } = single.mirror
    return activeNodeList.filter(
      (i) => (i === 0 || i === last) && Math.abs(single.pts[i][axis] - origin[axis]) > 1e-4,
    )
  })()
  const canSnapToSymmetry = snapIndices.length > 0
  const canMergeMirror = Boolean(
    single?.mirror &&
      mirrorPeer &&
      !single.closed &&
      !mirrorPeer.closed &&
      (near(single.pts[0], mirrorPeer.pts[0]) ||
        near(single.pts.at(-1)!, mirrorPeer.pts.at(-1)!)),
  )
  function snapNodeToSymmetry() {
    if (!single?.mirror || !snapIndices.length) return
    const { axis, origin } = single.mirror
    const snapSet = new Set(snapIndices)
    patch({
      pts: single.pts.map((pt, i) => {
        if (!snapSet.has(i)) return pt
        const nextPt: Coord = [...pt]
        nextPt[axis] = origin[axis]
        return nextPt
      }),
    })
    message(snapIndices.length > 1 ? 'Узлы привязаны к плоскости симметрии' : 'Узел привязан к плоскости симметрии')
  }
  function mergeWithMirror() {
    if (!single || !mirrorPeer) return
    try {
      const merged = simplifyCollinearPath(joinParts([single, mirrorPeer]))
      const cleanName = single.name.replace(/^(Контур · )+/, '')
      const combined: Part = { ...single, ...merged, name: cleanName, mirror: undefined }
      const nextParts = p.parts
        .filter((x) => x.id !== mirrorPeer.id)
        .map((x) => (x.id === single.id ? combined : x))
      commit({
        parts: nextParts,
        objects: sanitizeObjectSourceParts(objects, nextParts, new Map([[mirrorPeer.id, single.id]])),
      })
      setSelection(new Set([single.id]))
      message(merged.closed ? 'Симметрия замкнута в цельный контур' : 'Симметрия объединена в одну деталь')
    } catch (err) {
      message((err as Error).message)
    }
  }
  function bindCurrentNode() {
    if (!single) return
    const res = bindNodesAt(p.parts, p.pins, single.id, active)
    if (res.count < 2) {
      message('Нет совпадающих точек для привязки')
      return
    }
    commit({ parts: res.parts, pins: res.pins })
    message('Привязано точек в узле: ' + res.count)
  }
  function unbindSelection() {
    if (!p.pins?.length && !p.links?.length) return
    if (single && moveTarget === 'node') {
      let nextPins = p.pins
      let removed = false
      for (const idx of activeNodeList) {
        if (pinAt(nextPins, single.id, idx)) {
          nextPins = unbindPins(nextPins, sel, { part: single.id, index: idx })
          removed = true
        }
      }
      if (removed) {
        commit({ pins: nextPins?.length ? nextPins : undefined })
        message('Привязка разделена')
        return
      }
    }
    const nextPins = unbindPins(p.pins, sel)
    const nextLinks = unbindObjectLinks(p.links, sel)
    commit({
      pins: nextPins.length ? nextPins : undefined,
      links: nextLinks?.length ? nextLinks : undefined,
    })
    message('Привязка разделена')
  }
  function toggleAutoJoint() {
    const rest = (p.joints ?? []).filter((r) => r.ids)
    commit({ joints: hasAutoJoint ? rest : [{ mode: 'auto', gap: 0, caps: false }, ...rest] })
  }
  function continuePath(part: Part) {
    const fromStart = moveTarget === 'node' && active === 0
    const { w, h, t, round, color } = part
    switchTool('pen')
    setProfile({ w, h, t, round, color })
    extend(part)
    setContinueFromStart(fromStart)
  }
  function join() {
    try {
      const path = joinParts(selected)
      const first = selected[0]
      const baseName = first.name.replace(/^(Контур · )+/, '')
      const combined: Part = { ...first, ...path, name: 'Контур · ' + baseName, mirror: undefined }
      const nextParts = p.parts
        .filter((x) => !sel.has(x.id) || x === first)
        .map((x) => (x === first ? combined : x))
      const remap = new Map<string, string>()
      for (const x of selected) if (x.id !== first.id) remap.set(x.id, first.id)
      commit({
        parts: nextParts,
        objects: sanitizeObjectSourceParts(objects, nextParts, remap),
      })
      setSelection(new Set([first.id]))
    } catch (err) {
      message((err as Error).message)
    }
  }
  function setKnot(k: Knot) {
    if (single?.knots) patch({ knots: single.knots.map((item, i) => (i === active ? k : item)) })
  }
  function setSelectedKnotsSmooth(smooth: boolean) {
    if (!single?.knots) return
    patch({
      knots: single.knots.map((item, i) =>
        activeNodeSet.has(i) ? (smooth ? smoothKnot(single, i) : item.cut ? { cut: item.cut } : {}) : item,
      ),
    })
  }
  function removeNode() {
    if (!single) return false
    if (!single.knots) {
      message('В линии должно быть минимум два узла')
      return true
    }
    const minPts = single.closed ? 3 : 2
    const toRemove = activeNodeList
    if (single.pts.length - toRemove.length < minPts) {
      message(
        single.closed
          ? 'В замкнутом контуре должно быть минимум три узла'
          : 'В контуре должно быть минимум два узла',
      )
      return true
    }
    const removeSet = new Set(toRemove)
    const indexMap = new Map<number, number>()
    let nextIdx = 0
    for (let i = 0; i < single.pts.length; i++) {
      if (!removeSet.has(i)) indexMap.set(i, nextIdx++)
    }
    const peerId = single.mirror?.peer
    const nextPins = (p.pins ?? []).map((g) => ({
      ...g,
      nodes: g.nodes.flatMap((n) => {
        if (n.part !== single.id && n.part !== peerId) return [n]
        const mapped = indexMap.get(n.index)
        return mapped === undefined ? [] : [{ ...n, index: mapped }]
      }),
    }))
    let nextCorners = single.corners
    for (let k = toRemove.length - 1; k >= 0; k--) {
      nextCorners = shiftCornersOnRemove(nextCorners, toRemove[k])
    }
    patch(
      {
        pts: single.pts.filter((_, i) => !removeSet.has(i)),
        knots: single.knots.filter((_, i) => !removeSet.has(i)),
        corners: nextCorners,
      },
      nextPins,
    )
    setNode(Math.max(0, Math.min(toRemove[0] - 1, single.pts.length - toRemove.length - 1)))
    return true
  }
  return {
    mirrorSelection, unlinkSymmetry, mirrorPeer, canSnapToSymmetry, canMergeMirror,
    snapNodeToSymmetry, mergeWithMirror, bindCurrentNode, unbindSelection,
    toggleAutoJoint, continuePath, join, setKnot, setSelectedKnotsSmooth, removeNode,
  }
}
