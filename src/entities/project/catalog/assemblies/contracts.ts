import type * as T from 'three'
import type { MovingGroup } from '../../geometry/suspension'
import type { Coord, ObjectCategory, SceneObjectType } from '../../model/model'

export type ParamDef = {
  key: string
  label: string
  kind?: 'number' | 'toggle' | 'choice'
  unit?: string
  min: number
  max: number
  sliderMin?: number
  sliderMax?: number
  step?: number
  integer?: boolean
  hint?: string
  options?: { value: number; label: string }[]
}

export type ObjectOrientation = {
  front: Coord
  up: Coord
  summary: string
}

export type ObjectCatalogEntry = {
  type: SceneObjectType
  category: ObjectCategory
  label: string
  shortDesc: string
  defaultName: string
  defaultColor: string
  orientation: ObjectOrientation
  defaults: Record<string, number>
  fields: ParamDef[]
}

export type PartMeshSpec = {
  motion?: MovingGroup
  geometry: T.BufferGeometry
  color: string // hex or 'accent'
  position?: Coord
  rotation?: Coord // degrees Euler XYZ
  showEdges?: boolean
  edgeAngle?: number
  noSelectEdges?: boolean
}
