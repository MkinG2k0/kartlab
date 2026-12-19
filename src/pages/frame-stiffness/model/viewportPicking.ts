export type Point2 = readonly [number, number]
export type ProjectedBeam = {
  id: string
  from: string
  to: string
  a: Point2
  b: Point2
  depths: Point2
}

export function endpointAt(beams: readonly ProjectedBeam[], point: Point2, radius: number) {
  let nearest: { beamId: string; nodeId: string; distance: number; depth: number } | undefined
  for (const { id, from, to, a, b, depths } of beams) {
    const dx = b[0] - a[0], dy = b[1] - a[1]
    const lenSq = dx * dx + dy * dy
    const t = lenSq > 1e-8
      ? Math.min(1, Math.max(0, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / lenSq))
      : depths[0] >= depths[1] ? 0 : 1
    const distance = Math.hypot(point[0] - a[0] - dx * t, point[1] - a[1] - dy * t)
    if (distance > radius) continue
    const depth = depths[0] + (depths[1] - depths[0]) * t
    if (nearest && (distance > nearest.distance + radius * 0.075 ||
      (Math.abs(distance - nearest.distance) <= radius * 0.075 && depth <= nearest.depth))) continue
    nearest = { beamId: id, nodeId: t < 0.5 ? from : to, distance, depth }
  }
  return nearest
}
