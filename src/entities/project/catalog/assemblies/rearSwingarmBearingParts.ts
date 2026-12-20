import * as T from 'three'
import type { PartMeshSpec } from './contracts'
import type { rearSwingarmLayout } from './rearSwingarmLayout'

export function appendSwingarmBearingParts(parts: PartMeshSpec[], l: ReturnType<typeof rearSwingarmLayout>, tubeSize: number, sy: number, seg: number) {
  const { axleX, axlePosX, axleZ, axPt, bearingDrop, bearR, tubeR, upX, upZ, pitchDeg, cosP, sinP } = l
    // 4. Underslung (or inline) axle bearing hanger bracket + flanged pillow-block bearing, aligned with swingarm slope
    const by = sy * axPt.y
    if (bearingDrop > 0) {
      const rPlate = bearR + 7
      const topHalfW = Math.max(rPlate + 8, tubeSize * 1.25)
      const vTop = Math.max(rPlate * 0.5, bearingDrop - tubeR)
      const plateThick = 8

      // Top weld saddle plate flush against sloped underside of longitudinal beam
      const saddleOff = tubeR + 2.5
      parts.push({
        geometry: new T.BoxGeometry(topHalfW * 2 + 4, tubeSize + 4, 5),
        color: '#2c313d',
        position: [axleX - upX * saddleOff, by, axPt.z - upZ * saddleOff],
        rotation: [0, -pitchDeg, 0],
        showEdges: true,
        edgeAngle: 35,
      })

      // Vertical laser-cut drop hanger plate with rounded bottom & center axle bore (rotates with beam)
      const hShape = new T.Shape()
      hShape.moveTo(rPlate, 0)
      hShape.lineTo(topHalfW, vTop)
      hShape.lineTo(-topHalfW, vTop)
      hShape.lineTo(-rPlate, 0)
      hShape.absarc(0, 0, rPlate, Math.PI, Math.PI * 2, false)
      const boreHole = new T.Path()
      boreHole.absarc(0, 0, Math.max(6, bearR * 0.42), 0, Math.PI * 2, true)
      hShape.holes.push(boreHole)
      const hGeo = new T.ExtrudeGeometry(hShape, { depth: plateThick, bevelEnabled: false, curveSegments: Math.max(16, seg) })
      hGeo.translate(0, 0, -plateThick / 2)
      hGeo.rotateX(Math.PI / 2)
      parts.push({
        geometry: hGeo,
        color: '#2c313d',
        position: [axlePosX, by, axleZ],
        rotation: [0, -pitchDeg, 0],
        showEdges: true,
        edgeAngle: 35,
      })

      // Flanged bearing housing (2-bolt flangette + spherical outer race + inner steel collar + bolts)
      parts.push({
        geometry: new T.CylinderGeometry(bearR + 4, bearR + 4, 15, seg),
        color: '#6e788a',
        position: [axlePosX, by, axleZ],
        showEdges: true,
        edgeAngle: 35,
      })
      parts.push({
        geometry: new T.CylinderGeometry(bearR * 0.8, bearR * 0.8, 22, seg),
        color: '#454e5e',
        position: [axlePosX, by, axleZ],
        showEdges: true,
        edgeAngle: 35,
      })
      parts.push({
        geometry: new T.CylinderGeometry(bearR * 0.54, bearR * 0.54, 28, seg),
        color: '#c7d0de',
        position: [axlePosX, by, axleZ],
        showEdges: true,
        edgeAngle: 35,
      })
      parts.push({
        geometry: new T.CylinderGeometry(bearR * 0.36, bearR * 0.36, 30, seg),
        color: '#1e232c',
        position: [axlePosX, by, axleZ],
      })
      const boltDist = bearR + 1.5
      for (const sx of [-1, 1]) {
        parts.push({
          geometry: new T.CylinderGeometry(4, 4, 22, 6),
          color: '#dde3ed',
          position: [
            axlePosX + sx * boltDist * cosP + upX * 2,
            by,
            axleZ + sx * boltDist * sinP + upZ * 2,
          ],
          showEdges: true,
          edgeAngle: 35,
        })
      }
    } else {
      // Inline bearing boss (when bearingDrop == 0), aligned with beam slope
      parts.push({
        geometry: new T.BoxGeometry(Math.max(44, bearR * 1.7), 18, Math.max(tubeSize * 1.6, bearR * 1.9)),
        color: '#2c313d',
        position: [axleX, by, axPt.z],
        rotation: [0, -pitchDeg, 0],
        showEdges: true,
        edgeAngle: 35,
      })
      parts.push({
        geometry: new T.CylinderGeometry(bearR * 0.85, bearR * 0.85, 24, seg),
        color: '#454e5e',
        position: [axleX, by, axPt.z],
        showEdges: true,
        edgeAngle: 35,
      })
      parts.push({
        geometry: new T.CylinderGeometry(bearR * 0.52, bearR * 0.52, 28, seg),
        color: '#c7d0de',
        position: [axleX, by, axPt.z],
        showEdges: true,
        edgeAngle: 35,
      })
    }
}
