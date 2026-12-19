import * as T from 'three'
import type { Coord } from '../../model/model'
import { lowerEye, steeringTip, wishboneKnuckleDims, wishboneStaticPose } from '../../geometry/suspension'
import { DEG, cylZ, cylX, tubeBetween, makeRoundedEarGeo } from './meshPrimitives'
import type { ObjectCatalogEntry, PartMeshSpec } from './contracts'

export const wishboneCatalogEntry: ObjectCatalogEntry = {
  type: 'a_arm',
  category: 'object',
  label: 'Рычаги подвески',
  shortDesc: 'А-рычаг, верхний U-рычаг и кулак со ступицей 4×110 (ATV)',
  defaultName: 'Рычаги',
  defaultColor: '#3a4250',
  orientation: {
    front: [-1, 0, 0],
    up: [0, 0, 1],
    summary: 'Оси сайлентблоков вдоль X; при side=0 рычаг вытянут в +Y, сошка кулака смотрит назад (+X)',
  },
  defaults: {
    mode: 2,
    reach: 190,
    upperReach: 165,
    pivotWidth: 185,
    armSpacing: 110,
    armAngle: 0,
    tubeDiameter: 22,
    shockOffset: 105,
    withHub: 1,
    hubLength: 48,
    side: 0,
    frameMounts: 1,
    mountDepth: 26,
    upperMountDepth: 0,
    upperMountOffsetY: 0,
    knuckleHeight: 0,
    knuckleDeltaY: 0,
  },
  fields: [
    {
      key: 'mode',
      label: 'Тип узла (0/1/2)',
      min: 0,
      max: 2,
      integer: true,
      step: 1,
      hint: '0 = нижний А-рычаг, 1 = верхний U-рычаг, 2 = полный узел (верх+низ)',
    },
    { key: 'reach', label: 'Вылет нижний', unit: 'мм', min: 80, max: 600, sliderMin: 100, sliderMax: 420, step: 5 },
    { key: 'upperReach', label: 'Вылет верхний', unit: 'мм', min: 70, max: 600, sliderMin: 90, sliderMax: 420, step: 5 },
    { key: 'pivotWidth', label: 'База на раме', unit: 'мм', min: 80, max: 500, sliderMin: 100, sliderMax: 350, step: 5 },
    { key: 'armSpacing', label: 'Разнос по высоте', unit: 'мм', min: 50, max: 300, sliderMin: 60, sliderMax: 220, step: 5 },
    {
      key: 'armAngle',
      label: 'Угол рычагов',
      unit: '°',
      min: -45,
      max: 45,
      sliderMin: -35,
      sliderMax: 35,
      step: 1,
      hint: '0° = горизонтально, >0° = вверх, <0° = вниз от рамы к ступице',
    },
    { key: 'tubeDiameter', label: 'Диаметр трубы', unit: 'мм', min: 12, max: 50, sliderMin: 14, sliderMax: 38, step: 1 },
    {
      key: 'shockOffset',
      label: 'Ухо аморта',
      unit: 'мм',
      min: 0,
      max: 550,
      sliderMin: 0,
      sliderMax: 380,
      step: 5,
      hint: '0 = без уха, >0 = вылет П-уха от рамы',
    },
    {
      key: 'withHub',
      label: 'Кулак + ступица',
      min: 0,
      max: 1,
      integer: true,
      step: 1,
      hint: '1 = поворотный кулак и ступица 4×110, 0 = только рычаги',
    },
    {
      key: 'hubLength',
      label: 'Длина ступицы',
      unit: 'мм',
      min: 25,
      max: 220,
      sliderMin: 30,
      sliderMax: 160,
      step: 2,
      hint: 'Вынос цапфы и фланца ступицы 4×110 от поворотного кулака',
    },
    {
      key: 'side',
      label: 'Сторона (0/1)',
      min: 0,
      max: 1,
      integer: true,
      step: 1,
      hint: '0 = правая (+Y), 1 = левая (−Y)',
    },
    {
      key: 'frameMounts',
      label: 'Крепления к раме (0/1/2)',
      min: 0,
      max: 2,
      integer: true,
      step: 1,
      hint: '0 = без креплений, 1 = приварные уши с болтами, 2 = П-кронштейн с площадкой сварки',
    },
    {
      key: 'mountDepth',
      label: 'Вылет креплений к раме',
      unit: 'мм',
      min: 14,
      max: 200,
      sliderMin: 16,
      sliderMax: 120,
      step: 2,
      hint: 'Глубина приварных ушей в сторону трубы рамы',
    },
    {
      key: 'upperMountDepth',
      label: 'Вылет верх. крепления',
      unit: 'мм',
      min: 0,
      max: 200,
      sliderMin: 0,
      sliderMax: 120,
      step: 2,
      hint: '0 = как у нижнего, >0 = свой вылет верхних ушей до рамы',
    },
    {
      key: 'upperMountOffsetY',
      label: 'Смещение верх. базы (Y)',
      unit: 'мм',
      min: -150,
      max: 150,
      sliderMin: -80,
      sliderMax: 80,
      step: 2,
      hint: 'Сдвиг верхнего крепления к раме по оси Y относительно нижнего',
    },
    {
      key: 'knuckleHeight',
      label: 'Высота кулака',
      unit: 'мм',
      min: 0,
      max: 300,
      sliderMin: 0,
      sliderMax: 220,
      step: 1,
      hint: '0 = авто по разносу на раме, >0 = фиксированная длина кулака (4-звенник)',
    },
    {
      key: 'knuckleDeltaY',
      label: 'Смещение шаровых кулака (Y)',
      unit: 'мм',
      min: -200,
      max: 200,
      sliderMin: -100,
      sliderMax: 100,
      step: 1,
      hint: 'Горизонтальный сдвиг верхней шаровой кулака при фиксированной высоте кулака',
    },
  ],
}

export function armMountDepth(p: Record<string, number>, upper: boolean) {
  const sleeveR = p.tubeDiameter * 0.64 * (upper ? 0.92 : 1)
  const raw = upper && (p.upperMountDepth ?? 0) > 0 ? p.upperMountDepth : p.mountDepth
  return Math.max(Math.max(14, sleeveR * 1.12) + 4, raw)
}

export function buildWishboneParts(p: Record<string, number>, seg: number): PartMeshSpec[] {
  const parts: PartMeshSpec[] = []
  const sign = p.side === 1 ? -1 : 1
  const mode = Math.round(p.mode)
  const rTube = p.tubeDiameter / 2
  const pivotR = rTube * 1.28
  const bushR = pivotR * 0.82
  const boreR = Math.max(4, rTube * 0.45)
  const outerW = Math.min(46, Math.max(28, p.pivotWidth * 0.24))
  const outerR = rTube * 1.18
  const xAttach = p.pivotWidth * 0.41
  const xOuter = outerW * 0.36

  const addPivotSleeve = (cx: number, cy: number, cz: number, len: number, r: number, color: string) => {
    parts.push({
      geometry: cylX(r, len, seg),
      color,
      position: [cx, cy, cz],
    })
    parts.push({
      geometry: cylX(r * 0.78, len + 6, seg),
      color: '#1b1f27',
      position: [cx, cy, cz],
    })
    parts.push({
      geometry: cylX(boreR, len + 12, 12),
      color: '#cfd6e2',
      position: [cx, cy, cz],
    })
  }

  const addFramePivotMount = (cy: number, cz: number, sleeveLen: number, sleeveR: number, upper: boolean) => {
    if (p.frameMounts < 1) return
    const tabThick = 5
    const halfH = Math.max(14, sleeveR * 1.12)
    const depth = armMountDepth(p, upper)
    const boltR = Math.max(4, boreR * 0.92)
    const earGeo = makeRoundedEarGeo(depth, halfH, boltR, tabThick, seg)
    earGeo.rotateY(-Math.PI / 2)
    earGeo.rotateX(sign > 0 ? -Math.PI / 2 : Math.PI / 2)
    const innerSpan = sleeveLen + 6
    const earOffX = innerSpan / 2 + tabThick / 2
    for (const sx of [-1, 1]) {
      parts.push({
        geometry: earGeo.clone(),
        color: '#c7d0de',
        position: [sx * earOffX, cy, cz],
        showEdges: true,
        edgeAngle: 35,
      })
    }
    earGeo.dispose()
    if (p.frameMounts >= 2) {
      parts.push({
        geometry: new T.BoxGeometry(innerSpan + tabThick * 2, 6, halfH * 2),
        color: '#9aa4b5',
        position: [0, cy - sign * (depth + 3), cz],
        showEdges: true,
        edgeAngle: 35,
      })
    }
    const boltLen = innerSpan + tabThick * 2 + 18
    parts.push({
      geometry: cylX(boltR, boltLen, 12),
      color: '#dde3ed',
      position: [0, cy, cz],
    })
    for (const sx of [-1, 1]) {
      parts.push({
        geometry: cylX(boltR * 1.8, 2.5, 14),
        color: '#b7c0cf',
        position: [sx * (earOffX + tabThick / 2 + 1.5), cy, cz],
      })
    }
    parts.push({
      geometry: cylX(boltR * 1.85, 7.5, 6),
      color: '#dde3ed',
      position: [-(earOffX + tabThick / 2 + 6), cy, cz],
    })
    parts.push({
      geometry: cylX(boltR * 1.85, 8.5, 6),
      color: '#dde3ed',
      position: [earOffX + tabThick / 2 + 6.5, cy, cz],
    })
    parts.push({
      geometry: cylX(boltR * 1.45, 2.8, 12),
      color: '#4a78c2',
      position: [earOffX + tabThick / 2 + 11.5, cy, cz],
    })
  }

  const upperBaseY = mode === 2 ? sign * (p.upperMountOffsetY ?? 0) : 0
  // The clevises belong to the chassis, even while the sleeves turn.
  if (mode !== 1) addFramePivotMount(0, 0, p.pivotWidth, pivotR, false)
  if (mode !== 0) addFramePivotMount(upperBaseY, mode === 2 ? p.armSpacing : 0, p.pivotWidth, pivotR * 0.92, true)
  const lowerStart = parts.length
  // Lower triangular A-arm (modes 0 & 2)
  if (mode === 0 || mode === 2) {
    addPivotSleeve(0, 0, 0, p.pivotWidth, pivotR, 'accent')
    for (const sx of [-1, 1]) {
      const leg = tubeBetween([sx * xAttach, 0, 0], [sx * xOuter, sign * p.reach, 0], rTube, seg)
      parts.push({ geometry: leg.geometry, color: 'accent', position: leg.position })
    }
    addPivotSleeve(0, sign * p.reach, 0, outerW, outerR, 'accent')

    if (p.shockOffset > 0) {
      const syOff = Math.abs(lowerEye(p).y)
      const t = syOff / p.reach
      const xSpan = xAttach * (1 - t) + xOuter * t
      parts.push({
        geometry: cylX(rTube * 0.82, xSpan * 2, seg),
        color: 'accent',
        position: [0, sign * syOff, 0],
      })
      // U-bracket on top of lower arm cross-tube for shock lower eye
      const brBaseZ = lowerEye(p).z - 18
      const brGap = 28
      const brThick = 4
      const brW = 28
      const brH = 26
      parts.push({
        geometry: new T.BoxGeometry(brGap + brThick * 2, brW, brThick),
        color: '#2b303a',
        position: [0, sign * syOff, brBaseZ + brThick / 2],
        showEdges: true,
        edgeAngle: 35,
      })
      for (const sx of [-1, 1]) {
        parts.push({
          geometry: new T.BoxGeometry(brThick, brW, brH),
          color: '#2b303a',
          position: [sx * (brGap / 2 + brThick / 2), sign * syOff, brBaseZ + brH / 2],
          showEdges: true,
          edgeAngle: 35,
        })
      }
      parts.push({
        geometry: cylX(5, brGap + brThick * 2 + 6, 8),
        color: '#dce2ec',
        position: [0, sign * syOff, brBaseZ + brH - 8],
      })
    }
  }

  const upperStart = parts.length
  // Upper U-arm (modes 1 & 2)
  if (mode === 1 || mode === 2) {
    const zUp = mode === 2 ? p.armSpacing : 0
    const uReach = p.upperReach
    const rUp = rTube * 0.9
    const upOuterW = outerW * 0.92
    addPivotSleeve(0, upperBaseY, zUp, p.pivotWidth, pivotR * 0.92, 'accent')

    const uCurve = new T.CatmullRomCurve3([
      new T.Vector3(-xAttach, upperBaseY, zUp),
      new T.Vector3(-xAttach * 0.72, upperBaseY + sign * (uReach * 0.56), zUp),
      new T.Vector3(-upOuterW * 0.44, upperBaseY + sign * (uReach - rUp * 0.25), zUp),
      new T.Vector3(upOuterW * 0.44, upperBaseY + sign * (uReach - rUp * 0.25), zUp),
      new T.Vector3(xAttach * 0.72, upperBaseY + sign * (uReach * 0.56), zUp),
      new T.Vector3(xAttach, upperBaseY, zUp),
    ])
    parts.push({
      geometry: new T.TubeGeometry(uCurve, seg, rUp, Math.max(10, Math.round(seg * 0.55)), false),
      color: 'accent',
    })
    addPivotSleeve(0, upperBaseY + sign * uReach, zUp, upOuterW, outerR * 0.92, 'accent')
  }

  const uprightStart = parts.length
  // Steering knuckle with upper/lower clevis forks ("рожки"), steering arm & 4x110 hub
  if (mode === 2 && p.withHub >= 1) {
    const { kH, kDY } = wishboneKnuckleDims(p)
    const lowY = sign * p.reach
    const upY = lowY + sign * kDY
    const zUp = kH
    const forkThick = 5
    const forkD = outerR * 2.1
    const clevisColor = '#b9a25e' // gold-zinc passivated steel

    const addClevisFork = (cy: number, cz: number, innerGap: number) => {
      const halfSpan = innerGap / 2 + forkThick / 2
      for (const sx of [-1, 1]) {
        parts.push({
          geometry: new T.BoxGeometry(forkThick, forkD, forkD * 1.15),
          color: clevisColor,
          position: [sx * halfSpan, cy, cz],
          showEdges: true,
          edgeAngle: 35,
        })
      }
      // Clevis bridge facing outward
      parts.push({
        geometry: new T.BoxGeometry(innerGap + forkThick * 2, forkThick * 1.4, forkD),
        color: clevisColor,
        position: [0, cy + sign * (outerR + forkThick * 0.6), cz],
        showEdges: true,
        edgeAngle: 35,
      })
      parts.push({
        geometry: cylX(5.5, innerGap + forkThick * 2 + 10, 6),
        color: '#dce2ec',
        position: [0, cy, cz],
      })
    }

    addClevisFork(lowY, 0, outerW + 4)
    addClevisFork(upY, zUp, outerW * 0.92 + 4)

    // Kingpin spine connecting lower and upper clevis bridges
    const spineR = Math.max(10, rTube * 0.58)
    const spineLow: Coord = [0, lowY + sign * (outerR + forkThick * 0.8), 0]
    const spineUp: Coord = [0, upY + sign * (outerR + forkThick * 0.8), zUp]
    const spine = tubeBetween(spineLow, spineUp, spineR, seg)
    parts.push({ geometry: spine.geometry, color: clevisColor, position: spine.position })

    const spineAt = (t: number): Coord => [
      0,
      spineLow[1] * (1 - t) + spineUp[1] * t,
      zUp * t,
    ]

    // Steering arm ("сошка") welded onto kingpin spine toward rear (+X)
    const armOrigin = spineAt(0.36)
    const armTip: Coord = steeringTip(p).toArray()
    parts.push({
      geometry: cylZ(spineR + 3, spineR + 3, 20, seg),
      color: clevisColor,
      position: armOrigin,
    })
    const stArm = tubeBetween(armOrigin, armTip, 8.5, 12)
    parts.push({ geometry: stArm.geometry, color: clevisColor, position: stArm.position })
    parts.push({
      geometry: cylZ(12, 12, 12, 12),
      color: clevisColor,
      position: armTip,
    })

    // Spindle boss + shaft + 4x110 flange hub (150-A) anchored directly on kingpin spine
    const hubOrigin = spineAt(0.45)
    const hubZ = hubOrigin[2]
    const spindleLen = p.hubLength
    const hubFaceY = hubOrigin[1] + sign * spindleLen
    parts.push({
      geometry: new T.BoxGeometry(28, spineR * 2 + 8, 32),
      color: clevisColor,
      position: hubOrigin,
      showEdges: true,
      edgeAngle: 35,
    })
    parts.push({
      geometry: new T.CylinderGeometry(14, 17, spindleLen, seg),
      color: clevisColor,
      position: [0, hubOrigin[1] + sign * (spindleLen / 2), hubZ],
    })
    // 4-bolt hub barrel + flange (PCD 110 -> R = 55)
    parts.push({
      geometry: new T.CylinderGeometry(28, 30, 28, seg),
      color: '#20242c',
      position: [0, hubFaceY - sign * 6, hubZ],
    })
    const flangeGeo = new T.CylinderGeometry(64, 64, 10, seg)
    parts.push({
      geometry: flangeGeo,
      color: '#20242c',
      position: [0, hubFaceY, hubZ],
    })
    // 4 wheel studs on PCD 110 mm
    const pcdR = 55
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4
      parts.push({
        geometry: new T.CylinderGeometry(5, 5, 22, 6),
        color: '#dce2ec',
        position: [pcdR * Math.cos(a), hubFaceY + sign * 6, hubZ + pcdR * Math.sin(a)],
      })
    }
    // Central spindle castle nut
    parts.push({
      geometry: new T.CylinderGeometry(12, 12, 14, 6),
      color: '#d8b45c',
      position: [0, hubFaceY + sign * 10, hubZ],
    })
  }

  for (let i = lowerStart; i < parts.length; i++) {
    parts[i].motion = i < upperStart ? 'lower' : i < uprightStart ? 'upper' : 'upright'
  }
  const staticPose = wishboneStaticPose(p)
  if (staticPose) {
    const pos = new T.Vector3()
    const quat = new T.Quaternion()
    const scl = new T.Vector3()
    const euler = new T.Euler()
    for (let i = lowerStart; i < parts.length; i++) {
      const spec = parts[i]
      const mat = spec.motion && staticPose[spec.motion]
      if (!mat) continue
      const p0 = spec.position ? new T.Vector3(...spec.position) : new T.Vector3()
      const q0 = spec.rotation
        ? new T.Quaternion().setFromEuler(
            new T.Euler(spec.rotation[0] * DEG, spec.rotation[1] * DEG, spec.rotation[2] * DEG, 'XYZ'),
          )
        : new T.Quaternion()
      const m = mat.clone().multiply(new T.Matrix4().compose(p0, q0, new T.Vector3(1, 1, 1)))
      m.decompose(pos, quat, scl)
      euler.setFromQuaternion(quat, 'XYZ')
      spec.position = [pos.x, pos.y, pos.z]
      spec.rotation = [euler.x / DEG, euler.y / DEG, euler.z / DEG]
    }
  }
  // Keep bushR referenced cleanly
  void bushR
  return parts
}
