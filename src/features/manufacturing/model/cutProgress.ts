import type { CutPlanningMode } from './cutPlanning'
import type { CutEnd, CutPiece, PartReport } from './report'

function endFingerprint(end: CutEnd) {
  return [
    end.kind, end.cutDeg, end.bevelDeg, end.deltaLen, end.saddleRadius,
    end.plane, end.gap, end.contour?.edges, end.contour?.depth, end.cutterContext,
    // Notch traces are derived from cutter geometry. Keep planar traces for
    // compound ends that do not have a cutter context.
    end.cutterContext ? undefined : end.contour?.strips,
  ]
}

export function cutPieceFingerprint(piece: CutPiece): string {
  return JSON.stringify([
    piece.pts, piece.up, piece.extraInstances?.map((extra) => [
      extra.pts, extra.up, extra.startPlane, extra.endPlane,
    ]),
    piece.qty, piece.cutLength, piece.curved, endFingerprint(piece.start), endFingerprint(piece.end),
  ])
}

export const cutProgressPrefix = (mode: CutPlanningMode) => mode + ':'

export function cutProgressKeys(parts: PartReport[], mode: CutPlanningMode): Map<CutPiece, string> {
  const keys = new Map<CutPiece, string>()
  for (const part of parts) {
    const occurrences = new Map<string, number>()
    for (const piece of part.pieces) {
      // Row numbers can change after editing a different blank. Tie a mark to
      // actual source geometry and its cut specification, not the row number.
      const members = piece.groupedProgressKeys?.slice().sort() ?? [cutPieceFingerprint(piece)]
      const fingerprint = JSON.stringify([part.id, part.peerId, part.profileKey, members])
      const ordinal = occurrences.get(fingerprint) ?? 0
      occurrences.set(fingerprint, ordinal + 1)
      keys.set(piece, cutProgressPrefix(mode) + fingerprint + ':' + ordinal)
    }
  }
  return keys
}
