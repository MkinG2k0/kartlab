import type { ParamDef } from './assemblies/contracts'

export const plateHoleSlots = [1, 2, 3, 4] as const

export const plateHoleFields: ParamDef[] = plateHoleSlots.flatMap((slot) => [
  {
    key: `hole${slot}Diameter`,
    label: `Отверстие ${slot} Ø`,
    unit: 'мм',
    min: 0,
    max: 9999,
    sliderMin: 0,
    sliderMax: 200,
    step: 0.1,
    hint: '0 = нет отверстия',
  },
  {
    key: `hole${slot}X`,
    label: `Отверстие ${slot} · X`,
    unit: 'мм',
    min: -5000,
    max: 5000,
    sliderMin: -250,
    sliderMax: 250,
    step: 0.1,
  },
  {
    key: `hole${slot}Y`,
    label: `Отверстие ${slot} · Y`,
    unit: 'мм',
    min: -5000,
    max: 5000,
    sliderMin: -250,
    sliderMax: 250,
    step: 0.1,
  },
])

export const plateHoleDefaults = Object.fromEntries(plateHoleFields.map(({ key }) => [key, 0]))

export function isPlateHoleField(key: string) {
  return Object.hasOwn(plateHoleDefaults, key)
}

export function readPlateHoles(params: Record<string, number>) {
  const holes: { slot: number; x: number; y: number; radius: number }[] = []
  if (params.holeDiameter > 0) holes.push({ slot: 0, x: 0, y: 0, radius: params.holeDiameter / 2 })
  for (const slot of plateHoleSlots) {
    const diameter = params[`hole${slot}Diameter`] ?? 0
    if (diameter > 0) {
      holes.push({
        slot,
        x: params[`hole${slot}X`] ?? 0,
        y: params[`hole${slot}Y`] ?? 0,
        radius: diameter / 2,
      })
    }
  }
  return holes
}

// The signed distance to the rounded perimeter checks an entire circular hole, not just its center.
export function validatePlateHoles(params: Record<string, number>): string | null {
  const holes = readPlateHoles(params)
  const halfWidth = params.w / 2
  const halfDepth = params.d / 2
  const corner = params.cornerRadius
  const tolerance = 1e-4
  const name = (slot: number) => (slot ? `Отверстие ${slot}` : 'Центральное отверстие')
  for (const [i, hole] of holes.entries()) {
    const dx = Math.abs(hole.x) - (halfWidth - corner)
    const dy = Math.abs(hole.y) - (halfDepth - corner)
    const distance = Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - corner
    if (distance + hole.radius >= -tolerance)
      return `${name(hole.slot)} касается края или выходит за контур пластины`
    for (const other of holes.slice(0, i)) {
      if (Math.hypot(hole.x - other.x, hole.y - other.y) <= hole.radius + other.radius + tolerance) {
        return `${name(hole.slot)} и ${name(other.slot).toLowerCase()} касаются или пересекаются`
      }
    }
  }
  return null
}

export function mirrorPlateHoles(params: Record<string, number>, axis: 0 | 1 | 2) {
  if (axis === 2) return
  const axisName = axis === 0 ? 'X' : 'Y'
  for (const slot of plateHoleSlots) {
    const key = `hole${slot}${axisName}`
    if (params[key]) params[key] *= -1
  }
}

export function samePlateHoles(a: Record<string, number>, b: Record<string, number>) {
  return plateHoleSlots.every(
    (slot) =>
      !a[`hole${slot}Diameter`] ||
      (a[`hole${slot}X`] === b[`hole${slot}X`] && a[`hole${slot}Y`] === b[`hole${slot}Y`]),
  )
}
