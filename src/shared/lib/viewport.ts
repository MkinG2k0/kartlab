export const planes = ['XY', 'XZ', 'YZ'] as const
export type Plane = (typeof planes)[number]
export const axes = ['X', 'Y', 'Z']
export const normal = (plane: Plane) => (planes.indexOf(plane) === 1 ? 1 : plane === 'XY' ? 2 : 0)
