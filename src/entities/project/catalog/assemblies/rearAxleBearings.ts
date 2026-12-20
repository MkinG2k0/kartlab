import * as T from 'three'
import { DEG } from './meshPrimitives'
import type { PartMeshSpec } from './contracts'

export const DEFAULT_BEARING_SPAN = 480
export const BEARING_END_MARGIN = 60
export const AXLE_BEARING_NODES = ['Подшипник левый', 'Подшипник правый'] as const

export function isAxleBearingNode(node: string | number) {
  return AXLE_BEARING_NODES.some((label) => label === node)
}

export function axleBearingsEnabled(p: Record<string, number>) {
  return (p.bearingEnabled === undefined ? p.bearingSpan > 0 : p.bearingEnabled === 1) && p.bearingSpan > 0
}

export function normalizeAxleBearings(raw: Record<string, number>, params: Record<string, number>) {
  if (!Number.isFinite(raw.bearingEnabled)) params.bearingEnabled = raw.bearingSpan > 0 ? 1 : 0
  // Older disabled axles never saved a usable spread. Seed one once,
  // bounded by the axle length; positive authored spreads stay untouched.
  if (params.bearingSpan === 0) params.bearingSpan = Math.min(DEFAULT_BEARING_SPAN, params.length - BEARING_END_MARGIN)
}

export function rearAxleSliderBounds(
  key: string, params: Record<string, number>, min: number, max: number,
): { min: number; max: number } {
  const posMargin = key === 'sprocketPos' ? 35 : key === 'brakePos' ? 40 : undefined
  if (posMargin !== undefined) {
    const lim = Math.max(0, Math.floor(params.length / 2 - posMargin))
    min = Math.max(min, -lim)
    max = Math.min(max, lim)
  } else if (key === 'bearingSpan') {
    min = Math.max(1, min)
    if (axleBearingsEnabled(params)) max = Math.min(max, Math.floor(params.length - BEARING_END_MARGIN))
  } else if (key === 'sprocketDiameter') {
    min = Math.max(min, Math.ceil(params.shaftDiameter + 35))
  } else if (key === 'discDiameter') {
    min = Math.max(min, Math.ceil(params.shaftDiameter + 45))
  } else if (key === 'shaftDiameter') {
    max = Math.min(max, Math.floor(Math.min(params.sprocketDiameter - 35, params.discDiameter - 45)))
  } else if (key === 'length') {
    min = Math.max(min, Math.ceil(Math.max(
      Math.abs(params.sprocketPos) * 2 + 70,
      Math.abs(params.brakePos) * 2 + 80,
      axleBearingsEnabled(params) ? params.bearingSpan + BEARING_END_MARGIN : 0,
    )))
  }
  return { min, max }
}

export function appendAxleBearings(parts: PartMeshSpec[], p: Record<string, number>, seg: number) {
  if (!axleBearingsEnabled(p)) return
  const shaftR = p.shaftDiameter / 2
  const bOutR = shaftR + 14
  const ringShape = new T.Shape()
  ringShape.absarc(0, 0, bOutR, 0, Math.PI * 2, false)
  const ringBore = new T.Path()
  ringBore.absarc(0, 0, shaftR + 3, 0, Math.PI * 2, true)
  ringShape.holes.push(ringBore)
  const housingBase = new T.ExtrudeGeometry(ringShape, {
    depth: 26,
    bevelEnabled: false,
    curveSegments: seg,
  })
  housingBase.translate(0, 0, -13)
  housingBase.rotateX(Math.PI / 2)

  const bRad = p.bearingAngle * DEG
  const cb = Math.cos(bRad)
  const sb = Math.sin(bRad)
  const rotY = (lx: number, lz: number): [number, number] => [lx * cb + lz * sb, -lx * sb + lz * cb]
  const [footX, footZ] = rotY(0, -(bOutR + 3))

  for (const sy of [-1, 1]) {
    const by = sy * (p.bearingSpan / 2)
    parts.push({
      geometry: housingBase.clone(),
      color: '#383f4d',
      position: [0, by, 0],
      showEdges: true,
      edgeAngle: 35,
    })
    parts.push({
      geometry: new T.CylinderGeometry(shaftR + 3.5, shaftR + 3.5, 32, seg),
      color: '#9aa4b5',
      position: [0, by, 0],
    })
    parts.push({
      geometry: new T.BoxGeometry(bOutR * 2.5, 28, 12),
      color: '#383f4d',
      position: [footX, by, footZ],
      rotation: [0, p.bearingAngle, 0],
      showEdges: true,
      edgeAngle: 35,
    })
    for (const sx of [-1, 1]) {
      const boltGeo = new T.CylinderGeometry(3.5, 3.5, 16, 6)
      boltGeo.rotateX(Math.PI / 2)
      const [bx, bz] = rotY(sx * (bOutR * 0.9), -(bOutR - 1))
      parts.push({
        geometry: boltGeo,
        color: '#dde3ed',
        position: [bx, by, bz],
        rotation: [0, p.bearingAngle, 0],
      })
    }
  }
  housingBase.dispose()
}
