import * as T from 'three'
import type { Coord } from '../../model/model'
import type { rearSwingarmLayout } from './rearSwingarmLayout'

type Ring = T.Vector3[]
type TubeFrame = { rings: Ring[]; closed?: boolean }

const offsets = [[-1, -1], [1, -1], [1, 1], [-1, 1]]

export function rearSwingarmTubeFrames(p: Record<string, number>, l: ReturnType<typeof rearSwingarmLayout>): TubeFrame[] {
  const up = new T.Vector3(l.upX, 0, l.upZ)
  const fore = new T.Vector3(l.cosP, 0, l.sinP)
  const vect = (point: Coord) => new T.Vector3(...point)
  const radius = l.tubeR

  function ring(at: T.Vector3, axis: T.Vector3, normal: T.Vector3, inset = 0): Ring {
    const across = up.clone().cross(axis).normalize()
    return offsets.map(([x, y]) => {
      const offset = across.clone().multiplyScalar(x * radius).addScaledVector(up, y * radius)
      return at.clone().add(offset).addScaledVector(axis, (inset - normal.dot(offset)) / normal.dot(axis))
    })
  }
  function perimeter(path: Coord[], closed = false): TubeFrame {
    const pts = path.map(vect)
    const dirs = pts.slice(0, closed ? pts.length : -1)
      .map((point, index) => pts[(index + 1) % pts.length].clone().sub(point).normalize())
    return {
      closed,
      rings: pts.map((point, i) => {
        const before = dirs[i - 1] ?? (closed ? dirs.at(-1) : undefined)
        const after = dirs[i] ?? before!
        return ring(point, after, before ? before.clone().add(after).normalize() : after)
      }),
    }
  }

  const left = l.sideArmPath(-1)
  const right = l.sideArmPath(1)
  const frames: TubeFrame[] = l.rearClose >= 1
    ? [perimeter([...left, ...right.slice().reverse()], l.miterFront)]
    : l.miterFront ? [perimeter([...left.slice().reverse(), ...right])] : [perimeter(left), perimeter(right)]

  // The receiving rail sets the crossmember end planes. Keep the end faces inside
  // the rail's inner walls instead of drawing two coincident top faces.
  const cross = (x: number) => {
    const pt = l.beamAtX(x)
    const along = vect(pt.b).sub(vect(pt.a)).normalize()
    const axis = new T.Vector3(0, 1, 0)
    const end = (side: number) => {
      const mirror = new T.Vector3(along.x, side * along.y, along.z)
      const normal = mirror.cross(up).multiplyScalar(-side).normalize()
      return ring(new T.Vector3(x, side * pt.y, pt.z), axis, normal, -radius)
    }
    frames.push({ rings: [end(-1), end(1)] })
  }

  if (!l.miterFront) cross(l.frontCrossX)
  if (l.hasReinfCross) cross(l.reinfCrossX)
  if (l.hasExtraCross) cross(l.extraCrossX)

  for (const side of [-1, 1]) {
    const path = l.bushingBlockPath(side)
    if (!path) continue
    const [a, b] = path.map(vect)
    // The block's attachment end and the crossmember face share the same plane.
    // Use fixed X-normal profiles at both ends, so steep blocks never fold back.
    frames.push({ rings: [ring(a, fore, fore), ring(b, fore, fore, -radius)] })
  }
  return frames
}

export function tubeFrameSpans(frame: TubeFrame): [Ring, Ring][] {
  return frame.rings.slice(0, frame.closed ? frame.rings.length : -1)
    .map((ring, i) => [ring, frame.rings[(i + 1) % frame.rings.length]])
}

export function tubeFrameMesh(frame: TubeFrame): T.BufferGeometry {
  const pos: number[] = []
  const quad = (a: T.Vector3, b: T.Vector3, c: T.Vector3, d: T.Vector3) => {
    for (const v of [a, b, c, a, c, d]) pos.push(v.x, v.y, v.z)
  }
  for (const [a, b] of tubeFrameSpans(frame)) {
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      quad(a[i], a[j], b[j], b[i])
    }
  }
  if (!frame.closed) {
    const a = frame.rings[0], b = frame.rings.at(-1)!
    quad(a[3], a[2], a[1], a[0])
    quad(b[0], b[1], b[2], b[3])
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.computeVertexNormals()
  return geo
}
