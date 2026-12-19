import * as T from 'three'

export function line(points: T.Vector3[], color: string, always = false) {
  const l = new T.Line(
    new T.BufferGeometry().setFromPoints(points),
    new T.LineBasicMaterial({ color, depthTest: !always, transparent: always }),
  )
  if (always) l.renderOrder = 10
  return l
}

export function ring(v: T.Vector3, group: T.Group, color: string) {
  const dot = new T.Points(
    new T.BufferGeometry().setFromPoints([v]),
    new T.PointsMaterial({
      color,
      size: 18,
      sizeAttenuation: false,
      depthTest: false,
      transparent: true,
    }),
  )
  dot.renderOrder = 17
  group.add(dot)
}

export function dot(v: T.Vector3, group: T.Group, color: string, i: number) {
  const geometry = new T.BufferGeometry().setFromPoints([v])
  for (const [size, col] of [
    [13, '#152030'],
    [9, color],
  ] as const) {
    const dot = new T.Points(
      geometry,
      new T.PointsMaterial({
        color: col,
        size,
        sizeAttenuation: false,
        depthTest: false,
        transparent: true,
      }),
    )
    dot.userData.point = i
    dot.renderOrder = 20 - size / 10
    group.add(dot)
  }
}
