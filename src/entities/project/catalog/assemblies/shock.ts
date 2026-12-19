import * as T from 'three'
import { ringGeometryY, cylZ, makeRoundedEarGeo } from './meshPrimitives'
import type { ObjectCatalogEntry, PartMeshSpec } from './contracts'

export const shockCatalogEntry: ObjectCatalogEntry = {
  type: 'shock',
  category: 'object',
  label: 'Амортизатор',
  shortDesc: 'Койловер с витой пружиной и ушами',
  defaultName: 'Амортизатор',
  defaultColor: '#f2543e',
  orientation: {
    front: [0, 0, 1],
    up: [0, 0, 1],
    summary: 'Ось цилиндра по Z (низ −Z, верх +Z), уши крепления вдоль Y (для оси болта по X поверните Z+90°)',
  },
  defaults: {
    length: 320,
    springDiameter: 64,
    wireDiameter: 8,
    coils: 9,
    bodyDiameter: 40,
    rodDiameter: 14,
    eyeDiameter: 26,
    eyeWidth: 24,
    mounts: 0,
  },
  fields: [
    { key: 'length', label: 'Длина по осям', unit: 'мм', min: 100, max: 1200, sliderMin: 150, sliderMax: 650, step: 5 },
    { key: 'springDiameter', label: 'Диаметр пружины', unit: 'мм', min: 20, max: 200, sliderMin: 30, sliderMax: 140, step: 2 },
    { key: 'wireDiameter', label: 'Толщина прутка', unit: 'мм', min: 2, max: 30, sliderMin: 3, sliderMax: 20, step: 0.5 },
    { key: 'coils', label: 'Витков', min: 3, max: 25, integer: true, step: 1 },
    { key: 'bodyDiameter', label: 'Корпус Ø', unit: 'мм', min: 14, max: 150, sliderMin: 16, sliderMax: 90, step: 1 },
    { key: 'rodDiameter', label: 'Шток Ø', unit: 'мм', min: 6, max: 60, sliderMin: 8, sliderMax: 36, step: 1 },
    { key: 'eyeDiameter', label: 'Ухо Ø', unit: 'мм', min: 10, max: 80, sliderMin: 12, sliderMax: 60, step: 1 },
    { key: 'eyeWidth', label: 'Ширина уха', unit: 'мм', min: 8, max: 80, sliderMin: 10, sliderMax: 60, step: 1 },
    {
      key: 'mounts',
      label: 'Кронштейны ушек (0–3)',
      min: 0,
      max: 3,
      integer: true,
      step: 1,
      hint: '0 = только ушки, 1 = верх. П-кронштейн, 2 = нижн. П-кронштейн, 3 = оба П-кронштейна',
    },
  ],
}

export function buildShockParts(p: Record<string, number>, seg: number, fine: boolean): PartMeshSpec[] {
  const parts: PartMeshSpec[] = []
  const hz = p.length / 2
  const bore = Math.max(4, p.eyeDiameter * 0.48)
  parts.push({
    geometry: ringGeometryY(p.eyeDiameter, bore, p.eyeWidth, seg),
    color: '#666e7d',
    position: [0, 0, hz],
  })
  parts.push({
    geometry: ringGeometryY(p.eyeDiameter, bore, p.eyeWidth, seg),
    color: '#666e7d',
    position: [0, 0, -hz],
  })
  // Poly bushings in eyes
  for (const sz of [hz, -hz]) {
    parts.push({
      geometry: ringGeometryY(p.eyeDiameter * 0.72, bore, p.eyeWidth + 4, seg),
      color: '#252932',
      position: [0, 0, sz],
    })
  }

  const bodyLen = Math.max(20, p.length * 0.48)
  const bodyTopZ = hz - p.eyeDiameter * 0.42
  parts.push({
    geometry: cylZ(p.bodyDiameter / 2, p.bodyDiameter / 2, bodyLen, seg),
    color: '#383e49',
    position: [0, 0, bodyTopZ - bodyLen / 2],
  })

  // Piggyback oil reservoir next to top eye
  const resD = Math.max(18, p.bodyDiameter * 0.72)
  const resL = Math.max(36, p.length * 0.24)
  const resOffX = p.springDiameter * 0.52 + resD * 0.45
  const resZ = hz - resL * 0.55
  parts.push({
    geometry: cylZ(resD / 2, resD / 2, resL, seg),
    color: '#262b34',
    position: [resOffX, 0, resZ],
  })
  parts.push({
    geometry: cylZ(resD * 0.42, resD * 0.42, 6, 12),
    color: '#d8aa4c',
    position: [resOffX, 0, resZ + resL / 2 + 3],
  })
  parts.push({
    geometry: new T.BoxGeometry(resOffX, p.bodyDiameter * 0.65, 16),
    color: '#576070',
    position: [resOffX * 0.5, 0, hz - p.eyeDiameter * 0.52],
    showEdges: true,
    edgeAngle: 35,
  })

  const rodLen = Math.max(20, p.length * 0.6)
  const rodBotZ = -hz + p.eyeDiameter * 0.42
  parts.push({
    geometry: cylZ(p.rodDiameter / 2, p.rodDiameter / 2, rodLen, seg),
    color: '#dce2ec',
    position: [0, 0, rodBotZ + rodLen / 2],
  })
  // Rubber bump-stop on damper rod
  parts.push({
    geometry: cylZ(p.rodDiameter * 0.95, p.rodDiameter * 1.1, Math.min(24, rodLen * 0.18), seg),
    color: '#20242c',
    position: [0, 0, bodyTopZ - bodyLen - 14],
  })

  // Spring perches + dual threaded preload lock rings
  const springStart = -hz + Math.max(p.eyeDiameter * 0.9, p.length * 0.14)
  const springEnd = hz - Math.max(p.eyeDiameter * 0.9, p.length * 0.14)
  const perchD = p.springDiameter + p.wireDiameter + 6
  parts.push({
    geometry: cylZ(perchD / 2, perchD / 2, 8, seg),
    color: '#5b6373',
    position: [0, 0, springEnd + 4],
  })
  parts.push({
    geometry: cylZ(perchD / 2, perchD / 2, 7, 8),
    color: '#c9d2e0',
    position: [0, 0, springEnd + 12],
  })
  parts.push({
    geometry: cylZ(perchD / 2, perchD / 2, 8, seg),
    color: '#5b6373',
    position: [0, 0, springStart - 4],
  })

  // 3D Helical coil spring
  const coils = Math.max(3, Math.round(p.coils))
  const helixR = p.springDiameter / 2
  const pts: T.Vector3[] = []
  const steps = coils * (fine ? 18 : 12)
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const a = t * coils * Math.PI * 2
    const z = springStart + (springEnd - springStart) * t
    pts.push(new T.Vector3(helixR * Math.cos(a), helixR * Math.sin(a), z))
  }
  const curve = new T.CatmullRomCurve3(pts)
  parts.push({
    geometry: new T.TubeGeometry(curve, steps, p.wireDiameter / 2, fine ? 12 : 8, false),
    color: 'accent',
  })
  if (p.mounts >= 1) {
    const addEyeClevis = (zEye: number, dirSign: 1 | -1) => {
      const earThick = 5
      const earHalfH = Math.max(12, p.eyeDiameter * 0.58)
      const depth = Math.max(earHalfH + 4, 24)
      const boltR = bore * 0.48
      const earGeo = makeRoundedEarGeo(depth, earHalfH, boltR, earThick, seg)
      earGeo.rotateX(Math.PI / 2)
      earGeo.rotateY(dirSign > 0 ? Math.PI / 2 : -Math.PI / 2)
      const innerGap = p.eyeWidth + 4
      const earOffY = innerGap / 2 + earThick / 2
      for (const sy of [-1, 1]) {
        parts.push({
          geometry: earGeo.clone(),
          color: '#c7d0de',
          position: [0, sy * earOffY, zEye],
          showEdges: true,
          edgeAngle: 35,
        })
      }
      earGeo.dispose()
      parts.push({
        geometry: new T.BoxGeometry(earHalfH * 2, innerGap + earThick * 2, 5),
        color: '#9aa4b5',
        position: [0, 0, zEye + dirSign * (depth + 2.5)],
        showEdges: true,
        edgeAngle: 35,
      })
      const boltLen = innerGap + earThick * 2 + 16
      parts.push({
        geometry: new T.CylinderGeometry(boltR, boltR, boltLen, 12),
        color: '#dde3ed',
        position: [0, 0, zEye],
      })
      parts.push({
        geometry: new T.CylinderGeometry(boltR * 1.9, boltR * 1.9, 7, 6),
        color: '#dde3ed',
        position: [0, -(earOffY + earThick / 2 + 4.5), zEye],
      })
      parts.push({
        geometry: new T.CylinderGeometry(boltR * 1.9, boltR * 1.9, 8, 6),
        color: '#dde3ed',
        position: [0, earOffY + earThick / 2 + 5, zEye],
      })
      parts.push({
        geometry: new T.CylinderGeometry(boltR * 1.45, boltR * 1.45, 2.5, 10),
        color: '#4a78c2',
        position: [0, earOffY + earThick / 2 + 9.5, zEye],
      })
    }
    if (p.mounts === 1 || p.mounts === 3) addEyeClevis(hz, 1)
    if (p.mounts === 2 || p.mounts === 3) addEyeClevis(-hz, -1)
  }
  return parts
}
