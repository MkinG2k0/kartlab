import * as T from 'three'
import type { Coord } from '../../model/model'
import { appendPivotBushingParts, pivotBushingMetrics } from './pivotBushing'
import type { ObjectCatalogEntry, PartMeshSpec } from './contracts'

export const rearSwingarmCatalogEntry: ObjectCatalogEntry = {
  type: 'rear_swingarm',
  category: 'object',
  label: 'Задний маятник',
  shortDesc: 'Независимая задняя подвеска на втулках к раме',
  defaultName: 'Задний маятник',
  defaultColor: '#ffbe18',
  orientation: {
    front: [-1, 0, 0],
    up: [0, 0, 1],
    summary: 'Шарнирные втулки к раме в X=0, Y=±(pivotSpan/2 − bushingInset), усилитель и уши амортов на +shockOffset, подшипники оси снизу балок на +axleOffset (-bearingDrop по Z), задняя замыкающая балка в +length',
  },
  defaults: {
    length: 520,
    pivotSpan: 420,
    bushingInset: 0,
    rearWidth: 460,
    tubeSize: 30,
    dropZ: 0,
    bushingDiameter: 44,
    bushingLength: 62,
    shockOffset: 170,
    extraCrossOffset: 0,
    axleOffset: 380,
    bearingDrop: 46,
    bearingDiameter: 52,
    rearClose: 1,
    trussStyle: 0,
    frameMounts: 2,
    mountDepth: 32,
  },
  fields: [
    {
      key: 'length',
      label: 'Длина маятника X',
      unit: 'мм',
      min: 220,
      max: 900,
      sliderMin: 280,
      sliderMax: 760,
      step: 10,
      hint: 'Общая длина маятника от оси шарнира до задней замыкающей балки',
    },
    {
      key: 'pivotSpan',
      label: 'Исходная база втулок Y',
      unit: 'мм',
      min: 180,
      max: 900,
      sliderMin: 220,
      sliderMax: 760,
      step: 10,
      hint: 'Расстояние между центрами втулок при нулевом смещении',
    },
    {
      key: 'bushingInset',
      label: 'Смещение втулок к центру Y',
      unit: 'мм',
      min: 0,
      max: 450,
      step: 1,
      hint: 'Сдвиг каждой втулки и её крепления к центру маятника. 20 мм с каждой стороны уменьшает расстояние между втулками на 40 мм.',
    },
    { key: 'rearWidth', label: 'Ширина под ось Y', unit: 'мм', min: 180, max: 1000, sliderMin: 220, sliderMax: 820, step: 10 },
    { key: 'tubeSize', label: 'Профиль рычага', unit: 'мм', min: 18, max: 55, sliderMin: 20, sliderMax: 45, step: 2 },
    {
      key: 'dropZ',
      label: 'Смещение балок по Z',
      unit: 'мм',
      min: -200,
      max: 200,
      sliderMin: -140,
      sliderMax: 140,
      step: 5,
      hint: 'Угол/понижение продольных балок от шарнира к задней части',
    },
    {
      key: 'bushingDiameter',
      label: 'Диаметр втулки Ø',
      unit: 'мм',
      min: 24,
      max: 72,
      sliderMin: 28,
      sliderMax: 64,
      step: 2,
      hint: 'Наружный Ø резинометаллической втулки (сайлентблока)',
    },
    { key: 'bushingLength', label: 'Длина втулки', unit: 'мм', min: 34, max: 110, sliderMin: 40, sliderMax: 90, step: 2 },
    {
      key: 'shockOffset',
      label: 'Ухо аморта / усилитель X',
      unit: 'мм',
      min: 0,
      max: 750,
      sliderMin: 0,
      sliderMax: 550,
      step: 10,
      hint: '0 = без ушей, >0 = отступ ушей амортизатора и поперечного усилителя от шарнира',
    },
    {
      key: 'extraCrossOffset',
      label: 'Доп. поперечина X',
      unit: 'мм',
      min: 0,
      max: 860,
      sliderMin: 0,
      sliderMax: 720,
      step: 10,
      hint: '0 = без доп. балки, >0 = отступ дополнительной поперечной балки от шарнира',
    },
    {
      key: 'axleOffset',
      label: 'Положение оси (подшипники) X',
      unit: 'мм',
      min: 140,
      max: 880,
      sliderMin: 180,
      sliderMax: 700,
      step: 10,
      hint: 'Отступ подшипников задней оси от шарнира (меньше длины = ось защищена задней балкой)',
    },
    {
      key: 'bearingDrop',
      label: 'Опускание подшипника Z',
      unit: 'мм',
      min: 0,
      max: 140,
      sliderMin: 0,
      sliderMax: 100,
      step: 2,
      hint: '0 = вровень с балкой, >0 = подшипник снизу балки на кронштейне',
    },
    {
      key: 'bearingDiameter',
      label: 'Диаметр подшипника Ø',
      unit: 'мм',
      min: 30,
      max: 90,
      sliderMin: 36,
      sliderMax: 76,
      step: 2,
      hint: 'Наружный Ø корпуса фланцевого подшипника задней оси',
    },
    {
      key: 'rearClose',
      label: 'Задняя балка (0/1/2)',
      min: 0,
      max: 2,
      integer: true,
      step: 1,
      hint: '0 = открытые концы, 1 = прямая замыкающая балка, 2 = скошенный защитный бампер',
    },
    {
      key: 'trussStyle',
      label: 'Тип фермы (0/1)',
      min: 0,
      max: 1,
      integer: true,
      step: 1,
      hint: '0 = плоская замкнутая рама, 1 = усиленная ферма с нижней раскосиной',
    },
    {
      key: 'frameMounts',
      label: 'Крепления к раме (0/1/2)',
      min: 0,
      max: 2,
      integer: true,
      step: 1,
      hint: '0 = без креплений, 1 = приварные уши с болтами, 2 = П-кронштейны с площадками сварки',
    },
    {
      key: 'mountDepth',
      label: 'Вылет креплений к раме',
      unit: 'мм',
      min: 18,
      max: 90,
      sliderMin: 20,
      sliderMax: 70,
      step: 2,
      hint: 'Глубина приварных кронштейнов в сторону поперечины рамы',
    },
  ],
}

export function rearSwingarmBushingSpacing(p: Record<string, number>) {
  // The sleeve, ears and fasteners share the same centre spacing on both sides.
  const hardwareExtra = p.frameMounts >= 1 ? 52 : 10
  const minSpan = Math.max(p.bushingLength / 0.45, p.bushingLength + hardwareExtra)
  const maxInset = Math.max(0, (p.pivotSpan - minSpan) / 2)
  return { hardwareExtra, minSpan, maxInset }
}

export function rearSwingarmLayout(p: Record<string, number>) {
  const m = pivotBushingMetrics(p.bushingDiameter, p.bushingLength, p.mountDepth)
  const halfPivot = p.pivotSpan / 2
  const halfBushing = halfPivot - (p.bushingInset ?? 0)
  const separateBushingBlocks = halfBushing !== halfPivot
  const halfRear = p.rearWidth / 2
  const tubeR = p.tubeSize / 2
  const a0x = m.bushR * 0.9
  const pivotClearX = Math.max(m.flangeR, m.earHalfH) + 6
  const frontCrossX = Math.min(p.length - 64, pivotClearX + tubeR)
  const axleX = Math.max(frontCrossX + p.tubeSize + 16, Math.min(p.length, p.axleOffset ?? p.length))
  const bearR = (p.bearingDiameter ?? 52) / 2
  const bearingDrop = Math.max(0, p.bearingDrop ?? 46)
  const rearClose = Math.round(p.rearClose ?? 1)
  const rawReinfX =
    p.shockOffset > 0
      ? p.shockOffset
      : frontCrossX + Math.max(p.tubeSize * 2, (axleX - frontCrossX) * 0.42)
  const reinfCrossX = Math.max(frontCrossX + p.tubeSize + 4, Math.min(p.length - p.tubeSize - 4, rawReinfX))
  const hasReinfCross =
    reinfCrossX > frontCrossX + p.tubeSize * 0.85 && reinfCrossX < p.length - p.tubeSize * 0.85
  const bendX = Math.max(
    axleX + bearR + 14,
    p.length - Math.min(110, Math.max(0, p.length - axleX) * 0.72),
  )
  const hasTaperBumper = rearClose === 2 && bendX < p.length - p.tubeSize * 0.6
  const rearTipHalf = halfRear * 0.72

  const runX = Math.max(1, p.length - a0x)
  const pitchRad = Math.atan2(p.dropZ, runX)
  const pitchDeg = (pitchRad * 180) / Math.PI
  const cosP = Math.cos(pitchRad)
  const sinP = Math.sin(pitchRad)
  const upX = -sinP
  const upZ = cosP

  const beamAtX = (x: number) => {
    const t = Math.max(0, Math.min(1, (x - a0x) / runX))
    return {
      t,
      y: separateBushingBlocks && x < frontCrossX ? halfBushing : halfPivot * (1 - t) + halfRear * t,
      z: p.dropZ * t,
    }
  }

  const frontCross = beamAtX(frontCrossX)
  const frontCrossHalfY = separateBushingBlocks ? Math.max(frontCross.y + tubeR, halfBushing + tubeR) : frontCross.y
  const bushingBlockPath = (side: number): [Coord, Coord] | undefined => {
    if (!separateBushingBlocks) return
    const y = side * halfBushing
    return [
      [a0x, y, 0],
      [frontCrossX - tubeR * cosP, y, frontCross.z - tubeR * sinP],
    ]
  }

  const sideArmPath = (side: number): Coord[] => {
    const path: Coord[] = separateBushingBlocks
      ? [[frontCrossX, side * frontCross.y, frontCross.z]]
      : [[a0x, side * halfPivot, 0]]
    if (hasTaperBumper) {
      const bend = beamAtX(bendX)
      path.push([bendX, side * bend.y, bend.z])
    }
    path.push([p.length, side * (hasTaperBumper ? rearTipHalf : halfRear), p.dropZ])
    return path
  }

  const rawExtraX = p.extraCrossOffset ?? 0
  const extraCrossX = Math.max(frontCrossX + p.tubeSize + 4, Math.min(p.length - p.tubeSize - 4, rawExtraX))
  const hasExtraCross =
    rawExtraX > 0 && extraCrossX > frontCrossX + p.tubeSize * 0.85 && extraCrossX < p.length - p.tubeSize * 0.85
  const extraCrossPt = (() => {
    if (hasTaperBumper && extraCrossX > bendX) {
      const tt = Math.max(0, Math.min(1, (extraCrossX - bendX) / Math.max(1, p.length - bendX)))
      const bPt = beamAtX(bendX)
      return { y: bPt.y * (1 - tt) + rearTipHalf * tt, z: bPt.z * (1 - tt) + p.dropZ * tt }
    }
    return beamAtX(extraCrossX)
  })()

  const axPt = beamAtX(axleX)
  const axlePosX = axleX + sinP * bearingDrop
  const axleZ = axPt.z - cosP * bearingDrop
  return {
    m,
    halfBushing,
    tubeR,
    a0x,
    frontCrossX,
    frontCrossHalfY,
    axleX,
    axlePosX,
    bearR,
    bearingDrop,
    rearClose,
    reinfCrossX,
    hasReinfCross,
    extraCrossX,
    hasExtraCross,
    extraCrossPt,
    sideArmPath,
    bushingBlockPath,
    pitchRad,
    pitchDeg,
    cosP,
    sinP,
    upX,
    upZ,
    beamAtX,
    axPt,
    axleZ,
  }
}

export function buildRearSwingarmParts(p: Record<string, number>, seg: number): PartMeshSpec[] {
  const parts: PartMeshSpec[] = []
  const l = rearSwingarmLayout(p)
  const {
    halfBushing,
    tubeR,
    frontCrossX,
    frontCrossHalfY,
    axleX,
    axlePosX,
    bearR,
    bearingDrop,
    rearClose,
    reinfCrossX,
    hasReinfCross,
    extraCrossX,
    hasExtraCross,
    extraCrossPt,
    sideArmPath,
    bushingBlockPath,
    pitchDeg,
    cosP,
    sinP,
    upX,
    upZ,
    beamAtX,
    axPt,
    axleZ,
  } = l

  const planeNormal = new T.Vector3(upX, 0, upZ).normalize()

  const miteredSquareTube = (pts: Coord[], w: number, h: number, fixedUp?: T.Vector3): T.BufferGeometry => {
    const vecs = pts.map((c) => new T.Vector3(...c))
    const segDirs: T.Vector3[] = []
    for (let i = 0; i < vecs.length - 1; i++) {
      segDirs.push(vecs[i + 1].clone().sub(vecs[i]).normalize())
    }
    const miterVec = (axis: T.Vector3, other?: T.Vector3) => {
      if (!other) return new T.Vector3()
      const dot = axis.dot(other)
      if (dot > 0.9999) return new T.Vector3()
      return other
        .clone()
        .addScaledVector(axis, -dot)
        .divideScalar(Math.max(1 + dot, 0.05))
    }

    const hw = w / 2
    const hh = h / 2
    const corners: [number, number][] = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]
    const pos: number[] = []
    const pushQuad = (a: T.Vector3, b: T.Vector3, c: T.Vector3, d: T.Vector3) => {
      pos.push(
        a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z,
        a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z,
      )
    }

    const ringAt = (
      origin: T.Vector3,
      axis: T.Vector3,
      u: T.Vector3,
      v: T.Vector3,
      m: T.Vector3,
    ) =>
      corners.map(([sx, sz]) => {
        const du = sx * hw
        const dv = sz * hh
        const along = -(u.dot(m) * du + v.dot(m) * dv)
        return origin
          .clone()
          .addScaledVector(u, du)
          .addScaledVector(v, dv)
          .addScaledVector(axis, along)
      })

    let prevAxis = segDirs[0]
    let curV = fixedUp
      ? fixedUp.clone().normalize()
      : Math.abs(prevAxis.z) < 0.95
        ? new T.Vector3(0, 0, 1)
        : new T.Vector3(0, 1, 0)
    let curU = curV.clone().cross(prevAxis).normalize()
    curV = prevAxis.clone().cross(curU).normalize()

    for (let i = 0; i < segDirs.length; i++) {
      const d = segDirs[i]
      if (fixedUp) {
        curV = fixedUp.clone().normalize()
        curU = curV.clone().cross(d).normalize()
        curV = d.clone().cross(curU).normalize()
      } else if (i > 0) {
        const q = new T.Quaternion().setFromUnitVectors(prevAxis, d)
        curU.applyQuaternion(q).normalize()
        curV.applyQuaternion(q).normalize()
      }
      prevAxis = d

      const mStart = miterVec(d, i > 0 ? segDirs[i - 1] : undefined)
      const mEnd = miterVec(d, i + 1 < segDirs.length ? segDirs[i + 1] : undefined)
      const r0 = ringAt(vecs[i], d, curU, curV, mStart)
      const r1 = ringAt(vecs[i + 1], d, curU, curV, mEnd)

      for (let f = 0; f < 4; f++) {
        const fn = (f + 1) % 4
        pushQuad(r0[f], r0[fn], r1[fn], r1[f])
      }
      if (i === 0) pushQuad(r0[3], r0[2], r0[1], r0[0])
      if (i === segDirs.length - 1) pushQuad(r1[0], r1[1], r1[2], r1[3])
    }

    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    geo.computeVertexNormals()
    return geo
  }

  const pushTube = (pts: Coord[], w: number, h: number, color: string, fixedUp?: T.Vector3) => {
    parts.push({
      geometry: miteredSquareTube(pts, w, h, fixedUp),
      color,
      showEdges: true,
      edgeAngle: 35,
    })
  }

  // 1. Frame pivot bushings + weld-on frame clevises + bolts & nuts on left & right
  for (const sy of [-1, 1]) {
    appendPivotBushingParts(parts, {
      center: [0, sy * halfBushing, 0],
      bushingDiameter: p.bushingDiameter,
      bushingLength: p.bushingLength,
      mountStyle: p.frameMounts,
      mountDepth: p.mountDepth,
      useAccent: false,
      seg,
    })
  }

  for (const spec of parts) spec.motion = 'mount'

  // 2. Front crossmember (behind bushings) + shock-level reinforcement crossmember ("усилитель")
  const fPt = beamAtX(frontCrossX)
  pushTube([[frontCrossX, -frontCrossHalfY, fPt.z], [frontCrossX, frontCrossHalfY, fPt.z]], p.tubeSize, p.tubeSize, 'accent', planeNormal)
  for (const side of [-1, 1]) {
    const path = bushingBlockPath(side)
    if (path) pushTube(path, p.tubeSize, p.tubeSize, 'accent', planeNormal)
  }
  const rcPt = beamAtX(reinfCrossX)
  if (hasReinfCross) {
    pushTube([[reinfCrossX, -rcPt.y, rcPt.z], [reinfCrossX, rcPt.y, rcPt.z]], p.tubeSize, p.tubeSize, 'accent', planeNormal)
  }
  if (hasExtraCross) {
    pushTube(
      [[extraCrossX, -extraCrossPt.y, extraCrossPt.z], [extraCrossX, extraCrossPt.y, extraCrossPt.z]],
      p.tubeSize,
      p.tubeSize,
      'accent',
      planeNormal,
    )
  }

  // 3. Continuous mitered perimeter frame (side beams + rear closing beam / protective bumper)
  if (rearClose >= 1) {
    pushTube([...sideArmPath(-1), ...sideArmPath(1).reverse()], p.tubeSize, p.tubeSize, 'accent', planeNormal)
  } else {
    for (const sy of [-1, 1]) {
      pushTube(sideArmPath(sy), p.tubeSize, p.tubeSize, 'accent', planeNormal)
    }
  }

  for (const sy of [-1, 1]) {
    // Optional lower truss brace & vertical web strut (continuous mitered lower tube)
    if (p.trussStyle >= 1) {
      const trussDrop = p.tubeSize * 2.1
      const tTop: Coord = [frontCrossX, sy * fPt.y, fPt.z]
      const tBot: Coord = [frontCrossX - upX * trussDrop, sy * fPt.y, fPt.z - upZ * trussDrop]
      const tEnd: Coord = [axleX - upX * (tubeR * 0.5), sy * axPt.y, axPt.z - upZ * (tubeR * 0.5)]
      pushTube([tTop, tBot, tEnd], p.tubeSize * 0.72, p.tubeSize * 0.72, 'accent', new T.Vector3(0, 1, 0))
      const webX = hasReinfCross ? reinfCrossX : (frontCrossX + axleX) * 0.5
      const webPt = beamAtX(webX)
      const wt = Math.max(0, Math.min(1, (webX - frontCrossX) / Math.max(1, axleX - frontCrossX)))
      const webBotX = tBot[0] * (1 - wt) + tEnd[0] * wt
      const webBotZ = tBot[2] * (1 - wt) + tEnd[2] * wt
      pushTube(
        [
          [webBotX, sy * webPt.y, webBotZ],
          [webX, sy * webPt.y, webPt.z],
        ],
        p.tubeSize * 0.65,
        p.tubeSize * 0.65,
        'accent',
        new T.Vector3(0, 1, 0),
      )
    }

    // 4. Underslung (or inline) axle bearing hanger bracket + flanged pillow-block bearing, aligned with swingarm slope
    const by = sy * axPt.y
    if (bearingDrop > 0) {
      const rPlate = bearR + 7
      const topHalfW = Math.max(rPlate + 8, p.tubeSize * 1.25)
      const vTop = Math.max(rPlate * 0.5, bearingDrop - tubeR)
      const plateThick = 8

      // Top weld saddle plate flush against sloped underside of longitudinal beam
      const saddleOff = tubeR + 2.5
      parts.push({
        geometry: new T.BoxGeometry(topHalfW * 2 + 4, p.tubeSize + 4, 5),
        color: '#2c313d',
        position: [axleX - upX * saddleOff, by, axPt.z - upZ * saddleOff],
        rotation: [0, -pitchDeg, 0],
        showEdges: true,
        edgeAngle: 35,
      })

      // Vertical laser-cut drop hanger plate with rounded bottom & center axle bore (rotates with beam)
      const hShape = new T.Shape()
      hShape.moveTo(rPlate, 0)
      hShape.lineTo(topHalfW, vTop)
      hShape.lineTo(-topHalfW, vTop)
      hShape.lineTo(-rPlate, 0)
      hShape.absarc(0, 0, rPlate, Math.PI, Math.PI * 2, false)
      const boreHole = new T.Path()
      boreHole.absarc(0, 0, Math.max(6, bearR * 0.42), 0, Math.PI * 2, true)
      hShape.holes.push(boreHole)
      const hGeo = new T.ExtrudeGeometry(hShape, { depth: plateThick, bevelEnabled: false, curveSegments: Math.max(16, seg) })
      hGeo.translate(0, 0, -plateThick / 2)
      hGeo.rotateX(Math.PI / 2)
      parts.push({
        geometry: hGeo,
        color: '#2c313d',
        position: [axlePosX, by, axleZ],
        rotation: [0, -pitchDeg, 0],
        showEdges: true,
        edgeAngle: 35,
      })

      // Flanged bearing housing (2-bolt flangette + spherical outer race + inner steel collar + bolts)
      parts.push({
        geometry: new T.CylinderGeometry(bearR + 4, bearR + 4, 15, seg),
        color: '#6e788a',
        position: [axlePosX, by, axleZ],
        showEdges: true,
        edgeAngle: 35,
      })
      parts.push({
        geometry: new T.CylinderGeometry(bearR * 0.8, bearR * 0.8, 22, seg),
        color: '#454e5e',
        position: [axlePosX, by, axleZ],
        showEdges: true,
        edgeAngle: 35,
      })
      parts.push({
        geometry: new T.CylinderGeometry(bearR * 0.54, bearR * 0.54, 28, seg),
        color: '#c7d0de',
        position: [axlePosX, by, axleZ],
        showEdges: true,
        edgeAngle: 35,
      })
      parts.push({
        geometry: new T.CylinderGeometry(bearR * 0.36, bearR * 0.36, 30, seg),
        color: '#1e232c',
        position: [axlePosX, by, axleZ],
      })
      const boltDist = bearR + 1.5
      for (const sx of [-1, 1]) {
        parts.push({
          geometry: new T.CylinderGeometry(4, 4, 22, 6),
          color: '#dde3ed',
          position: [
            axlePosX + sx * boltDist * cosP + upX * 2,
            by,
            axleZ + sx * boltDist * sinP + upZ * 2,
          ],
          showEdges: true,
          edgeAngle: 35,
        })
      }
    } else {
      // Inline bearing boss (when bearingDrop == 0), aligned with beam slope
      parts.push({
        geometry: new T.BoxGeometry(Math.max(44, bearR * 1.7), 18, Math.max(p.tubeSize * 1.6, bearR * 1.9)),
        color: '#2c313d',
        position: [axleX, by, axPt.z],
        rotation: [0, -pitchDeg, 0],
        showEdges: true,
        edgeAngle: 35,
      })
      parts.push({
        geometry: new T.CylinderGeometry(bearR * 0.85, bearR * 0.85, 24, seg),
        color: '#454e5e',
        position: [axleX, by, axPt.z],
        showEdges: true,
        edgeAngle: 35,
      })
      parts.push({
        geometry: new T.CylinderGeometry(bearR * 0.52, bearR * 0.52, 28, seg),
        color: '#c7d0de',
        position: [axleX, by, axPt.z],
        showEdges: true,
        edgeAngle: 35,
      })
    }
  }

  if (p.trussStyle >= 1) {
    // Diagonal torsional gussets from front crossmember center to shock-level reinforcement crossmember
    const gX = hasReinfCross ? reinfCrossX : Math.max(frontCrossX + p.tubeSize * 1.5, axleX * 0.45)
    const gPt = beamAtX(gX)
    pushTube([[frontCrossX, 0, fPt.z], [gX, gPt.y, gPt.z]], p.tubeSize * 0.65, p.tubeSize * 0.65, 'accent', planeNormal)
    pushTube([[frontCrossX, 0, fPt.z], [gX, -gPt.y, gPt.z]], p.tubeSize * 0.65, p.tubeSize * 0.65, 'accent', planeNormal)
  }

  // 5. Shock mounting U-ears on left & right arms (aligned with beam slope & reinforcement crossmember)
  if (p.shockOffset > 0) {
    const sPt = beamAtX(p.shockOffset)
    const earW = p.tubeSize * 1.05
    const earH = p.tubeSize * 1.25
    const earMidOff = tubeR + earH * 0.5
    const boltOff = tubeR + earH * 0.45
    for (const sy of [-1, 1]) {
      const py = sy * sPt.y
      for (const side of [-1, 1]) {
        parts.push({
          geometry: new T.BoxGeometry(earW, 5, earH),
          color: '#c7d0de',
          position: [p.shockOffset + upX * earMidOff, py + side * 16.5, sPt.z + upZ * earMidOff],
          rotation: [0, -pitchDeg, 0],
          showEdges: true,
          edgeAngle: 35,
        })
      }
      parts.push({
        geometry: new T.CylinderGeometry(5, 5, 44, 12),
        color: '#dde3ed',
        position: [p.shockOffset + upX * boltOff, py, sPt.z + upZ * boltOff],
      })
    }
  }

  return parts
}
