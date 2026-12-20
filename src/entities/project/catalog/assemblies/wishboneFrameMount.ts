import * as T from 'three'
import type { PartMeshSpec } from './contracts'
import { cylX, makeRoundedEarGeo } from './meshPrimitives'

export function armMountDepth(p: Record<string, number>, upper: boolean) {
  const sleeveR = p.tubeDiameter * 0.64 * (upper ? 0.92 : 1)
  const raw = upper && (p.upperMountDepth ?? 0) > 0 ? p.upperMountDepth : p.mountDepth
  return Math.max(Math.max(14, sleeveR * 1.12) + 4, raw)
}

export function frameMountBuilder(parts: PartMeshSpec[], p: Record<string, number>, seg: number, sign: number, boreR: number, upperBaseX: number) {
  return (cy: number, cz: number, sleeveLen: number, sleeveR: number, upper: boolean) => {
    if (p.frameMounts < 1) return
    const cx = upper ? upperBaseX : 0
    const tabThick = 5
    const halfH = Math.max(14, sleeveR * 1.12)
    const depth = armMountDepth(p, upper)
    const boltR = Math.max(4, boreR * 0.92)
    const earGeo = makeRoundedEarGeo(depth, halfH, boltR, tabThick, seg)
    earGeo.rotateY(-Math.PI / 2)
    earGeo.rotateX(sign > 0 ? -Math.PI / 2 : Math.PI / 2)
    const innerSpan = sleeveLen + 6
    const earOffX = innerSpan / 2 + tabThick / 2
    for (const sx of [-1, 1]) {
      parts.push({
        geometry: earGeo.clone(),
        color: '#c7d0de',
        position: [cx + sx * earOffX, cy, cz],
        showEdges: true,
        edgeAngle: 35,
      })
    }
    earGeo.dispose()
    if (p.frameMounts >= 2) {
      parts.push({
        geometry: new T.BoxGeometry(innerSpan + tabThick * 2, 6, halfH * 2),
        color: '#9aa4b5',
        position: [cx, cy - sign * (depth + 3), cz],
        showEdges: true,
        edgeAngle: 35,
      })
    }
    const boltLen = innerSpan + tabThick * 2 + 18
    parts.push({
      geometry: cylX(boltR, boltLen, 12),
      color: '#dde3ed',
      position: [cx, cy, cz],
    })
    for (const sx of [-1, 1]) {
      parts.push({
        geometry: cylX(boltR * 1.8, 2.5, 14),
        color: '#b7c0cf',
        position: [cx + sx * (earOffX + tabThick / 2 + 1.5), cy, cz],
      })
    }
    parts.push({
      geometry: cylX(boltR * 1.85, 7.5, 6),
      color: '#dde3ed',
      position: [cx - (earOffX + tabThick / 2 + 6), cy, cz],
    })
    parts.push({
      geometry: cylX(boltR * 1.85, 8.5, 6),
      color: '#dde3ed',
      position: [cx + earOffX + tabThick / 2 + 6.5, cy, cz],
    })
    parts.push({
      geometry: cylX(boltR * 1.45, 2.8, 12),
      color: '#4a78c2',
      position: [cx + earOffX + tabThick / 2 + 11.5, cy, cz],
    })
  }

}
