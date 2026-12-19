import * as T from 'three'
import { partLength, segments, sideAxes, startTangent, vec, type Part, type SceneObject } from '../model/model'
import { member } from '../geometry/mesh'
import {
  buildSceneObjectMesh,
  getCatalogEntry,
  normalizeObjectParams,
  sliderBounds,
  validateObjectParams,
} from '../catalog/sceneObjects'

export type PartHoverParam = 'w' | 'h' | 't' | 'roll' | 'diameter'

type MeshSnapshot = {
  mesh: T.Mesh
  box: T.Box3
  center: T.Vector3
  size: T.Vector3
  vertCount: number
  quat: T.Quaternion
  localMatrix: T.Matrix4
}

function disposeMeshResources(mesh: T.Object3D) {
  mesh.traverse((node) => {
    const obj = node as T.Mesh & T.LineSegments
    if (obj.geometry) obj.geometry.dispose()
    const mat = obj.material
    if (Array.isArray(mat)) mat.forEach((m) => m.dispose())
    else if (mat) mat.dispose()
  })
}

function snapshotMeshes(group: T.Group): MeshSnapshot[] {
  const list: MeshSnapshot[] = []
  const savedPos = group.position.clone()
  const savedQuat = group.quaternion.clone()
  group.position.set(0, 0, 0)
  group.quaternion.identity()
  group.updateMatrixWorld(true)
  group.traverse((child) => {
    if (!(child instanceof T.Mesh)) return
    const geom = child.geometry
    if (!geom.boundingBox) geom.computeBoundingBox()
    const box = (geom.boundingBox ? geom.boundingBox.clone() : new T.Box3()).applyMatrix4(child.matrixWorld)
    const center = box.getCenter(new T.Vector3())
    const size = box.getSize(new T.Vector3())
    const posAttr = geom.getAttribute('position')
    const quat = new T.Quaternion()
    child.getWorldQuaternion(quat)
    list.push({
      mesh: child,
      box,
      center,
      size,
      vertCount: posAttr ? posAttr.count : 0,
      quat,
      localMatrix: child.matrixWorld.clone(),
    })
  })
  group.position.copy(savedPos)
  group.quaternion.copy(savedQuat)
  group.updateMatrixWorld(true)
  return list
}

function sameSnapshot(a: MeshSnapshot, b: MeshSnapshot, tol = 0.05): boolean {
  if (a.vertCount !== b.vertCount) return false
  if (a.center.distanceTo(b.center) > tol) return false
  if (Math.abs(a.size.x - b.size.x) > tol || Math.abs(a.size.y - b.size.y) > tol || Math.abs(a.size.z - b.size.z) > tol) {
    return false
  }
  return Math.abs(a.quat.dot(b.quat)) > 1 - 1e-4
}

function addHighlightMesh(
  target: T.Group,
  src: T.Mesh,
  color: string,
  opacity: number,
  edgeOpacity: number,
  order: number,
  localMatrix?: T.Matrix4,
) {
  const overlay = new T.Mesh(
    src.geometry,
    new T.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthTest: false,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  )
  const pos = new T.Vector3()
  const quat = new T.Quaternion()
  const scl = new T.Vector3()
  ;(localMatrix ?? src.matrixWorld).decompose(pos, quat, scl)
  overlay.position.copy(pos)
  overlay.quaternion.copy(quat)
  overlay.scale.copy(scl)
  overlay.renderOrder = order

  const edges = new T.LineSegments(
    new T.EdgesGeometry(src.geometry, 35),
    new T.LineBasicMaterial({
      color,
      transparent: true,
      opacity: edgeOpacity,
      depthTest: false,
      depthWrite: false,
    }),
  )
  edges.renderOrder = order + 1
  overlay.add(edges)
  target.add(overlay)
}

function addArrow(target: T.Group, from: T.Vector3, to: T.Vector3, color: string, scaleLen?: number) {
  const dir = to.clone().sub(from)
  const dist = dir.length()
  if (dist < 0.2) return
  dir.normalize()
  const len = scaleLen ?? Math.max(24, Math.min(80, dist * 1.6))
  const tip = from.clone().addScaledVector(dir, len)
  const headLen = Math.min(12, len * 0.35)
  const shaftEnd = tip.clone().addScaledVector(dir, -headLen)

  const line = new T.Line(
    new T.BufferGeometry().setFromPoints([from, shaftEnd]),
    new T.LineBasicMaterial({ color, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false }),
  )
  line.renderOrder = 23

  const cone = new T.Mesh(
    new T.ConeGeometry(Math.max(3.2, headLen * 0.36), headLen, 10),
    new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false }),
  )
  cone.position.copy(shaftEnd).addScaledVector(dir, headLen * 0.5)
  cone.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir)
  cone.renderOrder = 24

  target.add(line, cone)
}

function pickAlternateParams(obj: SceneObject, paramKey: string): Record<string, number> | null {
  const entry = getCatalogEntry(obj.type, obj.customId)
  const field = entry.fields.find((f) => f.key === paramKey)
  if (!field) return null

  const cur = obj.params[paramKey] ?? entry.defaults[paramKey] ?? 0
  const b = sliderBounds(obj.type, field, obj.params)
  const candidates: number[] = []

  if (field.integer) {
    if (cur + 1 <= b.max) candidates.push(cur + 1)
    if (cur - 1 >= b.min) candidates.push(cur - 1)
  } else if (Math.abs(cur) < 1e-6) {
    const def = entry.defaults[paramKey] ?? 0
    if (def > 0 && def <= b.max) candidates.push(def)
    if (b.min < 0 && b.max > 0) {
      const span = Math.max(1, b.max - b.min)
      const delta = Math.max(field.step ?? 1, span * 0.12)
      if (delta <= b.max) candidates.push(delta)
      if (-delta >= b.min) candidates.push(-delta)
    }
    const mid = Math.round((b.min + b.max) * 0.45)
    const fallback = Math.min(b.max, Math.max(b.min, mid || (field.step ?? 10)))
    if (fallback > 0) candidates.push(fallback)
    if (b.max > 0) candidates.push(Math.min(b.max, Math.max(b.min, field.step ?? 10)))
  } else {
    const span = Math.max(1, b.max - b.min)
    const delta = Math.max(field.step ?? 1, span * 0.12)
    if (cur + delta <= b.max) candidates.push(cur + delta)
    if (cur - delta >= b.min) candidates.push(cur - delta)
    if (cur + (field.step ?? 1) <= b.max) candidates.push(cur + (field.step ?? 1))
    if (cur - (field.step ?? 1) >= b.min) candidates.push(cur - (field.step ?? 1))
  }

  for (const val of candidates) {
    if (Math.abs(val - cur) < 1e-6) continue
    const next = normalizeObjectParams(obj.type, { ...obj.params, [paramKey]: val }, obj.customId)
    if (!validateObjectParams(obj.type, next, obj.customId)) return next
  }
  return null
}

/**
 * Builds a lightweight Three.js overlay highlighting which sub-parts of a SceneObject
 * move, grow, or appear when `paramKey` changes, plus directional arrows.
 */
export function buildParamHoverGuide(
  obj: SceneObject,
  paramKey: string,
  existingParts?: Part[],
): { group: T.Group; label: string; worldFocus: T.Vector3 } | null {
  const entry = getCatalogEntry(obj.type, obj.customId)
  const field = entry.fields.find((f) => f.key === paramKey)
  if (!field) return null

  const altParams = pickAlternateParams(obj, paramKey)
  if (!altParams) return null

  const baseGroup = buildSceneObjectMesh(obj, false, { fine: false }, existingParts)
  const altGroup = buildSceneObjectMesh({ ...obj, params: altParams }, false, { fine: false }, existingParts)

  const guide = new T.Group()
  guide.position.copy(baseGroup.position)
  guide.quaternion.copy(baseGroup.quaternion)

  const baseSnaps = snapshotMeshes(baseGroup)
  const altSnaps = snapshotMeshes(altGroup)

  const focusSum = new T.Vector3()
  let focusCount = 0
  const usedGeoms = new Set<T.BufferGeometry>()
  const arrowDirs: { from: T.Vector3; to: T.Vector3 }[] = []

  if (baseSnaps.length === altSnaps.length) {
    for (let i = 0; i < baseSnaps.length; i++) {
      const a = baseSnaps[i]
      const b = altSnaps[i]
      if (sameSnapshot(a, b)) continue
      addHighlightMesh(guide, a.mesh, '#63ecff', 0.32, 0.9, 20, a.localMatrix)
      addHighlightMesh(guide, b.mesh, '#ffca28', 0.16, 0.65, 18, b.localMatrix)
      usedGeoms.add(a.mesh.geometry)
      usedGeoms.add(b.mesh.geometry)
      focusSum.add(a.center)
      focusCount++
      if (a.center.distanceTo(b.center) > 0.5) {
        arrowDirs.push({ from: a.center, to: b.center })
      }
    }
  } else {
    const matchedAlt = new Set<number>()
    for (let i = 0; i < baseSnaps.length; i++) {
      const a = baseSnaps[i]
      const j = altSnaps.findIndex((b, idx) => !matchedAlt.has(idx) && sameSnapshot(a, b))
      if (j >= 0) matchedAlt.add(j)
      else {
        addHighlightMesh(guide, a.mesh, '#63ecff', 0.32, 0.9, 20, a.localMatrix)
        usedGeoms.add(a.mesh.geometry)
        focusSum.add(a.center)
        focusCount++
      }
    }
    for (let j = 0; j < altSnaps.length; j++) {
      if (matchedAlt.has(j)) continue
      const b = altSnaps[j]
      addHighlightMesh(guide, b.mesh, '#63ecff', 0.34, 0.92, 20, b.localMatrix)
      usedGeoms.add(b.mesh.geometry)
      focusSum.add(b.center)
      focusCount++
    }
  }

  for (const { from, to } of arrowDirs.slice(0, 6)) {
    addArrow(guide, from, to, '#ffca28')
  }

  // Dispose unused geometries and all source materials
  for (const snap of [...baseSnaps, ...altSnaps]) {
    if (!usedGeoms.has(snap.mesh.geometry)) snap.mesh.geometry.dispose()
    const mat = snap.mesh.material
    if (Array.isArray(mat)) mat.forEach((m) => m.dispose())
    else mat.dispose()
    for (const c of snap.mesh.children) disposeMeshResources(c)
  }

  if (!guide.children.length) return null
  const localFocus = focusCount > 0 ? focusSum.divideScalar(focusCount) : new T.Vector3()
  const worldFocus = localFocus.clone().applyQuaternion(guide.quaternion).add(guide.position)
  return { group: guide, label: field.label, worldFocus }
}

export function buildPartParamHoverGuide(
  parts: Part[],
  paramKey: PartHoverParam,
): { group: T.Group; label: string; worldFocus: T.Vector3 } | null {
  if (!parts.length) return null
  const guide = new T.Group()
  const focusSum = new T.Vector3()

  for (const p of parts) {
    const m = member(p, false)
    addHighlightMesh(guide, m, '#63ecff', 0.24, 0.85, 20)
    const mat = m.material
    if (Array.isArray(mat)) mat.forEach((item) => item.dispose())
    else mat.dispose()

    const spans = segments(p)
    const midSpan = spans[Math.floor(spans.length / 2)] ?? spans[0]
    const midPt = vec(midSpan[0]).lerp(vec(midSpan[midSpan.length - 1]), 0.5)
    focusSum.add(midPt)

    const tangent = startTangent(p)
    const { u, v } = sideAxes(p, tangent)
    const len = Math.max(24, Math.min(partLength(p) * 0.25, Math.max(p.w, p.h) * 1.4))

    if (paramKey === 'w' || paramKey === 'diameter') {
      addArrow(guide, midPt, midPt.clone().addScaledVector(u, p.w * 0.5), '#ffca28', len)
      addArrow(guide, midPt, midPt.clone().addScaledVector(u, -p.w * 0.5), '#ffca28', len)
    } else if (paramKey === 'h') {
      addArrow(guide, midPt, midPt.clone().addScaledVector(v, p.h * 0.5), '#ffca28', len)
      addArrow(guide, midPt, midPt.clone().addScaledVector(v, -p.h * 0.5), '#ffca28', len)
    } else if (paramKey === 'roll') {
      addArrow(guide, midPt, midPt.clone().addScaledVector(u, p.w * 0.5), '#61cf94', len)
      addArrow(guide, midPt, midPt.clone().addScaledVector(v, p.h * 0.5), '#73aaff', len)
    }
  }

  const labelMap: Record<PartHoverParam, string> = {
    w: parts[0]?.round ? 'Диаметр' : 'Длина стороны',
    h: 'Высота профиля',
    t: 'Толщина стенки',
    roll: 'Поворот профиля',
    diameter: 'Диаметр магистрали',
  }
  return {
    group: guide,
    label: labelMap[paramKey],
    worldFocus: focusSum.divideScalar(parts.length),
  }
}
