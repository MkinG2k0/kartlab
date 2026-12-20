import * as T from 'three'
import type { Coord } from '../../model/model'

export const miteredSquareTube = (pts: Coord[], w: number, h: number, fixedUp?: T.Vector3): T.BufferGeometry => {
    const vecs = pts.map((c) => new T.Vector3(...c))
    const segDirs: T.Vector3[] = []
    for (let i = 0; i < vecs.length - 1; i++) {
      segDirs.push(vecs[i + 1].clone().sub(vecs[i]).normalize())
    }
    const miterVec = (axis: T.Vector3, other?: T.Vector3) => {
      if (!other) return new T.Vector3()
      const dot = axis.dot(other)
      if (dot > 0.9999) return new T.Vector3()
      return other
        .clone()
        .addScaledVector(axis, -dot)
        .divideScalar(Math.max(1 + dot, 0.05))
    }

    const hw = w / 2
    const hh = h / 2
    const corners: [number, number][] = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]
    const pos: number[] = []
    const pushQuad = (a: T.Vector3, b: T.Vector3, c: T.Vector3, d: T.Vector3) => {
      pos.push(
        a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z,
        a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z,
      )
    }

    const ringAt = (
      origin: T.Vector3,
      axis: T.Vector3,
      u: T.Vector3,
      v: T.Vector3,
      m: T.Vector3,
    ) =>
      corners.map(([sx, sz]) => {
        const du = sx * hw
        const dv = sz * hh
        const along = -(u.dot(m) * du + v.dot(m) * dv)
        return origin
          .clone()
          .addScaledVector(u, du)
          .addScaledVector(v, dv)
          .addScaledVector(axis, along)
      })

    let prevAxis = segDirs[0]
    let curV = fixedUp
      ? fixedUp.clone().normalize()
      : Math.abs(prevAxis.z) < 0.95
        ? new T.Vector3(0, 0, 1)
        : new T.Vector3(0, 1, 0)
    let curU = curV.clone().cross(prevAxis).normalize()
    curV = prevAxis.clone().cross(curU).normalize()

    for (let i = 0; i < segDirs.length; i++) {
      const d = segDirs[i]
      if (fixedUp) {
        curV = fixedUp.clone().normalize()
        curU = curV.clone().cross(d).normalize()
        curV = d.clone().cross(curU).normalize()
      } else if (i > 0) {
        const q = new T.Quaternion().setFromUnitVectors(prevAxis, d)
        curU.applyQuaternion(q).normalize()
        curV.applyQuaternion(q).normalize()
      }
      prevAxis = d

      const mStart = miterVec(d, i > 0 ? segDirs[i - 1] : undefined)
      const mEnd = miterVec(d, i + 1 < segDirs.length ? segDirs[i + 1] : undefined)
      const r0 = ringAt(vecs[i], d, curU, curV, mStart)
      const r1 = ringAt(vecs[i + 1], d, curU, curV, mEnd)

      for (let f = 0; f < 4; f++) {
        const fn = (f + 1) % 4
        pushQuad(r0[f], r0[fn], r1[fn], r1[f])
      }
      if (i === 0) pushQuad(r0[3], r0[2], r0[1], r0[0])
      if (i === segDirs.length - 1) pushQuad(r1[0], r1[1], r1[2], r1[3])
    }

    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    geo.computeVertexNormals()
    return geo
  }

