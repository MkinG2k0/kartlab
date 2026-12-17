import { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { Eye, Focus } from 'lucide-react'
import { Modal } from './ui'
import { fmt, type Part, type Project } from './model'
import type { CutMesh } from './joints'
import { iso, lighting, member, release } from './mesh'
import { formatCutAngle, type CutPiece, type PartReport } from './report'

type Props = {
  project: Project
  cuts: Map<string, CutMesh>
  partReport: PartReport
  piece?: CutPiece
  close: () => void
}

export function PartPreviewModal({ project, cuts, partReport, piece, close }: Props) {
  const hostRef = useRef<HTMLDivElement>(null)
  const resetRef = useRef<() => void>(() => {})
  const [showFrame, setShowFrame] = useState(true)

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

    const visibleParts = project.parts.filter((p) => !p.hidden)
    const targetPart = visibleParts.find((p) => p.id === partReport.id)
    const root = new T.Group()
    scene.add(root)

    const targetIds = new Set([partReport.id, ...(partReport.peerId ? [partReport.peerId] : [])])
    const targetGroup = new T.Group()
    root.add(targetGroup)

    for (const p of visibleParts) {
      const isTarget = targetIds.has(p.id)
      if (!isTarget && !showFrame) continue
      const mesh = member(p, false, cuts.get(p.id))
      if (isTarget) {
        if (mesh.material instanceof T.MeshPhongMaterial) {
          mesh.material.emissive.setHex(0x1c222e)
        }
        targetGroup.add(mesh)
      } else {
        if (mesh.material instanceof T.MeshPhongMaterial) {
          mesh.material.transparent = true
          mesh.material.opacity = 0.14
          mesh.material.depthWrite = false
          mesh.material.emissive.setHex(0x000000)
        }
        mesh.traverse((child) => {
          if (child instanceof T.LineSegments && child.material instanceof T.LineBasicMaterial) {
            child.material.opacity = 0.08
          }
        })
        root.add(mesh)
      }
    }

    // Highlight specific piece (and its symmetric twin(s)) in bright yellow.
    const pieceGroup = new T.Group()
    if (piece && targetPart && (partReport.pieces.length > 1 || piece.extraPts?.length)) {
      const segList = [piece.pts, ...(piece.extraPts ?? [])]
      segList.forEach((pts, idx) => {
        const segPart: Part = {
          ...targetPart,
          id: 'preview-piece-' + idx,
          pts,
          knots: undefined,
          closed: false,
          color: '#ffca28',
          w: targetPart.w + 1.2,
          h: targetPart.h + 1.2,
        }
        const segMesh = member(segPart, false)
        if (segMesh.material instanceof T.MeshPhongMaterial) {
          segMesh.material.emissive.setHex(0x4a3800)
          segMesh.material.transparent = true
          segMesh.material.opacity = 0.92
        }
        pieceGroup.add(segMesh)
      })
      root.add(pieceGroup)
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
  }, [project, cuts, partReport, piece, showFrame])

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
