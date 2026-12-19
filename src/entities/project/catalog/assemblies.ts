import * as T from 'three'
import { driveCatalog, driveError, centers, chainMesh, sprocketMesh, outerFactor, chainPath } from './drive'
import { lowerEye, snapGroup, steeringTip, wishboneKnuckleDims, wishbonePoseAt, wishboneStaticPose } from '../geometry/suspension'
import type { AssemblyType, Coord } from '../model/model'
import type { ObjectCatalogEntry, PartMeshSpec } from './assemblies/contracts'
import { DEG } from './assemblies/meshPrimitives'
import { wheelCatalogEntry, buildWheelParts } from './assemblies/wheel'
import { shockCatalogEntry, buildShockParts } from './assemblies/shock'
import { engineCatalogEntry, buildEngineParts } from './assemblies/engine'
import { gearboxCatalogEntry, buildGearboxParts } from './assemblies/gearbox'
import { fuelTankCatalogEntry, buildFuelTankParts } from './assemblies/fuelTank'
import { steeringCatalogEntry, buildSteeringParts } from './assemblies/steering'
import { cvJointCatalogEntry, buildCvJointParts } from './assemblies/cvJoint'
import { seatCatalogEntry, buildSeatParts } from './assemblies/seat'
import { pedalsCatalogEntry, buildPedalsParts } from './assemblies/pedals'
import { brakeCatalogEntry, buildBrakeParts } from './assemblies/brake'
import { batteryCatalogEntry, buildBatteryParts } from './assemblies/battery'
import { lightCatalogEntry, buildLightParts } from './assemblies/light'
import { bracketCatalogEntry, buildBracketParts } from './assemblies/bracket'
import { wishboneCatalogEntry, buildWishboneParts, armMountDepth } from './assemblies/wishbone'
import { skidPlateCatalogEntry, buildSkidPlateParts } from './assemblies/skidPlate'
import { rearAxleCatalogEntry, buildRearAxleParts, AXLE_BEARING_NODES, BEARING_END_MARGIN, axleBearingsEnabled, isAxleBearingNode } from './assemblies/rearAxle'
import { rearSwingarmCatalogEntry, buildRearSwingarmParts, rearSwingarmLayout, rearSwingarmBushingSpacing } from './assemblies/rearSwingarm'
import { pivotBushingCatalogEntry, buildPivotBushingParts, pivotBushingMetrics, pivotBushingMateMetrics } from './assemblies/pivotBushing'
import { kartPedalCatalogEntry, buildKartPedalParts } from './assemblies/kartPedal'

export type { ObjectCatalogEntry, ObjectOrientation, ParamDef, PartMeshSpec } from './assemblies/contracts'
export { armMountDepth, pivotBushingMetrics, pivotBushingMateMetrics, rearSwingarmBushingSpacing, rearSwingarmLayout, axleBearingsEnabled, isAxleBearingNode }

export const ASSEMBLY_CATALOG: ObjectCatalogEntry[] = [
  wheelCatalogEntry,
  shockCatalogEntry,
  engineCatalogEntry,
  ...driveCatalog,
  gearboxCatalogEntry,
  fuelTankCatalogEntry,
  steeringCatalogEntry,
  cvJointCatalogEntry,
  seatCatalogEntry,
  pedalsCatalogEntry,
  brakeCatalogEntry,
  batteryCatalogEntry,
  lightCatalogEntry,
  bracketCatalogEntry,
  wishboneCatalogEntry,
  skidPlateCatalogEntry,
  rearAxleCatalogEntry,
  rearSwingarmCatalogEntry,
  pivotBushingCatalogEntry,
  kartPedalCatalogEntry,
]

export function validateAssemblyParams(type: AssemblyType, p: Record<string, number>): string | null {
  if (type === 'chain' || type === 'sprocket') return driveError(type,p)
  if (type === 'wheel') {
    if (p.rimDiameter > p.diameter - 20) return 'Диаметр диска должен быть минимум на 20 мм меньше шины'
    if (p.hubDiameter > p.rimDiameter - 10) return 'Ступица должна быть минимум на 10 мм меньше диска'
  } else if (type === 'shock') {
    if (p.rodDiameter >= p.bodyDiameter) return 'Шток должен быть тоньше корпуса амортизатора'
    if (p.bodyDiameter >= p.springDiameter - p.wireDiameter)
      return 'Корпус должен помещаться внутри пружины'
    if (p.wireDiameter * p.coils >= p.length * 0.85)
      return 'Слишком много витков или толстый пруток для заданной длины'
  } else if (type === 'gearbox') {
    if (p.centerDistance > 0 && p.centerDistance > p.length - 20)
      return 'Межцентровое расстояние должно быть меньше длины корпуса минимум на 20 мм'
  } else if (type === 'fuel_tank') {
    const minSide = Math.min(p.length, p.width)
    if (p.cornerRadius > minSide / 2 - 2) return 'Радиус скругления слишком велик для габаритов бака'
    if (p.capDiameter > minSide - 10) return 'Горловина слишком широка для габаритов бака'
  } else if (type === 'cv_joint') {
    if (p.shaftDiameter >= p.jointDiameter - 4) return 'Вал должен быть тоньше корпуса гранаты'
    if (p.shaftLength > 0 && p.shaftLength < p.jointLength * 1.4)
      return 'Длина привода должна быть 0 (одна граната) или минимум в 1,4 раза больше длины корпуса'
  } else if (type === 'brake') {
    if (p.boreDiameter > p.discDiameter - 30)
      return 'Ступичное отверстие должно быть минимум на 30 мм меньше диска'
  } else if (type === 'bracket') {
    if (p.holeDiameter > Math.min(p.width, p.height) - 6)
      return 'Отверстие слишком велико для габаритов кронштейна'
  } else if (type === 'a_arm') {
    if (p.shockOffset > p.reach - p.tubeDiameter * 1.5)
      return 'Ухо амортизатора должно помещаться в пределах вылета нижнего рычага'
    if (p.pivotWidth < p.tubeDiameter * 3)
      return 'База на раме слишком узкая для заданного диаметра трубы'
    if (p.mode === 2 && !((p.knuckleHeight ?? 0) > 0) && Math.abs(p.reach - (p.upperReach + (p.upperMountOffsetY ?? 0))) > p.armSpacing * 1.2)
      return 'Слишком большая разница между верхним и нижним рычагом для заданного разноса'
    if (p.mode === 2 && !wishbonePoseAt(p, (p.armAngle ?? 0) * DEG))
      return 'Угол рычагов недостижим для заданных вылетов и разноса'
  } else if (type === 'skid_plate') {
    if (p.cornerRadius > Math.min(p.w, p.d) / 2 - 0.1)
      return 'Радиус скругления слишком велик для габаритов пластины'
  } else if (type === 'rear_axle') {
    if (Math.abs(p.sprocketPos) > p.length / 2 - 20)
      return 'Звезда должна находиться в пределах длины вала'
    if (Math.abs(p.brakePos) > p.length / 2 - 20)
      return 'Тормозной диск должен находиться в пределах длины вала'
    if ((p.bearingEnabled === 1 && p.bearingSpan <= 0) || (axleBearingsEnabled(p) && p.bearingSpan > p.length - BEARING_END_MARGIN))
      return 'Укажите разнос подшипников больше нуля и минимум на 60 мм меньше длины вала'
    if (p.sprocketDiameter < p.shaftDiameter + 30)
      return 'Диаметр звезды должен быть минимум на 30 мм больше диаметра вала'
    if (p.discDiameter < p.shaftDiameter + 40)
      return 'Диаметр тормозного диска должен быть минимум на 40 мм больше диаметра вала'
  } else if (type === 'rear_swingarm') {
    if (p.shockOffset > p.length - 40)
      return 'Ухо амортизатора должно помещаться в пределах длины маятника'
    if ((p.extraCrossOffset ?? 0) > p.length - 40)
      return 'Дополнительная балка должна помещаться в пределах длины маятника'
    if (p.axleOffset > p.length)
      return 'Положение оси не может превышать длину маятника'
    if (p.bushingLength > p.pivotSpan * 0.45)
      return 'Длина втулки слишком велика для заданной базы на раме'
    if ((p.bushingInset ?? 0) > rearSwingarmBushingSpacing(p).maxInset)
      return 'Уменьшите смещение втулок, чтобы их крепления не пересекались'
    if (p.tubeSize > p.bushingLength - 8)
      return 'Профиль рычага должен помещаться на длине обоймы втулки'
  } else if (type === 'pivot_bushing') {
    if (p.boltDiameter > p.bushingDiameter * 0.55)
      return 'Диаметр болта слишком велик для заданного диаметра втулки'
  }
  return null
}

export function assemblySize(type: AssemblyType, p: Record<string, number>): Coord {
  switch (type) {
    case 'sprocket': {
      const od = outerFactor(p.teeth) * p.pitch
      return [od, Math.max(p.thickness, p.hubWidth), od]
    }
    case 'chain': {
      const sag = !driveError(type,p) ? chainPath(p).sag : 0
      return [p.centerDistance+(p.diameterA+p.diameterB)/2+p.plateHeight,
        p.innerWidth+4*p.thickness+1.6,Math.max(p.diameterA,p.diameterB)+p.plateHeight+sag]
    }
    case 'wheel':
      return [p.diameter, p.width, p.diameter]
    case 'shock': {
      const d = Math.max(p.springDiameter + p.wireDiameter, p.eyeDiameter)
      return [d, Math.max(d, p.eyeWidth), p.length + p.eyeDiameter]
    }
    case 'engine':
      return [p.length, p.width + p.shaftLength, p.height]
    case 'gearbox':
      return [p.length, p.width + p.shaftLength, p.height]
    case 'fuel_tank':
      return [p.length, p.width, p.height + p.capHeight]
    case 'steering': {
      const rad = p.columnAngle * DEG
      const topZ = Math.sin(rad) * p.shaftLength + (p.wheelDiameter / 2) * Math.cos(rad)
      const botZ = Math.min(-24, -(p.wheelDiameter / 2) * Math.cos(rad))
      const maxX = Math.cos(rad) * p.shaftLength + (p.wheelDiameter / 2) * Math.sin(rad)
      return [Math.max(50, maxX + 30), Math.max(p.rackWidth, p.wheelDiameter), topZ - botZ]
    }
    case 'cv_joint':
      return [p.jointDiameter, p.shaftLength > 0 ? p.shaftLength : p.jointLength, p.jointDiameter]
    case 'seat':
      return [p.depth + Math.sin(p.reclineDeg * DEG) * p.backHeight, p.width, p.backHeight]
    case 'pedals':
      return [p.baseDepth + (p.masterCyl ? 135 : 0), p.width, p.pedalHeight + 20]
    case 'brake': {
      const span = p.discDiameter + p.caliperSize * 0.42
      return [span, Math.max(p.discThickness + 34, p.caliperSize * 0.72), span]
    }
    case 'battery':
      return [p.length, p.width, p.height + p.terminalHeight]
    case 'light': {
      const bodyW = p.style === 0 ? p.height : p.width
      return [p.depth, bodyW, p.height + p.mountHeight]
    }
    case 'bracket': {
      const spanY = p.gap > 0 ? p.gap + 2 * p.thickness : p.thickness
      return [p.width, spanY, p.height]
    }
    case 'a_arm': {
      const maxReach =
        p.mode === 0
          ? p.reach
          : p.mode === 1
            ? p.upperReach
            : Math.max(p.reach, p.upperReach) + (p.withHub >= 1 ? p.hubLength + 12 : 18)
      const rad = Math.abs(p.armAngle ?? 0) * DEG
      const h = (p.mode === 2 ? p.armSpacing : 0) + maxReach * Math.sin(rad) + p.tubeDiameter * 2.5
      const mountPad =
        p.frameMounts >= 1 ? Math.max(p.mountDepth, p.upperMountDepth ?? 0) + Math.abs(p.upperMountOffsetY ?? 0) : 0
      return [Math.max(p.pivotWidth, p.tubeDiameter * 2), maxReach * Math.cos(rad) + p.tubeDiameter + mountPad, h]
    }
    case 'skid_plate': {
      const ribPad = p.ribStyle > 0 ? p.ribHeight * 2 : 0
      return [p.w, p.d, p.thickness + ribPad]
    }
    case 'rear_axle': {
      const maxD = Math.max(
        p.sprocketDiameter,
        p.discDiameter + p.caliperSize * 0.42,
        p.shaftDiameter + (axleBearingsEnabled(p) ? 36 : 0),
      )
      return [maxD, p.length, maxD]
    }
    case 'rear_swingarm': {
      const l = rearSwingarmLayout(p)
      const maxW = Math.max(2 * l.halfBushing + l.m.innerSpan + l.m.earThick * 2 + 24, l.frontCrossHalfY * 2, p.pivotSpan + p.tubeSize, p.rearWidth + p.tubeSize + 40)
      const trussDrop = p.trussStyle >= 1 ? p.tubeSize * 2.1 : 0
      const bearExtent = l.bearingDrop + l.bearR + 12
      const spanZ = Math.abs(p.dropZ) + Math.max(l.m.flangeR, l.m.earHalfH) * 2 + Math.max(trussDrop, bearExtent) + 30
      return [p.length + (p.frameMounts >= 2 ? l.m.earDepth + l.m.plateThick : l.m.earDepth) + p.tubeSize + 24, maxW, spanZ]
    }
    case 'pivot_bushing': {
      const m = pivotBushingMetrics(
        p.bushingDiameter,
        p.bushingLength,
        p.mountDepth,
        p.earThickness,
        p.boltDiameter,
        p.sleeveWall ?? 0,
      )
      const cylR = Math.max(m.housingR, m.flangeR)
      const frontX = p.mountStyle >= 2 ? m.earDepth + m.plateThick : p.mountStyle >= 1 ? m.earDepth : cylR
      const backX = Math.max(cylR, p.mountStyle >= 1 ? m.earHalfH : 0)
      let spanY = p.mountStyle >= 1 ? m.innerSpan + m.earThick * 2 + 24 : m.innerSpan
      const baseHalfZ = Math.max(cylR, p.mountStyle >= 1 ? m.earHalfH : 0)
      let minX = -frontX
      let maxX = backX
      let minZ = -baseHalfZ
      let maxZ = baseHalfZ
      const mateStyle = p.mateStyle ?? 0
      if (mateStyle >= 1) {
        const mm = pivotBushingMateMetrics(m, mateStyle, {
          height: p.mateHeight ?? 64,
          width: p.mateWidth ?? 50,
          thickness: p.mateThickness ?? 8,
          offset: p.mateOffset ?? 0,
        })
        spanY = Math.max(spanY, mm.widthY)
        const rad = (p.mateAngle ?? 0) * DEG
        const ca = Math.cos(rad)
        const sa = Math.sin(rad)
        for (const u of [mm.startX, mm.endX]) {
          for (const zl of [-mm.halfH, mm.halfH]) {
            const x = u * ca - zl * sa
            const z = u * sa + zl * ca
            if (x < minX) minX = x
            if (x > maxX) maxX = x
            if (z < minZ) minZ = z
            if (z > maxZ) maxZ = z
          }
        }
      }
      return [maxX - minX, spanY, maxZ - minZ]
    }
    case 'kart_pedal': {
      const topZ = p.height + p.padHeight * 0.5
      const rad = p.angleDeg * DEG
      const spanX = Math.abs(Math.sin(rad)) * topZ + p.armWidth + p.thickness + 12
      const spanY = Math.max(p.boltLength + 12, p.offsetY + p.padWidth + p.thickness + 10)
      const spanZ = Math.abs(Math.cos(rad)) * topZ + Math.max(p.armWidth * 0.6, p.boltDiameter) + 12
      return [spanX, spanY, spanZ]
    }
  }
}

export function assemblySnapPoints(type: AssemblyType, p: Record<string, number>): { offset: T.Vector3; label: string }[] {
  switch (type) {
    case 'chain':
      return centers.map((label,i)=>({label,offset:new T.Vector3((i-0.5)*p.centerDistance,0,0)}))
    case 'sprocket':
      return []
    case 'wheel':
      return [
        { offset: new T.Vector3(0, p.offset, 0), label: 'Ступица' },
        { offset: new T.Vector3(0, 0, -p.diameter / 2), label: 'Контакт' },
      ]
    case 'shock':
      return [
        { offset: new T.Vector3(0, 0, p.length / 2), label: 'Верх. ухо' },
        { offset: new T.Vector3(0, 0, -p.length / 2), label: 'Нижн. ухо' },
      ]
    case 'engine':
      return [
        { offset: new T.Vector3(0, 0, -p.height / 2), label: 'Опора' },
        { offset: new T.Vector3(0, p.width * 0.33 + p.shaftLength, -p.height * 0.22), label: 'Вал' },
      ]
    case 'gearbox': {
      const cx = p.centerDistance > 0 ? p.centerDistance / 2 : 0
      return [
        { offset: new T.Vector3(-cx, -p.width * 0.45, 0), label: 'Входной вал' },
        { offset: new T.Vector3(cx, p.width * 0.425 + p.shaftLength, 0), label: 'Выходной вал' },
        { offset: new T.Vector3(cx, p.width * 0.425 + p.shaftLength / 2, 0), label: 'Посадка звезды' },
      ]
    }
    case 'fuel_tank':
      return [
        { offset: new T.Vector3(0, 0, p.height / 2 + p.capHeight), label: 'Горловина' },
        { offset: new T.Vector3(0, 0, -p.height / 2), label: 'Низ' },
      ]
    case 'steering': {
      const rad = p.columnAngle * DEG
      return [
        { offset: new T.Vector3(0, p.rackWidth / 2, 0), label: 'Левая тяга' },
        { offset: new T.Vector3(0, -p.rackWidth / 2, 0), label: 'Правая тяга' },
        {
          offset: new T.Vector3(Math.cos(rad) * p.shaftLength, 0, Math.sin(rad) * p.shaftLength),
          label: 'Руль',
        },
      ]
    }
    case 'cv_joint': {
      const half = (p.shaftLength > 0 ? p.shaftLength : p.jointLength) / 2
      return [
        { offset: new T.Vector3(0, -half, 0), label: 'Конец 1' },
        { offset: new T.Vector3(0, half, 0), label: 'Конец 2' },
      ]
    }
    case 'seat':
      return [{ offset: new T.Vector3(0, 0, -p.backHeight * 0.28 - 18), label: 'Салазки' }]
    case 'pedals': {
      const pts: { offset: T.Vector3; label: string }[] = [
        { offset: new T.Vector3(0, 0, 0), label: 'База пола' },
      ]
      if (p.masterCyl) {
        const count = Math.max(2, Math.min(3, Math.round(p.pedalsCount)))
        const brakeY = count === 2 ? -p.width * 0.22 : 0
        pts.push({
          offset: new T.Vector3(-p.baseDepth / 2 - 113, brakeY, 52),
          label: 'Выход ГТЦ',
        })
      }
      return pts
    }
    case 'brake': {
      const rad = p.caliperAngle * DEG
      const calR = p.discDiameter * 0.45 + p.caliperSize * 0.25
      return [
        { offset: new T.Vector3(0, 0, 0), label: 'Ось диска' },
        {
          offset: new T.Vector3(Math.cos(rad) * calR, 0, Math.sin(rad) * calR),
          label: 'Штуцер суппорта',
        },
      ]
    }
    case 'battery':
      return [
        { offset: new T.Vector3(-p.length * 0.34, p.width * 0.28, p.height + p.terminalHeight), label: 'Клемма +' },
        { offset: new T.Vector3(p.length * 0.34, p.width * 0.28, p.height + p.terminalHeight), label: 'Клемма −' },
        { offset: new T.Vector3(0, 0, 0), label: 'Низ АКБ' },
      ]
    case 'light':
      return [
        { offset: new T.Vector3(-p.depth * 0.55, 0, p.mountHeight + p.height * 0.5), label: 'Провод питания' },
        { offset: new T.Vector3(0, 0, 0), label: 'Опора' },
      ]
    case 'bracket':
      return [
        { offset: new T.Vector3(0, 0, Math.max(p.height * 0.45, p.height - p.width * 0.39) + (p.gap > 0.5 ? p.thickness * 0.4 : 0)), label: 'Ось болта' },
        { offset: new T.Vector3(0, 0, 0), label: 'База сварки' },
      ]
    case 'a_arm': {
      const sign = p.side === 1 ? -1 : 1
      const upperOff = p.mode === 2 ? p.upperMountOffsetY ?? 0 : 0
      const base = (upper: boolean) =>
        sign * ((upper ? upperOff : 0) - (armMountDepth(p, upper) + (p.frameMounts >= 2 ? 6 : 0)))
      const pose = wishboneStaticPose(p)
      const withPose = (pts: { offset: T.Vector3; label: string }[]) => {
        if (!pose) return pts
        for (const pt of pts) {
          const g = snapGroup(pt.label)
          const m = g && pose[g]
          if (m) pt.offset.applyMatrix4(m)
        }
        return pts
      }
      if (p.mode === 0) {
        const pts: { offset: T.Vector3; label: string }[] = [
          { offset: new T.Vector3(0, 0, 0), label: 'Ось к раме' },
          { offset: new T.Vector3(0, sign * p.reach, 0), label: 'Внешняя ось' },
        ]
        if (p.frameMounts >= 1) {
          pts.push({ offset: new T.Vector3(0, base(false), 0), label: 'База к раме низ' })
        }
        if (p.shockOffset > 0) {
          pts.push({ offset: lowerEye(p), label: 'Ухо аморта' })
        }
        return withPose(pts)
      }
      if (p.mode === 1) {
        const pts: { offset: T.Vector3; label: string }[] = [
          { offset: new T.Vector3(0, 0, 0), label: 'Ось к раме' },
          { offset: new T.Vector3(0, sign * p.upperReach, 0), label: 'Внешняя ось' },
        ]
        if (p.frameMounts >= 1) {
          pts.push({ offset: new T.Vector3(0, base(true), 0), label: 'База к раме верх' })
        }
        return withPose(pts)
      }
      const pts: { offset: T.Vector3; label: string }[] = [
        { offset: new T.Vector3(0, 0, 0), label: 'Крепление низ' },
        { offset: new T.Vector3(0, sign * upperOff, p.armSpacing), label: 'Крепление верх' },
      ]
      if (p.frameMounts >= 1) {
        pts.push(
          { offset: new T.Vector3(0, base(false), 0), label: 'База к раме низ' },
          { offset: new T.Vector3(0, base(true), p.armSpacing), label: 'База к раме верх' },
        )
      }
      if (p.shockOffset > 0) {
        pts.push({ offset: lowerEye(p), label: 'Ухо аморта' })
      }
      const outerR = (p.tubeDiameter / 2) * 1.18
      const { kH, kDY } = wishboneKnuckleDims(p)
      const spineLowY = p.reach + outerR + 4
      const spineUpY = p.reach + kDY + outerR + 4
      const hubOriginY = spineLowY * 0.55 + spineUpY * 0.45
      pts.push({ offset: new T.Vector3(0, sign * hubOriginY, kH * 0.45), label: 'Ось кулака' })
      if (p.withHub >= 1) {
        pts.push({ offset: steeringTip(p), label: 'Сошка' })
        const spindleLen = p.hubLength
        pts.push({
          offset: new T.Vector3(0, sign * (hubOriginY + spindleLen), kH * 0.45),
          label: 'Ступица 4×110',
        })
      }
      return withPose(pts)
    }
    case 'skid_plate':
      return [
        { offset: new T.Vector3(0, 0, p.thickness / 2), label: 'Верх' },
        { offset: new T.Vector3(0, 0, -p.thickness / 2), label: 'Низ' },
      ]
    case 'rear_axle': {
      const calRad = p.caliperAngle * DEG
      const calR = p.discDiameter * 0.45 + p.caliperSize * 0.25
      const pts: { offset: T.Vector3; label: string }[] = [
        { offset: new T.Vector3(0, -p.length / 2, 0), label: 'Левый торец' },
        { offset: new T.Vector3(0, p.length / 2, 0), label: 'Правый торец' },
        { offset: new T.Vector3(0, p.sprocketPos, 0), label: 'Звезда (центр)' },
        { offset: new T.Vector3(0, p.sprocketPos, p.sprocketDiameter / 2), label: 'Звезда (верх)' },
        { offset: new T.Vector3(0, p.brakePos, 0), label: 'Тормозной диск' },
        {
          offset: new T.Vector3(Math.cos(calRad) * calR, p.brakePos, Math.sin(calRad) * calR),
          label: 'Штуцер суппорта',
        },
      ]
      if (axleBearingsEnabled(p)) {
        pts.push(
          { offset: new T.Vector3(0, -p.bearingSpan / 2, 0), label: AXLE_BEARING_NODES[0] },
          { offset: new T.Vector3(0, p.bearingSpan / 2, 0), label: AXLE_BEARING_NODES[1] },
        )
      }
      return pts
    }
    case 'rear_swingarm': {
      const l = rearSwingarmLayout(p)
      const deckX = l.hasReinfCross ? (l.frontCrossX + l.reinfCrossX) * 0.5 : l.a0x + (l.axleX - l.a0x) * 0.4
      const deckPt = l.beamAtX(deckX)
      const pts: { offset: T.Vector3; label: string }[] = [
        { offset: new T.Vector3(0, 0, 0), label: 'Ось шарнира (к раме)' },
        { offset: new T.Vector3(0, -l.halfBushing, 0), label: 'Втулка рамы лев.' },
        { offset: new T.Vector3(0, l.halfBushing, 0), label: 'Втулка рамы прав.' },
        ...(p.frameMounts >= 1 ? [{ offset: new T.Vector3(-l.m.earDepth - (p.frameMounts >= 2 ? l.m.plateThick : 0), 0, 0), label: 'База к раме' }] : []),
        { offset: new T.Vector3(deckX + l.upX * l.tubeR, 0, deckPt.z + l.upZ * l.tubeR), label: 'Площадка (верх)' },
        { offset: new T.Vector3(l.axlePosX, 0, l.axleZ), label: 'Ось заднего вала' },
        { offset: new T.Vector3(l.axlePosX, -l.axPt.y, l.axleZ), label: 'Левая опора оси' },
        { offset: new T.Vector3(l.axlePosX, l.axPt.y, l.axleZ), label: 'Правая опора оси' },
      ]
      if (l.rearClose >= 1) {
        pts.push({ offset: new T.Vector3(p.length, 0, p.dropZ), label: 'Задняя балка' })
      }
      if (p.shockOffset > 0) {
        const sPt = l.beamAtX(p.shockOffset)
        const earOff = p.tubeSize * (0.5 + 1.25 * 0.45)
        pts.push(
          { offset: new T.Vector3(p.shockOffset + l.upX * earOff, -sPt.y, sPt.z + l.upZ * earOff), label: 'Ухо аморта лев.' },
          { offset: new T.Vector3(p.shockOffset + l.upX * earOff, sPt.y, sPt.z + l.upZ * earOff), label: 'Ухо аморта прав.' },
        )
      }
      if (l.hasExtraCross) {
        pts.push({
          offset: new T.Vector3(l.extraCrossX + l.upX * l.tubeR, 0, l.extraCrossPt.z + l.upZ * l.tubeR),
          label: 'Доп. поперечина',
        })
      }
      return pts
    }
    case 'pivot_bushing': {
      const m = pivotBushingMetrics(
        p.bushingDiameter,
        p.bushingLength,
        p.mountDepth,
        p.earThickness,
        p.boltDiameter,
        p.sleeveWall ?? 0,
      )
      const pts: { offset: T.Vector3; label: string }[] = [
        { offset: new T.Vector3(0, 0, 0), label: 'Ось шарнира' },
      ]
      const mateStyle = p.mateStyle ?? 0
      if (mateStyle >= 1) {
        const mm = pivotBushingMateMetrics(m, mateStyle, {
          height: p.mateHeight ?? 64,
          width: p.mateWidth ?? 50,
          thickness: p.mateThickness ?? 8,
          offset: p.mateOffset ?? 0,
        })
        const rad = (p.mateAngle ?? 0) * DEG
        pts.push({
          offset: new T.Vector3(mm.endX * Math.cos(rad), 0, mm.endX * Math.sin(rad)),
          label: 'Ответное крепление',
        })
      } else {
        pts.push({ offset: new T.Vector3(m.housingR, 0, 0), label: 'Сварка рычага' })
      }
      if (p.mountStyle >= 1) {
        const baseX = p.mountStyle >= 2 ? m.earDepth + m.plateThick : m.earDepth
        pts.push({ offset: new T.Vector3(-baseX, 0, 0), label: 'База к раме' })
      }
      return pts
    }
    case 'kart_pedal': {
      const side = p.mirror >= 1 ? -1 : 1
      const rad = p.angleDeg * DEG
      const tiltPt = (lx: number, ly: number, lz: number) =>
        new T.Vector3(lx * Math.cos(rad) - lz * Math.sin(rad), ly, lx * Math.sin(rad) + lz * Math.cos(rad))
      const cableZ = Math.max(24, (p.height - p.padHeight * 0.35) * 0.55)
      const padCenterY = side * (p.offsetY + p.padWidth * 0.5)
      const padX = p.armWidth * 0.42
      return [
        { offset: new T.Vector3(0, 0, 0), label: 'Ось шарнира' },
        { offset: new T.Vector3(0, side * Math.max(12, p.boltLength - p.thickness - 8), 0), label: 'Болт к раме' },
        { offset: tiltPt(0, 0, cableZ), label: 'Зацеп троса' },
        { offset: tiltPt(padX + p.thickness * 0.5, padCenterY, p.height), label: 'Центр накладки' },
      ]
    }
  }
}

export function buildAssemblyParts(
  type: AssemblyType,
  p: Record<string, number>,
  fine = false,
): PartMeshSpec[] {
  if (type === 'chain') return chainMesh(p, fine)
  if (type === 'sprocket') return sprocketMesh(p)
  if (type === 'skid_plate') return buildSkidPlateParts(p, fine)
  const seg = fine ? 40 : 26
  if (type === 'pivot_bushing') return buildPivotBushingParts(p, seg)
  if (type === 'kart_pedal') return buildKartPedalParts(p, seg)
  if (type === 'rear_swingarm') return buildRearSwingarmParts(p, seg)
  if (type === 'rear_axle') return buildRearAxleParts(p, seg)
  if (type === 'wheel') return buildWheelParts(p, seg)
  if (type === 'shock') return buildShockParts(p, seg, fine)
  if (type === 'engine') return buildEngineParts(p, seg)
  if (type === 'gearbox') return buildGearboxParts(p, seg)
  if (type === 'fuel_tank') return buildFuelTankParts(p, seg)
  if (type === 'steering') return buildSteeringParts(p, seg)
  if (type === 'cv_joint') return buildCvJointParts(p, seg)
  if (type === 'seat') return buildSeatParts(p, fine)
  if (type === 'pedals') return buildPedalsParts(p, seg)
  if (type === 'brake') return buildBrakeParts(p, seg)
  if (type === 'battery') return buildBatteryParts(p)
  if (type === 'light') return buildLightParts(p, seg)
  if (type === 'a_arm') return buildWishboneParts(p, seg)
  return buildBracketParts(p, seg)
}
