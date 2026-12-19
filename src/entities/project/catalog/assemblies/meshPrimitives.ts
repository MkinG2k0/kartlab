import * as T from 'three'
import type { Coord } from '../../model/model'

export const DEG = Math.PI / 180

export function roundedRectShape(w: number, d: number, r: number): T.Shape {
  const hw = w / 2
  const hd = d / 2
  const s = new T.Shape()
  if (r <= 1e-4) {
    s.moveTo(-hw, -hd)
    s.lineTo(hw, -hd)
    s.lineTo(hw, hd)
    s.lineTo(-hw, hd)
    s.closePath()
    return s
  }
  const cr = Math.min(r, hw - 0.5, hd - 0.5)
  s.moveTo(-hw + cr, -hd)
  s.lineTo(hw - cr, -hd)
  s.absarc(hw - cr, -hd + cr, cr, -Math.PI / 2, 0, false)
  s.lineTo(hw, hd - cr)
  s.absarc(hw - cr, hd - cr, cr, 0, Math.PI / 2, false)
  s.lineTo(-hw + cr, hd)
  s.absarc(-hw + cr, hd - cr, cr, Math.PI / 2, Math.PI, false)
  s.lineTo(-hw, -hd + cr)
  s.absarc(-hw + cr, -hd + cr, cr, Math.PI, Math.PI * 1.5, false)
  return s
}

export function ringGeometryY(outerD: number, innerD: number, width: number, seg: number): T.BufferGeometry {
  const shape = new T.Shape()
  shape.absarc(0, 0, outerD / 2, 0, Math.PI * 2, false)
  if (innerD > 0) {
    const hole = new T.Path()
    hole.absarc(0, 0, innerD / 2, 0, Math.PI * 2, true)
    shape.holes.push(hole)
  }
  const geo = new T.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false, curveSegments: seg })
  geo.translate(0, 0, -width / 2)
  geo.rotateX(Math.PI / 2)
  return geo
}

export function cylZ(rTop: number, rBot: number, h: number, seg: number): T.BufferGeometry {
  const g = new T.CylinderGeometry(rTop, rBot, h, seg)
  g.rotateX(Math.PI / 2)
  return g
}

export function cylX(r: number, len: number, seg: number): T.BufferGeometry {
  const g = new T.CylinderGeometry(r, r, len, seg)
  g.rotateZ(Math.PI / 2)
  return g
}

export function tubeBetween(a: Coord, b: Coord, r: number, seg: number): { geometry: T.BufferGeometry; position: Coord } {
  const va = new T.Vector3(...a)
  const vb = new T.Vector3(...b)
  const dir = vb.clone().sub(va)
  const len = Math.max(1e-3, dir.length())
  const g = new T.CylinderGeometry(r, r, len, seg)
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize()))
  const mid = va.add(vb).multiplyScalar(0.5)
  return { geometry: g, position: [mid.x, mid.y, mid.z] }
}

export function makeRoundedEarGeo(depth: number, halfH: number, holeR: number, thick: number, seg: number): T.BufferGeometry {
  const s = new T.Shape()
  s.moveTo(-depth, -halfH)
  s.lineTo(0, -halfH)
  s.absarc(0, 0, halfH, -Math.PI / 2, Math.PI / 2, false)
  s.lineTo(-depth, halfH)
  s.closePath()
  if (holeR > 0.5 && holeR < halfH - 1.5) {
    const hole = new T.Path()
    hole.absarc(0, 0, holeR, 0, Math.PI * 2, true)
    s.holes.push(hole)
  }
  const geo = new T.ExtrudeGeometry(s, {
    depth: thick,
    bevelEnabled: false,
    curveSegments: Math.max(8, Math.round(seg * 0.6)),
  })
  geo.translate(0, 0, -thick / 2)
  return geo
}
