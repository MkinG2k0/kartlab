import { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { Eye, Focus } from 'lucide-react'
import { Modal } from '@/shared/ui'
import { fmt, vec, type Coord, type Part, type Project } from '@/entities/project'
import type { CutMesh } from '@/entities/project/geometry'
import {
  buildNotchCutHighlight,
  buildPieceCutHighlight,
  iso,
  lighting,
  member,
  release,
  tube,
  type PieceEndCuts,
} from '@/entities/project/geometry'
import { formatCutAngle, type CutEnd, type CutInstance, type CutPiece, type PartReport } from '@/features/manufacturing'

type Props = {
  project: Project
  cuts: Map<string, CutMesh>
  partReport: PartReport
  piece?: CutPiece
  close: () => void
}

function pickCutColor(partColor?: string) {
  const c = new T.Color(partColor || '#ffbe18')
  return c.r > 0.65 && c.g < 0.48 && c.b < 0.48 ? '#00e5ff' : '#ff3b5c'
}

function isCutEndHighlighted(end: CutEnd) {
  return end.kind !== 'square' || Boolean(end.note)
}

function pieceInstances(pc: CutPiece): CutInstance[] {
  if (pc.extraInstances?.length) {
    return [
      { pts: pc.pts, up: pc.up, startPlane: pc.start.plane, endPlane: pc.end.plane },
      ...pc.extraInstances,
    ]
  }
  return [
    { pts: pc.pts, up: pc.up, startPlane: pc.start.plane, endPlane: pc.end.plane },
    ...(pc.extraPts ?? []).map((pts) => ({ pts, up: pc.up })),
  ]
}

function cutPlaneKey(pt: Coord, plane: Coord) {
  const q = (v: number) => Math.round(v * 10)
  let [nx, ny, nz] = plane
  const sign = nx < -1e-4 || (Math.abs(nx) <= 1e-4 && (ny < -1e-4 || (Math.abs(ny) <= 1e-4 && nz < 0))) ? -1 : 1
  nx *= sign
  ny *= sign
  nz *= sign
  return `${q(pt[0])},${q(pt[1])},${q(pt[2])}|${Math.round(nx * 1000)},${Math.round(ny * 1000)},${Math.round(nz * 1000)}`
}

function dimMesh(mesh: T.Object3D, opacity = 0.14) {
  mesh.traverse((child) => {
    if (
      child instanceof T.Mesh &&
      (child.material instanceof T.MeshPhongMaterial || child.material instanceof T.MeshStandardMaterial)
    ) {
      child.material.transparent = true
      child.material.opacity = opacity
      child.material.depthWrite = false
      child.material.emissive.setHex(0x000000)
    }
    if (child instanceof T.LineSegments && child.material instanceof T.LineBasicMaterial) {
      child.material.opacity = 0.08
    }
  })
}

export function PartPreviewModal({ project, cuts, partReport, piece, close }: Props) {
  const hostRef = useRef<HTMLDivElement>(null)
  const resetRef = useRef<() => void>(() => {})
  const [showFrame, setShowFrame] = useState(true)

  const visibleParts = project.parts.filter((p) => !p.hidden)
  const targetPart = visibleParts.find((p) => p.id === partReport.id)
  const cutColor = pickCutColor(targetPart?.color)
  const hasCutHighlights = piece
    ? isCutEndHighlighted(piece.start) || isCutEndHighlighted(piece.end)
    : partReport.pieces.some((pc) => isCutEndHighlighted(pc.start) || isCutEndHighlighted(pc.end))

  useEffect(() => {
    const el = hostRef.current
    if (!el) return
    const width = el.clientWidth || 760
    const height = el.clientHeight || 440

    const renderer = new T.WebGLRenderer({ antialias: true, alpha: false })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(width, height)
    renderer.setClearColor(0x121418, 1)
    el.innerHTML = ''
    el.appendChild(renderer.domElement)

    const scene = new T.Scene()
    lighting(scene)

    const camera = new T.PerspectiveCamera(36, width / height, 1, 50000)
    camera.up.set(0, 0, 1)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.screenSpacePanning = true

    const root = new T.Group()
    scene.add(root)

    const targetIds = new Set([partReport.id, ...(partReport.peerId ? [partReport.peerId] : [])])
    const targetGroup = new T.Group()
    root.add(targetGroup)

    const hasSpecificMultiPiece = Boolean(piece && targetPart && partReport.pieces.length > 1)

    for (const p of visibleParts) {
      const isTarget = targetIds.has(p.id)
      if (!isTarget && !showFrame) continue
      if (isTarget && hasSpecificMultiPiece) {
        if (!showFrame) continue
        const mesh = member(p, false, cuts.get(p.id))
        dimMesh(mesh, 0.16)
        root.add(mesh)
        continue
      }
      const mesh = member(p, false, cuts.get(p.id))
      if (isTarget) {
        if (mesh.material instanceof T.MeshPhongMaterial) {
          mesh.material.emissive.setHex(0x1c222e)
        }
        targetGroup.add(mesh)
      } else {
        dimMesh(mesh, 0.14)
        root.add(mesh)
      }
    }

    const pieceGroup = new T.Group()
    const targetCutMeshes = [
      cuts.get(partReport.id),
      ...(partReport.peerId ? [cuts.get(partReport.peerId)] : []),
    ].filter((cm): cm is CutMesh => Boolean(cm))

    const addEndHighlights = (
      host: T.Group,
      segPart: Part,
      endCuts: PieceEndCuts,
      pc: CutPiece,
      inst: CutInstance,
      showStart: boolean,
      showEnd: boolean,
    ) => {
      const startPlane = showStart && inst.startPlane ? true : false
      const endPlane = showEnd && inst.endPlane ? true : false
      if (startPlane || endPlane) {
        host.add(
          buildPieceCutHighlight(segPart, endCuts, {
            start: startPlane,
            end: endPlane,
            color: cutColor,
            fine: true,
          }),
        )
      }
      if (showStart && (pc.start.kind === 'notch' || (pc.start.kind === 'miter' && !inst.startPlane && pc.start.contour))) {
        const dirStart = vec(inst.pts[1]).sub(vec(inst.pts[0])).normalize()
        for (const cm of targetCutMeshes) {
          const g = buildNotchCutHighlight(cm, inst.pts[0], dirStart, segPart, pc.start.deltaLen, pc.centerLength, cutColor)
          if (g.children.length) {
            host.add(g)
            break
          }
        }
      }
      if (showEnd && (pc.end.kind === 'notch' || (pc.end.kind === 'miter' && !inst.endPlane && pc.end.contour))) {
        const dirEnd = vec(inst.pts.at(-2)!).sub(vec(inst.pts.at(-1)!)).normalize()
        for (const cm of targetCutMeshes) {
          const g = buildNotchCutHighlight(
            cm,
            inst.pts.at(-1)!,
            dirEnd,
            segPart,
            pc.end.deltaLen,
            pc.centerLength,
            cutColor,
          )
          if (g.children.length) {
            host.add(g)
            break
          }
        }
      }
    }

    if (hasSpecificMultiPiece && piece && targetPart) {
      pieceInstances(piece).forEach((inst, idx) => {
        const segPart: Part = {
          ...targetPart,
          id: 'preview-piece-' + idx,
          pts: inst.pts,
          knots: undefined,
          closed: false,
          up: inst.up ?? targetPart.up,
        }
        const endCuts: PieceEndCuts = {
          start: { plane: inst.startPlane, gap: piece.start.gap },
          end: { plane: inst.endPlane, gap: piece.end.gap },
        }
        const segGeo = tube(segPart, true, endCuts)
        const segMesh = new T.Mesh(
          segGeo,
          new T.MeshPhongMaterial({
            color: targetPart.color,
            shininess: 27,
            specular: 0x555555,
            side: T.DoubleSide,
            emissive: 0x1c222e,
          }),
        )
        if (!segPart.round) {
          segMesh.add(
            new T.LineSegments(
              new T.EdgesGeometry(segGeo, 42),
              new T.LineBasicMaterial({ color: 0xfffaff, transparent: true, opacity: 0.28 }),
            ),
          )
        }
        pieceGroup.add(segMesh)
        addEndHighlights(
          pieceGroup,
          segPart,
          endCuts,
          piece,
          inst,
          isCutEndHighlighted(piece.start),
          isCutEndHighlighted(piece.end),
        )
      })
      root.add(pieceGroup)
    } else if (targetPart) {
      const seenPlanes = new Set<string>()
      const piecesToHighlight = piece ? [piece] : partReport.pieces
      for (const pc of piecesToHighlight) {
        for (const inst of pieceInstances(pc)) {
          const segPart: Part = {
            ...targetPart,
            pts: inst.pts,
            knots: undefined,
            closed: false,
            up: inst.up ?? targetPart.up,
          }
          const endCuts: PieceEndCuts = {
            start: { plane: inst.startPlane, gap: pc.start.gap },
            end: { plane: inst.endPlane, gap: pc.end.gap },
          }
          let showStart = isCutEndHighlighted(pc.start)
          let showEnd = isCutEndHighlighted(pc.end)
          if (showStart && inst.startPlane) {
            const key = cutPlaneKey(inst.pts[0], inst.startPlane)
            if (seenPlanes.has(key)) showStart = false
            else seenPlanes.add(key)
          }
          if (showEnd && inst.endPlane) {
            const key = cutPlaneKey(inst.pts.at(-1)!, inst.endPlane)
            if (seenPlanes.has(key)) showEnd = false
            else seenPlanes.add(key)
          }
          addEndHighlights(targetGroup, segPart, endCuts, pc, inst, showStart, showEnd)
        }
      }
    }

    function focusCamera() {
      const box = new T.Box3()
      const focusTarget = pieceGroup.children.length ? pieceGroup : targetGroup.children.length ? targetGroup : root
      box.setFromObject(focusTarget)
      if (box.isEmpty()) box.setFromObject(root)
      const center = box.getCenter(new T.Vector3())
      const size = box.getSize(new T.Vector3())
      const radius = Math.max(size.length() * 0.5, 80)
      const dist = Math.max(radius / Math.sin(((camera.fov * Math.PI) / 180) * 0.5) * 1.15, 260)
      camera.position.copy(center).addScaledVector(iso, -dist)
      controls.target.copy(center)
      controls.update()
    }

    resetRef.current = focusCamera
    focusCamera()

    const onResize = () => {
      const w = el.clientWidth,
        h = el.clientHeight
      if (!w || !h) return
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    }
    const ro = new ResizeObserver(onResize)
    ro.observe(el)

    let raf = 0
    const tick = () => {
      raf = requestAnimationFrame(tick)
      controls.update()
      renderer.render(scene, camera)
    }
    tick()

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      controls.dispose()
      release(scene)
      renderer.dispose()
    }
  }, [project, cuts, partReport, piece, showFrame, cutColor])

  return (
    <Modal title={piece ? `${partReport.name} · часть #${piece.index}` : partReport.name} close={close} wide>
      <div className="preview-modal">
        <div className="preview-meta">
          <span className="report-badge">{partReport.profile}</span>
          {piece ? (
            <>
              <span className="report-badge parts">
                Длина: {fmt(piece.cutLength, 1)} мм{piece.qty > 1 ? ` · ×${piece.qty} шт.` : ''}
              </span>
              <span className="report-badge">Рез 1: {formatCutAngle(piece.start)}</span>
              <span className="report-badge">Рез 2: {formatCutAngle(piece.end)}</span>
            </>
          ) : (
            <span className="report-badge parts">Итого: {fmt(partReport.totalLength, 1)} мм</span>
          )}
          {hasCutHighlights && (
            <span className="report-badge cut-legend">
              <i style={{ background: cutColor }} />
              Область резки
            </span>
          )}
        </div>
        <div className="preview-stage" ref={hostRef} />
        <div className="actions preview-actions">
          <div className="report-todo-controls">
            <button
              type="button"
              className={'btn' + (showFrame ? ' todo-active' : '')}
              onClick={() => setShowFrame((v) => !v)}
            >
              <Eye />
              {showFrame ? 'Вся рама: вкл' : 'Только деталь'}
            </button>
            <button type="button" className="btn" onClick={() => resetRef.current()}>
              <Focus />
              Сбросить вид
            </button>
            <span className="preview-hint">ЛКМ — вращение · ПКМ — сдвиг · Колесо — зум</span>
          </div>
          <button type="button" className="btn primary" onClick={close}>
            Закрыть
          </button>
        </div>
      </div>
    </Modal>
  )
}
