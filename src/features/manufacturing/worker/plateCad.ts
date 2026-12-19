import { drawCircle, drawRectangle, drawRoundedRectangle, type Shape3D } from 'replicad'
import { readPlateHoles } from '@/entities/project/catalog'

export function buildPlateCad(params: Record<string, number>): Shape3D {
  const { w, d, cornerRadius, thickness } = params
  let profile = cornerRadius > 0 ? drawRoundedRectangle(w, d, cornerRadius) : drawRectangle(w, d)
  for (const { x, y, radius } of readPlateHoles(params)) {
    profile = profile.cut(drawCircle(radius).translate(x, y))
  }
  return profile.sketchOnPlane('XY', -thickness / 2).extrude(thickness) as Shape3D
}
