import * as T from 'three'
import { DEG, cylZ } from './meshPrimitives'
import type { ObjectCatalogEntry, PartMeshSpec } from './contracts'

export const seatCatalogEntry: ObjectCatalogEntry = {
  type: 'seat',
  category: 'object',
  label: 'Сиденье',
  shortDesc: 'Ковш пилота с боковой поддержкой и салазками',
  defaultName: 'Сиденье',
  defaultColor: '#57627a',
  orientation: {
    front: [-1, 0, 0],
    up: [0, 0, 1],
    summary: 'Пилот сидит лицом вперёд (−X), спинка сзади (+X) наклонена назад, салазки снизу (−Z)',
  },
  defaults: {
    width: 410,
    depth: 430,
    backHeight: 580,
    reclineDeg: 18,
    thickness: 60,
  },
  fields: [
    { key: 'width', label: 'Ширина', unit: 'мм', min: 250, max: 700, sliderMin: 280, sliderMax: 600, step: 5 },
    { key: 'depth', label: 'Глубина', unit: 'мм', min: 250, max: 700, sliderMin: 280, sliderMax: 600, step: 5 },
    { key: 'backHeight', label: 'Высота спинки', unit: 'мм', min: 250, max: 900, sliderMin: 300, sliderMax: 800, step: 5 },
    { key: 'reclineDeg', label: 'Наклон спинки', unit: '°', min: 0, max: 45, sliderMin: 0, sliderMax: 45, step: 1 },
    { key: 'thickness', label: 'Толщина подушки', unit: 'мм', min: 25, max: 140, sliderMin: 25, sliderMax: 120, step: 2 },
  ],
}

export function buildSeatParts(p: Record<string, number>, fine: boolean): PartMeshSpec[] {
  const parts: PartMeshSpec[] = []
  const baseZ = -p.backHeight * 0.28
  const cushionL = p.depth * 0.92
  const recRad = p.reclineDeg * DEG
  const shellThick = Math.max(8, p.thickness * 0.24)

  // Smooth XZ spine curve from front knee lip (s=0) -> seat pan -> lumbar -> reclined backrest top (s=1)
  const backStartX = cushionL * 0.36
  const backTopX = backStartX + Math.sin(recRad) * p.backHeight
  const backTopZ = baseZ + Math.cos(recRad) * p.backHeight
  const spineCurve = new T.CatmullRomCurve3([
    new T.Vector3(-cushionL * 0.52, 0, baseZ + p.thickness * 0.45), // front lip up-roll
    new T.Vector3(-cushionL * 0.28, 0, baseZ + p.thickness * 0.14), // thigh depression
    new T.Vector3(cushionL * 0.08, 0, baseZ + p.thickness * 0.08),  // seat pan bottom
    new T.Vector3(backStartX + Math.sin(recRad) * 55, 0, baseZ + p.thickness * 0.45 + 32), // lumbar curve
    new T.Vector3(
      backStartX + Math.sin(recRad) * (p.backHeight * 0.54),
      0,
      baseZ + Math.cos(recRad) * (p.backHeight * 0.54),
    ), // mid back
    new T.Vector3(backTopX, 0, backTopZ), // top arch
  ])

  const rows = fine ? 40 : 28
  const cols = fine ? 28 : 20
  const innerPts: T.Vector3[][] = []
  const outerPts: T.Vector3[][] = []
  const spineDir = new T.Vector3()
  const inNorm = new T.Vector3()

  for (let i = 0; i <= rows; i++) {
    const s = i / rows
    const cPos = spineCurve.getPoint(s)
    spineDir.copy(spineCurve.getTangent(s)).normalize()
    // Forward/upward normal pointing into seat cavity (in XZ plane)
    inNorm.set(-spineDir.z, 0, spineDir.x).normalize()

    // Width taper: wide at hips/thighs, slight waist at ribs, rounded top arch
    const widthMod =
      s < 0.45
        ? 0.94 + 0.06 * Math.sin((s / 0.45) * Math.PI)
        : s < 0.8
          ? 0.94 - 0.1 * Math.sin(((s - 0.45) / 0.35) * Math.PI)
          : 0.92 * Math.cos(((s - 0.8) / 0.2) * (Math.PI * 0.36))
    const halfW = (p.width / 2) * Math.max(0.45, widthMod)

    // Side wrap bolster depth (peaks around thighs/hips & mid-ribs, flattens at top arch)
    const sideWrap =
      s < 0.12
        ? p.thickness * 1.15 * (s / 0.12)
        : s < 0.72
          ? p.thickness * (1.25 + 0.45 * Math.sin(((s - 0.12) / 0.6) * Math.PI))
          : p.thickness * 1.25 * (1 - (s - 0.72) / 0.28)

    const rowIn: T.Vector3[] = []
    const rowOut: T.Vector3[] = []
    for (let j = 0; j <= cols; j++) {
      const u = (j / cols) * 2 - 1 // -1 .. +1
      const au = Math.abs(u)
      const cupForward = Math.pow(au, 2.2) * sideWrap - (1 - au * au) * (p.thickness * 0.2)
      // Slight lip flare outward along Y near very edge for ergonomic roll
      const yPos = u * halfW
      const pIn = cPos.clone().addScaledVector(inNorm, cupForward)
      pIn.y = yPos

      // Lateral outward normal component for flared side wings
      const wingOutY = Math.sign(u) * Math.pow(au, 2.4) * 0.45
      const thickDir = inNorm.clone().multiplyScalar(-1).add(new T.Vector3(0, wingOutY, 0)).normalize()
      const pOut = pIn.clone().addScaledVector(thickDir, shellThick)
      rowIn.push(pIn)
      rowOut.push(pOut)
    }
    innerPts.push(rowIn)
    outerPts.push(rowOut)
  }

  const posArr: number[] = []
  const idxArr: number[] = []
  const stride = cols + 1
  const pushVert = (v: T.Vector3) => posArr.push(v.x, v.y, v.z)
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) pushVert(innerPts[i][j])
  const outerOffset = (rows + 1) * stride
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) pushVert(outerPts[i][j])

  // Inner & outer surfaces
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const a = i * stride + j
      const b = a + 1
      const c = a + stride
      const d = c + 1
      idxArr.push(a, c, b, b, c, d)
      const oa = outerOffset + a
      const ob = outerOffset + b
      const oc = outerOffset + c
      const od = outerOffset + d
      idxArr.push(oa, ob, oc, ob, od, oc)
    }
  }
  // Stitch perimeter rim (front s=0, top s=rows, left j=0, right j=cols)
  for (let j = 0; j < cols; j++) {
    const a0 = j, b0 = j + 1, oa0 = outerOffset + a0, ob0 = outerOffset + b0
    idxArr.push(a0, b0, oa0, b0, ob0, oa0)
    const r0 = rows * stride + j, r1 = r0 + 1, or0 = outerOffset + r0, or1 = outerOffset + r1
    idxArr.push(r0, or0, r1, r1, or0, or1)
  }
  for (let i = 0; i < rows; i++) {
    const l0 = i * stride, l1 = (i + 1) * stride, ol0 = outerOffset + l0, ol1 = outerOffset + l1
    idxArr.push(l0, ol0, l1, l1, ol0, ol1)
    const r0 = i * stride + cols, r1 = (i + 1) * stride + cols, or0 = outerOffset + r0, or1 = outerOffset + r1
    idxArr.push(r0, r1, or0, r1, or1, or0)
  }

  const shellGeo = new T.BufferGeometry()
  shellGeo.setAttribute('position', new T.Float32BufferAttribute(posArr, 3))
  shellGeo.setIndex(idxArr)
  shellGeo.computeVertexNormals()
  parts.push({ geometry: shellGeo, color: 'accent' })

  // 4 recessed mounting bolts in the seat pan floor
  for (const sx of [-0.24, 0.14]) {
    for (const sy of [-0.22, 0.22]) {
      parts.push({
        geometry: cylZ(8, 8, 6, 12),
        color: '#20242c',
        position: [cushionL * sx, p.width * sy, baseZ + p.thickness * 0.08],
      })
    }
  }
  // Bottom slider rails
  for (const sy of [-1, 1]) {
    parts.push({
      geometry: new T.BoxGeometry(cushionL * 0.85, 22, 18),
      color: '#5c6473',
      position: [0, sy * (p.width * 0.25), baseZ - 9],
      showEdges: true,
      edgeAngle: 35,
    })
  }
  return parts
}
