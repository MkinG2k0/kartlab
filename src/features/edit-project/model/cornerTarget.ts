import type { Coord, Part } from '@/entities/project'
import {
  cornerChamferInfo,
  cornerFilletInfo,
  cornerTipCutInfo,
  findEndpointCornerPeer,
  prepareCornerJoin,
  type CornerChamferInfo,
  type CornerFilletInfo,
  type CornerTipCutInfo,
} from '@/entities/project/geometry'

export type FilletTarget = {
  partId: string
  peerId?: string
  peerName?: string
  atPoint?: Coord
  nodeIndex: number
  info: CornerFilletInfo
  chamferInfo: CornerChamferInfo | null
  cutInfo: CornerTipCutInfo | null
}

type Selection = {
  parts: Part[]
  single?: Part
  selected: Part[]
  hasSelectedObjects: boolean
  active: number
  nodeMode: boolean
}
export function findCornerTarget({
  parts,
  single,
  selected,
  hasSelectedObjects,
  active,
  nodeMode,
}: Selection): FilletTarget | null {
  let filletTarget: FilletTarget | null = null
  const buildTarget = (
    part: Part,
    nodeIndex: number,
    info: CornerFilletInfo,
    peer?: { peerId: string; peerName: string; atPoint: Coord; joined: Part },
  ): FilletTarget => {
    const refPart = peer ? peer.joined : part
    return {
      partId: part.id,
      peerId: peer?.peerId,
      peerName: peer?.peerName,
      atPoint: peer?.atPoint,
      nodeIndex,
      info,
      chamferInfo: cornerChamferInfo(refPart, nodeIndex),
      cutInfo: refPart.route ? null : cornerTipCutInfo(refPart, nodeIndex),
    }
  }
  if (single && single.knots) {
    const info = cornerFilletInfo(single, active)
    if (info) {
      filletTarget = buildTarget(single, active, info)
    } else if (!single.closed && (active === 0 || active === single.pts.length - 1)) {
      const peerHit = findEndpointCornerPeer(parts, single, active)
      if (peerHit) {
        filletTarget = buildTarget(single, peerHit.nodeIndex, peerHit.info, {
          peerId: peerHit.peer.id,
          peerName: peerHit.peer.name,
          atPoint: single.pts[active],
          joined: peerHit.joined,
        })
      }
    }
  } else if (single && !single.knots) {
    const tryEnd = (endIdx: number): FilletTarget | null => {
      const peerHit = findEndpointCornerPeer(parts, single, endIdx)
      if (!peerHit) return null
      return buildTarget(single, peerHit.nodeIndex, peerHit.info, {
        peerId: peerHit.peer.id,
        peerName: peerHit.peer.name,
        atPoint: single.pts[endIdx],
        joined: peerHit.joined,
      })
    }
    if (nodeMode && (active === 0 || active === single.pts.length - 1)) {
      filletTarget = tryEnd(active)
    } else if (!nodeMode) {
      const lastIdx = single.pts.length - 1
      const h0 = tryEnd(0)
      const hLast = tryEnd(lastIdx)
      filletTarget = active === lastIdx && hLast ? hLast : (h0 ?? hLast)
    }
  } else if (selected.length === 2 && !hasSelectedObjects) {
    const joinHit = prepareCornerJoin(selected[0], selected[1])
    if (joinHit) {
      filletTarget = buildTarget(selected[0], joinHit.nodeIndex, joinHit.info, {
        peerId: selected[1].id,
        peerName: selected[1].name,
        atPoint: joinHit.joined.pts[joinHit.nodeIndex],
        joined: joinHit.joined,
      })
    }
  }
  return filletTarget
}
