import * as T from 'three'
import { type CustomObjectDef, type Part, type PinGroup, type SceneObject, xyz } from '@/entities/project'
import { buildSceneObjectMesh, getCustomObjectDef } from '@/entities/project/catalog'
import { member, release, type ContinuousMirror, type CutMesh } from '@/entities/project/geometry'
import type { MeasurementBounds } from '@/features/inspect-project'

export type AssemblyVisualState = {
  active: boolean
  currentId?: string
  doneIds: Set<string>
  ghostFuture: boolean
}

type PartEntry = { part: Part; sel: boolean; mesh: T.Mesh; cut?: CutMesh }
type PhysicalEntry = { mirror: ContinuousMirror; sel: boolean; cut?: CutMesh; mesh: T.Mesh }
type ObjectEntry = {
  obj: SceneObject
  sel: boolean
  group: T.Group
  refParts?: (Part | undefined)[]
  customDef?: CustomObjectDef
}
type ModelVisualState = {
  selected: ReadonlySet<string>
  continuing?: Part
  pins: PinGroup[]
  cuts: ReadonlyMap<string, CutMesh>
  lines: boolean
  assembly?: AssemblyVisualState
}

type SelectionVisuals = {
  reset: () => void
  part: (part: Part) => void
  object: (object: SceneObject, parts: Part[]) => void
}

function boundsOf(item: T.Object3D): MeasurementBounds | undefined {
  item.updateWorldMatrix(true, true)
  const box = new T.Box3().setFromObject(item, true)
  if (!box.isEmpty()) return { min: xyz(box.min), max: xyz(box.max) }
}

/** Cache owns geometry; the group only contains the meshes visible this frame. */
export class ViewModelLayer {
  private partEntries = new Map<string, PartEntry>()
  private physicalEntries = new Map<string, PhysicalEntry>()
  private objectEntries = new Map<string, ObjectEntry>()

  constructor(readonly group: T.Group) {}

  get parts(): ReadonlyMap<string, PartEntry> {
    return this.partEntries
  }

  get objects(): ReadonlyMap<string, ObjectEntry> {
    return this.objectEntries
  }

  measurementBounds(id: string): MeasurementBounds | undefined {
    const item = this.partEntries.get(id)?.mesh ?? this.objectEntries.get(id)?.group
    if (item) return boundsOf(item)
  }

  allMeasurementBounds(): { map: Map<string, MeasurementBounds>; boxes: MeasurementBounds[] } {
    const map = new Map<string, MeasurementBounds>()
    const boxes: MeasurementBounds[] = []
    for (const [id, entry] of this.partEntries) {
      if (entry.part.hidden) continue
      const bounds = boundsOf(entry.mesh)
      if (bounds) {
        map.set(id, bounds)
        boxes.push(bounds)
      }
    }
    for (const [id, entry] of this.objectEntries) {
      if (entry.obj.hidden) continue
      const bounds = boundsOf(entry.group)
      if (bounds) {
        map.set(id, bounds)
        boxes.push(bounds)
      }
    }
    return { map, boxes }
  }

  rebuild(
    parts: Part[],
    objects: SceneObject[],
    state: ModelVisualState,
    moving: boolean,
    show: SelectionVisuals,
    physicalMirrors?: ReadonlyMap<string, ContinuousMirror>,
    physicalCuts?: ReadonlyMap<string, CutMesh>,
  ) {
    this.group.clear()
    show.reset()
    const { selected } = state
    const movingPeers = new Set<string>()
    if (moving) {
      for (const p of parts) {
        if (selected.has(p.id) && p.mirror) movingPeers.add(p.mirror.peer)
      }
      for (const o of objects) {
        if (selected.has(o.id) && o.mirror) movingPeers.add(o.mirror.peer)
      }
      for (const g of state.pins) {
        if (g.nodes.some((n) => selected.has(n.part) || movingPeers.has(n.part))) {
          for (const n of g.nodes) movingPeers.add(n.part)
        }
      }
      for (const p of parts) {
        if (movingPeers.has(p.id) && p.mirror) movingPeers.add(p.mirror.peer)
      }
    }
    const asm = state.assembly
    const assemblyRole = (id: string): 'done' | 'current' | 'future' | null => {
      if (!asm?.active) return null
      if (asm.currentId === id) return 'current'
      if (asm.doneIds.has(id)) return 'done'
      return 'future'
    }
    const next: typeof this.partEntries = new Map()
    const nextPhysical: typeof this.physicalEntries = new Map()
    const continuingIds = new Set([state.continuing?.id, state.continuing?.mirror?.peer])
    const partById = new Map(parts.map((part) => [part.id, part]))
    const visibleMirror = (part: Part) => {
      const pair = physicalMirrors?.get(part.id)
      return pair?.sources.every((source) => partById.get(source.id) === source &&
        !source.hidden && !continuingIds.has(source.id)) ? pair : undefined
    }
    for (const p of parts) {
      if (p.hidden || state.continuing?.id === p.id || state.continuing?.mirror?.peer === p.id) continue
      const pair = visibleMirror(p)
      const cached = this.partEntries.get(p.id),
        sel = selected.has(p.id)
      // Bounds for a source half still use its logical CAD; ordinary rendered members use
      // physical CAD so a nearby member's coping follows the continuous contour.
      const cuts = !pair && !physicalMirrors?.has(p.id) && physicalCuts ? physicalCuts : state.cuts
      const cut = moving && (sel || movingPeers.has(p.id)) ? undefined : cuts.get(p.id)
      const entry =
        cached && cached.part === p && cached.sel === sel && cached.cut === cut
          ? cached
          : { part: p, sel, cut, mesh: member(p, sel, cut) }
      if (entry === cached) this.partEntries.delete(p.id)
      next.set(p.id, entry)
      if (pair) {
        if (pair.physical.id === p.id) {
          const physicalSelected = pair.sources.some((source) => selected.has(source.id))
          const physicalCut = moving ? undefined : physicalCuts?.get(pair.physical.id)
          const cachedPhysical = this.physicalEntries.get(pair.physical.id)
          const physical = cachedPhysical?.mirror === pair && cachedPhysical.sel === physicalSelected &&
            cachedPhysical.cut === physicalCut
            ? cachedPhysical
            : { mirror: pair, sel: physicalSelected, cut: physicalCut, mesh: member(pair.physical, physicalSelected, physicalCut) }
          if (physical === cachedPhysical) this.physicalEntries.delete(pair.physical.id)
          const mirror = pair.sources[0].mirror!
          const origin = mirror.origin[mirror.axis]
          const aSide = pair.sources[0].pts.reduce((furthest, point) => {
            const side = point[mirror.axis] - origin
            return Math.abs(side) > Math.abs(furthest) ? side : furthest
          }, 0)
          const aPositive = aSide > 0
          physical.mesh.userData.mirrorSides = {
            axis: mirror.axis, origin,
            positive: pair.sources[aPositive ? 0 : 1].id,
            negative: pair.sources[aPositive ? 1 : 0].id,
          }
          if (physical.mesh.material instanceof T.MeshPhongMaterial)
            physical.mesh.material.color.set(pair.physical.color).multiplyScalar(state.lines && !physicalSelected ? 0.24 : 1)
          this.group.add(physical.mesh)
          nextPhysical.set(pair.physical.id, physical)
        }
        // The visible mesh is shared; bounds, guides and editable handles stay on the original half.
        if (sel && selected.size === 1) show.part(p)
        continue
      }
      const role = assemblyRole(p.id)
      if (role === 'future' && !asm!.ghostFuture) continue
      const material = entry.mesh.material
      if (material instanceof T.MeshPhongMaterial)
        material.color.set(p.color).multiplyScalar(state.lines && !sel ? 0.24 : 1)
      applyAssemblyAppearance(entry.mesh, role)
      this.group.add(entry.mesh)
      if (!asm && sel && selected.size === 1) show.part(p)
    }
    for (const { mesh } of this.partEntries.values()) release(mesh)
    this.partEntries = next
    for (const { mesh } of this.physicalEntries.values()) release(mesh)
    this.physicalEntries = nextPhysical

    const nextObjects: typeof this.objectEntries = new Map()
    for (const o of objects) {
      if (o.hidden) continue
      const cached = this.objectEntries.get(o.id),
        sel = selected.has(o.id)
      const refParts = o.sourcePartIds?.length ? o.sourcePartIds.map((id) => partById.get(id)) : undefined
      const sameRefs =
        (!refParts && !cached?.refParts) ||
        (refParts !== undefined &&
          cached?.refParts !== undefined &&
          refParts.length === cached.refParts.length &&
          refParts.every((rp, idx) => rp === cached.refParts![idx]))
      const customDef = o.type === 'custom' ? getCustomObjectDef(o.customId) : undefined
      const entry =
        cached && cached.obj === o && cached.sel === sel && sameRefs && cached.customDef === customDef
          ? cached
          : { obj: o, sel, refParts, customDef, group: buildSceneObjectMesh(o, sel, {}, parts) }
      if (entry === cached) this.objectEntries.delete(o.id)
      nextObjects.set(o.id, entry)
      const role = assemblyRole(o.id)
      if (role === 'future' && !asm!.ghostFuture) continue
      entry.group.traverse((child) => {
        if (child instanceof T.Mesh && child.material instanceof T.MeshPhongMaterial) {
          const baseCol = (child.userData.baseColor as string | undefined) ?? o.color
          child.material.color.set(baseCol).multiplyScalar(state.lines && !sel ? 0.24 : 1)
        }
      })
      applyAssemblyAppearance(entry.group, role)
      this.group.add(entry.group)
      if (!asm && sel && selected.size === 1) show.object(o, parts)
    }
    for (const { group } of this.objectEntries.values()) release(group)
    this.objectEntries = nextObjects
  }

  dispose() {
    // A cached assembly member may be detached from the scene while hidden.
    const roots = new Set(this.group.children)
    for (const { mesh } of this.partEntries.values()) roots.add(mesh)
    for (const { mesh } of this.physicalEntries.values()) roots.add(mesh)
    for (const { group } of this.objectEntries.values()) roots.add(group)
    this.group.clear()
    for (const root of roots) release(root)
    this.partEntries.clear()
    this.physicalEntries.clear()
    this.objectEntries.clear()
  }
}

function applyAssemblyAppearance(root: T.Object3D, role: 'done' | 'current' | 'future' | null) {
  root.traverse((child) => {
    if (child instanceof T.Mesh) {
      const mats = Array.isArray(child.material) ? child.material : [child.material]
      for (const mat of mats) {
        if (!mat) continue
        if (mat.userData.origAssembly === undefined) {
          mat.userData.origAssembly = {
            transparent: mat.transparent,
            opacity: mat.opacity,
            depthWrite: mat.depthWrite,
            emissive:
              'emissive' in mat && (mat as T.MeshPhongMaterial).emissive instanceof T.Color
                ? (mat as T.MeshPhongMaterial).emissive.getHex()
                : undefined,
          }
        }
        const orig = mat.userData.origAssembly as {
          transparent: boolean
          opacity: number
          depthWrite: boolean
          emissive?: number
        }
        if (role === 'future') {
          if (!mat.transparent || mat.opacity !== 0.12 || mat.depthWrite) {
            mat.transparent = true
            mat.opacity = 0.12
            mat.depthWrite = false
            mat.needsUpdate = true
          }
          if (orig.emissive !== undefined && 'emissive' in mat) {
            ;(mat as T.MeshPhongMaterial).emissive.setHex(0x000000)
          }
        } else {
          const needUpdate =
            mat.transparent !== orig.transparent ||
            mat.opacity !== orig.opacity ||
            mat.depthWrite !== orig.depthWrite
          mat.transparent = orig.transparent
          mat.opacity = orig.opacity
          mat.depthWrite = orig.depthWrite
          if (needUpdate) mat.needsUpdate = true
          if (orig.emissive !== undefined && 'emissive' in mat) {
            ;(mat as T.MeshPhongMaterial).emissive.setHex(role === 'current' ? 0x1b3344 : orig.emissive)
          }
        }
      }
    } else if (child instanceof T.LineSegments || child instanceof T.Line) {
      const mat = child.material
      if (mat instanceof T.LineBasicMaterial) {
        if (mat.userData.origOpacity === undefined) mat.userData.origOpacity = mat.opacity
        const origOp = mat.userData.origOpacity as number
        mat.opacity = role === 'future' ? Math.min(origOp, 0.06) : origOp
      }
    }
  })
}
