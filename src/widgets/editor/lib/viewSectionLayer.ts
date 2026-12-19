import * as T from 'three'
import { vec, type Part, type SceneObject } from '@/entities/project'
import { release } from '@/entities/project/geometry'
import {
  buildSectionContours,
  computeModelBounds,
  computeSectionPlane,
  type SectionConfig,
} from '@/features/inspect-project'
import { dot, line } from './viewPrimitives'

export type SectionHandle = { origin: T.Vector3; tip: T.Vector3; normal: T.Vector3 }

/** Applies model materials and rebuilds the two section overlays before View renders. */
export class ViewSectionLayer {
  readonly sectionVisual = new T.Group()
  readonly sectionContours = new T.Group()

  update(
    model: T.Group,
    parts: Part[],
    objects: SceneObject[],
    sec?: SectionConfig,
  ): SectionHandle | undefined {
    release(this.sectionVisual)
    release(this.sectionContours)
    let handle: SectionHandle | undefined
    const active = Boolean(sec?.enabled)
    const sp = sec && active ? computeSectionPlane(sec) : null
    const clipPlanes = sp ? [sp.plane] : null

    const setMatClip = (mat: T.Material) => {
      if (active) {
        if (mat.userData.origSide === undefined) mat.userData.origSide = mat.side
        mat.clippingPlanes = clipPlanes
        mat.clipShadows = true
        mat.side = T.DoubleSide
      } else {
        mat.clippingPlanes = null
        if (mat.userData.origSide !== undefined) mat.side = mat.userData.origSide
      }
      mat.needsUpdate = true
    }

    model.traverse((child) => {
      if (child instanceof T.Mesh) {
        if (Array.isArray(child.material)) child.material.forEach(setMatClip)
        else if (child.material) setMatClip(child.material)
      }
    })

    if (active && sec && sp) {
      if (sec.showPlane) {
        const bounds = computeModelBounds(parts, objects)
        const cVec = vec(bounds.center)
        const planeCenter = cVec.clone().addScaledVector(sp.normal, -sp.normal.dot(cVec) + sec.offset)
        const halfSpan = Math.max(bounds.size[0], bounds.size[1], bounds.size[2]) * 0.62
        const c0 = planeCenter.clone().addScaledVector(sp.u, -halfSpan).addScaledVector(sp.v, -halfSpan)
        const c1 = planeCenter.clone().addScaledVector(sp.u, halfSpan).addScaledVector(sp.v, -halfSpan)
        const c2 = planeCenter.clone().addScaledVector(sp.u, halfSpan).addScaledVector(sp.v, halfSpan)
        const c3 = planeCenter.clone().addScaledVector(sp.u, -halfSpan).addScaledVector(sp.v, halfSpan)
        const quadGeo = new T.BufferGeometry().setFromPoints([c0, c1, c2, c0, c2, c3])
        const quadMat = new T.MeshBasicMaterial({
          color: '#9fb4c7',
          transparent: true,
          opacity: 0.11,
          side: T.DoubleSide,
          depthWrite: false,
        })
        const quad = new T.Mesh(quadGeo, quadMat)
        quad.renderOrder = 12
        const border = new T.LineLoop(
          new T.BufferGeometry().setFromPoints([c0, c1, c2, c3]),
          new T.LineBasicMaterial({ color: '#c8d6e5', transparent: true, opacity: 0.55 }),
        )
        border.renderOrder = 13
        const arrowLen = Math.max(130, halfSpan * 0.22)
        const tip = planeCenter.clone().addScaledVector(sp.normal, arrowLen)
        const arrowLine = line([planeCenter, tip], '#59efb4', true)
        arrowLine.renderOrder = 16
        this.sectionVisual.add(quad, border, arrowLine)
        dot(planeCenter, this.sectionVisual, '#ffffff', -1)
        dot(tip, this.sectionVisual, '#59efb4', -1)
        handle = { origin: planeCenter, tip, normal: sp.normal }
      }
      if (sec.showContours) {
        const contours = buildSectionContours(model, sp.plane, sp.clipNormal)
        if (contours) this.sectionContours.add(contours)
      }
    }

    return handle
  }
}
