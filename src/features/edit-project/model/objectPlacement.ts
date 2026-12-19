import {
  addObjectLink,
  fitChain,
  removeObjectNodeLinks,
  syncDrive,
  uid,
  unbindObjectLinks,
  vec,
  type Coord,
  type ObjectLink,
  type ObjectLinkNode,
  type Project,
  type SceneObject,
  type Symmetry,
} from '@/entities/project'
import {
  fitShockToEndpoints,
  mirrorSceneObject,
  objectBasis,
  syncObjectMirrors,
  validateObjectParams,
} from '@/entities/project/catalog'
import { resolveSkidPlateFrame } from '@/entities/project/geometry'

export type SceneObjectDraft = Omit<SceneObject, 'id' | 'pos'>
export type PlacementSnapLink = {
  fromNode: string
  fromSnapId?: string
  to: ObjectLinkNode
  toLabel: string
  toName: string
}
type ObjectPlacementInput = {
  project: Project
  objects: SceneObject[]
  symmetry: Symmetry
}
type EndpointPlacementInput = ObjectPlacementInput & {
  placing?: SceneObjectDraft
  repositionId: string | null
}
export type ObjectPlacement = {
  change: Partial<Project>
  id: string
  resetNode: boolean
  notice?: string
  noticeBeforeCommit?: string
}

/** Construct an object placement revision without changing editor state or saving it. */
export function placeSceneObject(
  { project: p, objects, symmetry }: ObjectPlacementInput,
  draft: Omit<SceneObject, 'id' | 'pos'>,
  pos: Coord,
  snapLink?: PlacementSnapLink,
): ObjectPlacement {
  const obj: SceneObject = { ...draft, id: uid(), pos: [...pos] }
  if (obj.type === 'skid_plate' && obj.sourcePartIds?.length) {
    const fr = resolveSkidPlateFrame(obj, p.parts)
    obj.pos = fr.origin
    obj.rot = fr.rot
  }
  const twin =
    !obj.sourcePartIds?.length && symmetry.enabled
      ? mirrorSceneObject(obj, symmetry.axis, symmetry.origin)
      : null
  if (twin) {
    const origin: Coord = [...symmetry.origin]
    obj.mirror = { peer: twin.id, axis: symmetry.axis, origin }
    twin.mirror = { peer: obj.id, axis: symmetry.axis, origin }
  }
  const nextObjects = twin ? [...objects, obj, twin] : [...objects, obj]
  let noticeBeforeCommit: string | undefined
  let nextLinks = p.links
  if (snapLink) {
    nextLinks = addObjectLink(
      nextLinks,
      {
        kind: 'object',
        id: obj.id,
        node: snapLink.fromNode,
        snapId: snapLink.fromSnapId,
      },
      snapLink.to,
    )
    if (twin) {
      if (snapLink.to.kind === 'object') {
        const toObj = objects.find((x) => x.id === snapLink.to.id)
        if (toObj?.mirror) {
          nextLinks = addObjectLink(
            nextLinks,
            {
              kind: 'object',
              id: twin.id,
              node: snapLink.fromNode,
              snapId: snapLink.fromSnapId,
            },
            { ...snapLink.to, id: toObj.mirror.peer },
          )
        }
      } else {
        const toPart = p.parts.find((x) => x.id === snapLink.to.id)
        if (toPart?.mirror) {
          nextLinks = addObjectLink(
            nextLinks,
            {
              kind: 'object',
              id: twin.id,
              node: snapLink.fromNode,
              snapId: snapLink.fromSnapId,
            },
            { kind: 'part', id: toPart.mirror.peer, node: snapLink.to.node },
          )
        }
      }
    }
    noticeBeforeCommit = `Привязано: ${obj.name} (${snapLink.fromNode}) ↔ ${snapLink.toName} (${snapLink.toLabel})`
  }
  return {
    change: {
      objects: nextObjects,
      ...(nextLinks !== p.links ? { links: nextLinks } : {}),
    },
    id: obj.id,
    resetNode: true,
    noticeBeforeCommit,
  }
}

function appendMirroredSnapLink(
  p: Project,
  objects: SceneObject[],
  curLinks: ObjectLink[] | undefined,
  objId: string,
  twinId: string | undefined,
  snapLink: { fromNode: string; to: ObjectLinkNode },
): ObjectLink[] {
  let nextLinks = addObjectLink(curLinks, { kind: 'object', id: objId, node: snapLink.fromNode }, snapLink.to)
  if (twinId) {
    if (snapLink.to.kind === 'object') {
      const toObj = objects.find((x) => x.id === snapLink.to.id)
      if (toObj?.mirror) {
        nextLinks = addObjectLink(
          nextLinks,
          { kind: 'object', id: twinId, node: snapLink.fromNode },
          { ...snapLink.to, id: toObj.mirror.peer },
        )
      }
    } else {
      const toPart = p.parts.find((x) => x.id === snapLink.to.id)
      if (toPart?.mirror) {
        nextLinks = addObjectLink(
          nextLinks,
          { kind: 'object', id: twinId, node: snapLink.fromNode },
          { kind: 'part', id: toPart.mirror.peer, node: snapLink.to.node },
        )
      }
    }
  }
  return nextLinks
}

export function placeByEndpoints(
  { project: p, objects, symmetry, placing, repositionId }: EndpointPlacementInput,
  bot: Coord,
  top: Coord,
  botLink?: PlacementSnapLink,
  topLink?: PlacementSnapLink,
): ObjectPlacement | { error: string } | undefined {
  if (placing?.type === 'chain') {
    const current = objects.find((o) => o.id === repositionId && o.type === 'chain')
    const chain = fitChain(current ?? { ...placing, id: uid(), pos: bot }, vec(bot), vec(top))
    let links = unbindObjectLinks(p.links, new Set([chain.id]))
    for (const link of [botLink, topLink]) {
      if (link) links = addObjectLink(links, { kind: 'object', id: chain.id, node: link.fromNode }, link.to)
    }
    const next = current ? objects.map((o) => (o.id === chain.id ? chain : o)) : [...objects, chain]
    const fitted = syncDrive(next, links).find((o) => o.id === chain.id)!
    const error = validateObjectParams('chain', fitted.params)
    if (error) return { error }
    return { change: { objects: next, links }, id: chain.id, resetNode: false }
  }
  const mount = objects.find((o) => o.id === botLink?.to.id)
  const boltAxis =
    mount?.type === 'a_arm'
      ? objectBasis(mount)[0]
      : mount?.type === 'rear_swingarm' || mount?.type === 'bracket'
        ? objectBasis(mount)[1]
        : undefined
  const existing = repositionId ? objects.find((o) => o.id === repositionId && o.type === 'shock') : undefined
  if (existing) {
    const fitted = fitShockToEndpoints(existing, vec(bot), vec(top), undefined, boltAxis)
    const mapped = objects.map((o) => (o.id === fitted.id ? fitted : o))
    const mirrored = syncObjectMirrors(mapped, new Set([fitted.id]))
    let nextLinks = removeObjectNodeLinks(
      removeObjectNodeLinks(p.links, fitted.id, 'Нижн. ухо'),
      fitted.id,
      'Верх. ухо',
    )
    if (fitted.mirror) {
      nextLinks = removeObjectNodeLinks(
        removeObjectNodeLinks(nextLinks, fitted.mirror.peer, 'Нижн. ухо'),
        fitted.mirror.peer,
        'Верх. ухо',
      )
    }
    if (botLink)
      nextLinks = appendMirroredSnapLink(p, objects, nextLinks, fitted.id, fitted.mirror?.peer, botLink)
    if (topLink)
      nextLinks = appendMirroredSnapLink(p, objects, nextLinks, fitted.id, fitted.mirror?.peer, topLink)
    return {
      change: { objects: mirrored, links: nextLinks },
      id: fitted.id,
      resetNode: false,
      notice:
        botLink && topLink
          ? `Амортизатор привязан: ${botLink.toName} ↔ ${topLink.toName}`
          : 'Амортизатор установлен по двум ушкам',
    }
  }
  if (!placing) return
  const baseObj: SceneObject = { ...placing, id: uid(), pos: [0, 0, 0] }
  const fitted = fitShockToEndpoints(baseObj, vec(bot), vec(top), undefined, boltAxis)
  const twin = symmetry.enabled ? mirrorSceneObject(fitted, symmetry.axis, symmetry.origin) : null
  if (twin) {
    const origin: Coord = [...symmetry.origin]
    fitted.mirror = { peer: twin.id, axis: symmetry.axis, origin }
    twin.mirror = { peer: fitted.id, axis: symmetry.axis, origin }
  }
  const nextObjects = twin ? [...objects, fitted, twin] : [...objects, fitted]
  let nextLinks = p.links ?? []
  if (botLink) nextLinks = appendMirroredSnapLink(p, objects, nextLinks, fitted.id, twin?.id, botLink)
  if (topLink) nextLinks = appendMirroredSnapLink(p, objects, nextLinks, fitted.id, twin?.id, topLink)
  return {
    change: {
      objects: nextObjects,
      ...(nextLinks.length || p.links?.length ? { links: nextLinks } : {}),
    },
    id: fitted.id,
    resetNode: true,
    notice:
      botLink || topLink
        ? `Амортизатор привязан: ${[botLink?.toName, topLink?.toName].filter(Boolean).join(' ↔ ')}`
        : undefined,
  }
}
