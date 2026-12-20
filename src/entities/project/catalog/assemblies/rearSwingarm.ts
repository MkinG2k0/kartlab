import * as T from 'three'
import type { Coord } from '../../model/model'
import { appendPivotBushingParts } from './pivotBushing'
import type { PartMeshSpec } from './contracts'
import { rearSwingarmLayout } from './rearSwingarmLayout'
import { appendSwingarmBearingParts } from './rearSwingarmBearingParts'
import { miteredSquareTube } from './swingarmTubeMesh'
import { rearSwingarmTubeFrames, tubeFrameMesh } from './rearSwingarmTubeFrames'

export { rearSwingarmCatalogEntry } from './rearSwingarmCatalog'
export { rearSwingarmLayout, rearSwingarmBushingSpacing } from './rearSwingarmLayout'

export function buildRearSwingarmParts(p: Record<string, number>, seg: number): PartMeshSpec[] {
  const parts: PartMeshSpec[] = []
  const l = rearSwingarmLayout(p)
  const {
    halfBushing,
    tubeR,
    frontCrossX,
    axleX,
    reinfCrossX,
    hasReinfCross,
    pitchDeg,
    upX,
    upZ,
    beamAtX,
    axPt,
  } = l

  const planeNormal = new T.Vector3(upX, 0, upZ).normalize()

  const pushTube = (pts: Coord[], w: number, h: number, color: string, fixedUp?: T.Vector3) => {
    parts.push({ geometry: miteredSquareTube(pts, w, h, fixedUp), color, showEdges: true, edgeAngle: 35 })
  }

  // 1. Frame pivot bushings + weld-on frame clevises + bolts & nuts on left & right
  for (const sy of [-1, 1]) {
    appendPivotBushingParts(parts, {
      center: [0, sy * halfBushing, 0],
      bushingDiameter: p.bushingDiameter,
      bushingLength: p.bushingLength,
      mountStyle: p.frameMounts,
      mountDepth: p.mountDepth,
      useAccent: false,
      seg,
    })
  }

  for (const spec of parts) spec.motion = 'mount'

  const fPt = beamAtX(frontCrossX)
  for (const tube of rearSwingarmTubeFrames(p, l)) {
    parts.push({ geometry: tubeFrameMesh(tube), color: 'accent', showEdges: true, edgeAngle: 35 })
  }

  for (const sy of [-1, 1]) {
    // Optional lower truss brace & vertical web strut (continuous mitered lower tube)
    if (p.trussStyle >= 1) {
      const trussDrop = p.tubeSize * 2.1
      const tTop: Coord = [frontCrossX, sy * fPt.y, fPt.z]
      const tBot: Coord = [frontCrossX - upX * trussDrop, sy * fPt.y, fPt.z - upZ * trussDrop]
      const tEnd: Coord = [axleX - upX * (tubeR * 0.5), sy * axPt.y, axPt.z - upZ * (tubeR * 0.5)]
      pushTube([tTop, tBot, tEnd], p.tubeSize * 0.72, p.tubeSize * 0.72, 'accent', new T.Vector3(0, 1, 0))
      const webX = hasReinfCross ? reinfCrossX : (frontCrossX + axleX) * 0.5
      const webPt = beamAtX(webX)
      const wt = Math.max(0, Math.min(1, (webX - frontCrossX) / Math.max(1, axleX - frontCrossX)))
      const webBotX = tBot[0] * (1 - wt) + tEnd[0] * wt
      const webBotZ = tBot[2] * (1 - wt) + tEnd[2] * wt
      pushTube(
        [
          [webBotX, sy * webPt.y, webBotZ],
          [webX, sy * webPt.y, webPt.z],
        ],
        p.tubeSize * 0.65,
        p.tubeSize * 0.65,
        'accent',
        new T.Vector3(0, 1, 0),
      )
    }

    appendSwingarmBearingParts(parts, l, p.tubeSize, sy, seg)
  }

  if (p.trussStyle >= 1) {
    // Diagonal torsional gussets from front crossmember center to shock-level reinforcement crossmember
    const gX = hasReinfCross ? reinfCrossX : Math.max(frontCrossX + p.tubeSize * 1.5, axleX * 0.45)
    const gPt = beamAtX(gX)
    pushTube([[frontCrossX, 0, fPt.z], [gX, gPt.y, gPt.z]], p.tubeSize * 0.65, p.tubeSize * 0.65, 'accent', planeNormal)
    pushTube([[frontCrossX, 0, fPt.z], [gX, -gPt.y, gPt.z]], p.tubeSize * 0.65, p.tubeSize * 0.65, 'accent', planeNormal)
  }

  // 5. Shock mounting U-ears on left & right arms (aligned with beam slope & reinforcement crossmember)
  if (p.shockOffset > 0) {
    const sPt = beamAtX(p.shockOffset)
    const earW = p.tubeSize * 1.05
    const earH = p.tubeSize * 1.25
    const earMidOff = tubeR + earH * 0.5
    const boltOff = tubeR + earH * 0.45
    for (const sy of [-1, 1]) {
      const py = sy * sPt.y
      for (const side of [-1, 1]) {
        parts.push({
          geometry: new T.BoxGeometry(earW, 5, earH),
          color: '#c7d0de',
          position: [p.shockOffset + upX * earMidOff, py + side * 16.5, sPt.z + upZ * earMidOff],
          rotation: [0, -pitchDeg, 0],
          showEdges: true,
          edgeAngle: 35,
        })
      }
      parts.push({
        geometry: new T.CylinderGeometry(5, 5, 44, 12),
        color: '#dde3ed',
        position: [p.shockOffset + upX * boltOff, py, sPt.z + upZ * boltOff],
      })
    }
  }

  return parts
}
