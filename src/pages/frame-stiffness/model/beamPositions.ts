import type { FrameBeam, FrameNode, Vec3 } from '@/features/frame-stiffness'

export function beamPositions(
  beam: FrameBeam, nodes: readonly FrameNode[], i: number, j: number,
  displacements?: Record<string, Vec3>, rotations?: Record<string, Vec3>, scale = 1,
): [Vec3, Vec3] {
  const pos = (node: FrameNode, end: Vec3): Vec3 => {
    const d = displacements?.[node.id], r = rotations?.[node.id]
    if (!d) return end
    const [x, y, z] = end.map((n, k) => n - node.position[k])
    const [rx, ry, rz] = r ?? [0, 0, 0]
    return [
      end[0] + (d[0] + ry * z - rz * y) * scale,
      end[1] + (d[1] + rz * x - rx * z) * scale,
      end[2] + (d[2] + rx * y - ry * x) * scale,
    ]
  }
  return [pos(nodes[i], beam.ends?.[0] ?? nodes[i].position), pos(nodes[j], beam.ends?.[1] ?? nodes[j].position)]
}
