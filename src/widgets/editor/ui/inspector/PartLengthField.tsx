import { partLength, mapKnots, vec, xyz, type Part } from '@/entities/project'
import { Num } from '../EditorFields'

type Props = {
  single: Part
  patch: (changes: Partial<Part>) => void
  message: (message: string) => void
}

export function PartLengthField({ single, patch, message }: Props) {
  return (
    <Num
      label="Длина"
      unit="мм"
      value={partLength(single)}
      set={(n) => {
        if (n <= 0) return message('Длина должна быть больше нуля')
        const a = vec(single.pts[0]),
          scale = n / partLength(single)
        patch({
          knots: mapKnots(single.knots, (v) => v.multiplyScalar(scale)),
          pts: single.pts.map((pt) => xyz(vec(pt).sub(a).multiplyScalar(scale).add(a))),
          corners: single.corners?.map((c) => ({
            ...c,
            origin: xyz(vec(c.origin).sub(a).multiplyScalar(scale).add(a)),
            ...(c.mode !== 'cut' ? { value: c.value * scale } : {}),
            ...(c.prevOut ? { prevOut: xyz(vec(c.prevOut).multiplyScalar(scale)) } : {}),
            ...(c.nextIn ? { nextIn: xyz(vec(c.nextIn).multiplyScalar(scale)) } : {}),
          })),
        })
      }}
    />
  )
}
