import * as T from 'three'
import type { Coord } from '../../model/model'
import { DEG, ringGeometryY, makeRoundedEarGeo } from './meshPrimitives'
import type { ObjectCatalogEntry, PartMeshSpec } from './contracts'

export const pivotBushingCatalogEntry: ObjectCatalogEntry = {
  type: 'pivot_bushing',
  category: 'object',
  label: 'Сайлентблок / шарнир',
  shortDesc: 'Втулка в стальной обойме с П-кронштейном, болтом и ответным креплением',
  defaultName: 'Шарнир',
  defaultColor: '#c7d0de',
  orientation: {
    front: [-1, 0, 0],
    up: [0, 0, 1],
    summary: 'Ось втулки и болта вдоль Y, пятка сварки кронштейна на -X, стальная обойма и ответное крепление на +X (поворот вокруг Y на mateAngle°)',
  },
  defaults: {
    bushingDiameter: 44,
    bushingLength: 62,
    boltDiameter: 12,
    mountStyle: 2,
    mountDepth: 32,
    earThickness: 5.5,
    sleeveWall: 4,
    mateStyle: 1,
    mateHeight: 64,
    mateWidth: 50,
    mateThickness: 8,
    mateOffset: 0,
    mateAngle: 0,
  },
  fields: [
    {
      key: 'bushingDiameter',
      label: 'Диаметр втулки Ø',
      unit: 'мм',
      min: 20,
      max: 90,
      sliderMin: 24,
      sliderMax: 72,
      step: 2,
      hint: 'Наружный Ø обоймы сайлентблока',
    },
    {
      key: 'bushingLength',
      label: 'Длина втулки',
      unit: 'мм',
      min: 24,
      max: 140,
      sliderMin: 30,
      sliderMax: 100,
      step: 2,
      hint: 'Длина резинометаллической втулки вдоль оси Y',
    },
    {
      key: 'boltDiameter',
      label: 'Болт Ø',
      unit: 'мм',
      min: 6,
      max: 24,
      sliderMin: 8,
      sliderMax: 20,
      step: 1,
      hint: 'Диаметр осевого болта (M8–M20)',
    },
    {
      key: 'mountStyle',
      label: 'Крепление к раме (0/1/2)',
      min: 0,
      max: 2,
      integer: true,
      step: 1,
      hint: '0 = только сайлентблок, 1 = уши с болтом, 2 = П-кронштейн с площадкой сварки',
    },
    {
      key: 'mountDepth',
      label: 'Вылет кронштейна',
      unit: 'мм',
      min: 16,
      max: 100,
      sliderMin: 20,
      sliderMax: 70,
      step: 2,
      hint: 'Глубина проушин от оси болта до площадки сварки (-X)',
    },
    { key: 'earThickness', label: 'Толщина уха', unit: 'мм', min: 3, max: 16, sliderMin: 3, sliderMax: 12, step: 0.5 },
    {
      key: 'sleeveWall',
      label: 'Стенка цилиндра',
      unit: 'мм',
      min: 2,
      max: 14,
      sliderMin: 2,
      sliderMax: 10,
      step: 0.5,
      hint: 'Толщина стенки металлического цилиндра (обоймы) вокруг втулки',
    },
    {
      key: 'mateStyle',
      label: 'Ответное крепление (0/1/2)',
      min: 0,
      max: 2,
      integer: true,
      step: 1,
      hint: '0 = нет, 1 = вертикальное крепление, 2 = горизонтальная пластина',
    },
    {
      key: 'mateHeight',
      label: 'Высота крепления',
      unit: 'мм',
      min: 20,
      max: 220,
      sliderMin: 24,
      sliderMax: 140,
      step: 2,
      hint: 'Высота вертикального крепления (или вылет горизонтальной пластины)',
    },
    {
      key: 'mateWidth',
      label: 'Ширина крепления',
      unit: 'мм',
      min: 10,
      max: 200,
      sliderMin: 16,
      sliderMax: 140,
      step: 2,
      hint: 'Ширина ответного крепления вдоль оси Y',
    },
    {
      key: 'mateThickness',
      label: 'Толщина крепления',
      unit: 'мм',
      min: 2,
      max: 30,
      sliderMin: 3,
      sliderMax: 20,
      step: 0.5,
      hint: 'Толщина металла ответного крепления',
    },
    {
      key: 'mateOffset',
      label: 'Вылет крепления',
      unit: 'мм',
      min: 0,
      max: 150,
      sliderMin: 0,
      sliderMax: 100,
      step: 2,
      hint: 'Отступ вертикального крепления от цилиндра (при > 0 добавляются косынки)',
    },
    {
      key: 'mateAngle',
      label: 'Угол крепления',
      unit: '°',
      min: -180,
      max: 180,
      sliderMin: -180,
      sliderMax: 180,
      step: 1,
      hint: 'Поворот ответного крепления вокруг оси шарнира Y (0° = +X, +90° = вверх +Z, −90° = вниз −Z)',
    },
  ],
}

export function pivotBushingMetrics(
  bushingDiameter: number,
  bushingLength: number,
  mountDepth: number,
  earThickness = 5.5,
  boltDiameter?: number,
  sleeveWall = 0,
) {
  const bushR = bushingDiameter / 2
  const wall = Math.max(0, sleeveWall)
  const housingR = bushR + wall
  const flangeR =
    wall > 0
      ? Math.max(bushR * 0.92, Math.min(bushR + Math.min(3.5, Math.max(2, bushR * 0.14)), housingR - 0.8))
      : bushR + Math.min(5, Math.max(2.5, bushR * 0.22))
  const flangeThick = Math.min(5.5, Math.max(3, bushingLength * 0.09))
  const outerSleeveLen = Math.max(8, bushingLength - flangeThick * 2)
  const boltR = boltDiameter ? boltDiameter / 2 : Math.max(4, Math.max(7, bushR * 0.36) * 0.68)
  const sleeveR = Math.min(bushR * 0.78, Math.max(boltR + 2.5, bushR * 0.36))
  const innerSpan = bushingLength + 10
  const earThick = earThickness
  const earHalfH = bushR * 1.05
  const earDepth = Math.max(housingR + 4, flangeR + 4, earHalfH + 4, mountDepth)
  const plateThick = Math.max(6, earThick + 1.5)
  const earOffY = innerSpan / 2 + earThick / 2
  return {
    bushR,
    sleeveWall: wall,
    housingR,
    flangeR,
    flangeThick,
    outerSleeveLen,
    boltR,
    sleeveR,
    innerSpan,
    earThick,
    earHalfH,
    earDepth,
    plateThick,
    earOffY,
  }
}

export function pivotBushingMateMetrics(
  m: ReturnType<typeof pivotBushingMetrics>,
  mateStyle: number,
  opts: { height: number; width: number; thickness: number; offset: number },
) {
  const height = Math.max(20, opts.height)
  const widthY = Math.max(10, opts.width)
  const thick = Math.max(2, opts.thickness)
  const offset = Math.max(0, opts.offset)
  if (mateStyle === 1) {
    const hasRibs = offset > 0.5
    const embed = Math.min(2.2, m.sleeveWall > 0 ? m.sleeveWall * 0.5 : 1.8, thick * 0.35)
    const padInnerX = hasRibs ? m.housingR + offset : m.housingR - embed
    const endX = padInnerX + thick
    const padMidX = padInnerX + thick * 0.5
    const ribSpanY = Math.min(widthY, Math.max(8, m.outerSleeveLen - 1))
    const ribThick = Math.min(m.earThick, ribSpanY * 0.35)
    const ribOffY = ribSpanY * 0.5 - ribThick * 0.5
    const ribStartX = m.housingR * 0.55
    const ribEndX = padInnerX + Math.min(1, thick * 0.25)
    const ribLenX = hasRibs ? Math.max(2, ribEndX - ribStartX) : 0
    const ribMidX = hasRibs ? (ribStartX + ribEndX) * 0.5 : 0
    const ribHeightZ = Math.min(height, m.housingR * 1.5)
    const startX = hasRibs ? ribStartX : padInnerX
    const halfH = height * 0.5
    return {
      widthY,
      thick,
      height,
      startX,
      endX,
      lenX: endX - startX,
      midX: (startX + endX) * 0.5,
      halfH,
      hasRibs,
      padInnerX,
      padMidX,
      ribThick,
      ribOffY,
      ribLenX,
      ribMidX,
      ribHeightZ,
    }
  }
  const startX = m.housingR * 0.55
  const endX = m.housingR + height + offset
  const lenX = endX - startX
  const midX = (startX + endX) * 0.5
  const halfH = thick * 0.5
  return {
    widthY,
    thick,
    height,
    startX,
    endX,
    lenX,
    midX,
    halfH,
    hasRibs: false,
    padInnerX: startX,
    padMidX: midX,
    ribThick: 0,
    ribOffY: 0,
    ribLenX: 0,
    ribMidX: 0,
    ribHeightZ: 0,
  }
}

type PivotBushingOpts = {
  center: Coord
  bushingDiameter: number
  bushingLength: number
  mountStyle: number
  mountDepth: number
  earThickness?: number
  boltDiameter?: number
  sleeveWall?: number
  mateStyle?: number
  mateHeight?: number
  mateWidth?: number
  mateThickness?: number
  mateOffset?: number
  mateAngle?: number
  useAccent?: boolean
  seg: number
}

export function appendPivotBushingParts(parts: PartMeshSpec[], opts: PivotBushingOpts) {
  const [cx, cy, cz] = opts.center
  const m = pivotBushingMetrics(
    opts.bushingDiameter,
    opts.bushingLength,
    opts.mountDepth,
    opts.earThickness ?? 5.5,
    opts.boltDiameter,
    opts.sleeveWall ?? 0,
  )
  // Outer steel housing cylinder around the silentblock
  if (m.sleeveWall > 0) {
    parts.push({
      geometry: ringGeometryY(m.housingR * 2, m.bushR * 2, m.outerSleeveLen, opts.seg),
      color: '#9aa6ba',
      position: [cx, cy, cz],
      showEdges: true,
      edgeAngle: 35,
    })
    // Rubber silentblock core + end flanges
    parts.push({
      geometry: new T.CylinderGeometry(m.bushR, m.bushR, opts.bushingLength, opts.seg),
      color: '#1c1f26',
      position: [cx, cy, cz],
    })
  } else {
    parts.push({
      geometry: new T.CylinderGeometry(m.bushR, m.bushR, m.outerSleeveLen, opts.seg),
      color: opts.useAccent && opts.mountStyle === 0 ? 'accent' : '#454e5e',
      position: [cx, cy, cz],
      showEdges: true,
      edgeAngle: 35,
    })
    // Rubber silentblock core + end flanges
    parts.push({
      geometry: new T.CylinderGeometry(m.bushR * 0.86, m.bushR * 0.86, opts.bushingLength, opts.seg),
      color: '#1c1f26',
      position: [cx, cy, cz],
    })
  }
  for (const side of [-1, 1]) {
    parts.push({
      geometry: new T.CylinderGeometry(m.flangeR, m.flangeR, m.flangeThick, opts.seg),
      color: '#1c1f26',
      position: [cx, cy + side * (opts.bushingLength / 2 - m.flangeThick / 2), cz],
    })
  }
  // Inner steel crush sleeve protruding past rubber flanges
  parts.push({
    geometry: new T.CylinderGeometry(m.sleeveR, m.sleeveR, m.innerSpan, opts.seg),
    color: '#b7c0cf',
    position: [cx, cy, cz],
  })
  if (opts.mountStyle >= 1) {
    const earGeo = makeRoundedEarGeo(m.earDepth, m.earHalfH, m.boltR, m.earThick, opts.seg)
    earGeo.rotateX(Math.PI / 2)
    for (const side of [-1, 1]) {
      parts.push({
        geometry: earGeo.clone(),
        color: opts.useAccent ? 'accent' : '#c7d0de',
        position: [cx, cy + side * m.earOffY, cz],
        showEdges: true,
        edgeAngle: 35,
      })
    }
    earGeo.dispose()
    if (opts.mountStyle >= 2) {
      parts.push({
        geometry: new T.BoxGeometry(m.plateThick, m.innerSpan + m.earThick * 2, m.earHalfH * 2),
        color: '#9aa4b5',
        position: [cx - (m.earDepth + m.plateThick / 2), cy, cz],
        showEdges: true,
        edgeAngle: 35,
      })
    }
    const boltLen = m.innerSpan + m.earThick * 2 + 20
    parts.push({
      geometry: new T.CylinderGeometry(m.boltR, m.boltR, boltLen, 14),
      color: '#dde3ed',
      position: [cx, cy, cz],
    })
    for (const side of [-1, 1]) {
      parts.push({
        geometry: new T.CylinderGeometry(m.boltR * 1.85, m.boltR * 1.85, 2.5, 16),
        color: '#b7c0cf',
        position: [cx, cy + side * (m.earOffY + m.earThick / 2 + 1.5), cz],
      })
    }
    parts.push({
      geometry: new T.CylinderGeometry(m.boltR * 1.9, m.boltR * 1.9, 8.5, 6),
      color: '#dde3ed',
      position: [cx, cy - (m.earOffY + m.earThick / 2 + 7), cz],
    })
    parts.push({
      geometry: new T.CylinderGeometry(m.boltR * 1.9, m.boltR * 1.9, 9.5, 6),
      color: '#dde3ed',
      position: [cx, cy + (m.earOffY + m.earThick / 2 + 7.5), cz],
    })
    parts.push({
      geometry: new T.CylinderGeometry(m.boltR * 1.5, m.boltR * 1.5, 3, 12),
      color: '#4a78c2',
      position: [cx, cy + (m.earOffY + m.earThick / 2 + 13), cz],
    })
  }
  const mateStyle = opts.mateStyle ?? 0
  if (mateStyle >= 1) {
    const mm = pivotBushingMateMetrics(m, mateStyle, {
      height: opts.mateHeight ?? 64,
      width: opts.mateWidth ?? 50,
      thickness: opts.mateThickness ?? 8,
      offset: opts.mateOffset ?? 0,
    })
    const mateAngle = opts.mateAngle ?? 0
    const rad = mateAngle * DEG
    const ca = Math.cos(rad)
    const sa = Math.sin(rad)
    if (mateStyle === 1) {
      if (mm.hasRibs) {
        for (const side of [-1, 1]) {
          parts.push({
            geometry: new T.BoxGeometry(mm.ribLenX, mm.ribThick, mm.ribHeightZ),
            color: '#9aa6ba',
            position: [cx + mm.ribMidX * ca, cy + side * mm.ribOffY, cz + mm.ribMidX * sa],
            rotation: [0, -mateAngle, 0],
            showEdges: true,
            edgeAngle: 35,
          })
        }
      }
      parts.push({
        geometry: new T.BoxGeometry(mm.thick, mm.widthY, mm.height),
        color: opts.useAccent ? 'accent' : '#c7d0de',
        position: [cx + mm.padMidX * ca, cy, cz + mm.padMidX * sa],
        rotation: [0, -mateAngle, 0],
        showEdges: true,
        edgeAngle: 35,
      })
    } else {
      parts.push({
        geometry: new T.BoxGeometry(mm.lenX, mm.widthY, mm.thick),
        color: opts.useAccent ? 'accent' : '#c7d0de',
        position: [cx + mm.midX * ca, cy, cz + mm.midX * sa],
        rotation: [0, -mateAngle, 0],
        showEdges: true,
        edgeAngle: 35,
      })
    }
  }
}

export function buildPivotBushingParts(p: Record<string, number>, seg: number): PartMeshSpec[] {
  const parts: PartMeshSpec[] = []
  appendPivotBushingParts(parts, {
    center: [0, 0, 0],
    bushingDiameter: p.bushingDiameter,
    bushingLength: p.bushingLength,
    mountStyle: p.mountStyle,
    mountDepth: p.mountDepth,
    earThickness: p.earThickness,
    boltDiameter: p.boltDiameter,
    sleeveWall: p.sleeveWall,
    mateStyle: p.mateStyle,
    mateHeight: p.mateHeight,
    mateWidth: p.mateWidth,
    mateThickness: p.mateThickness,
    mateOffset: p.mateOffset,
    mateAngle: p.mateAngle,
    useAccent: true,
    seg,
  })
  return parts
}
