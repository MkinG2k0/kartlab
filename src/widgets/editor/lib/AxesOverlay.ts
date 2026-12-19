import * as T from 'three'
import { axes } from '@/shared/lib/viewport'

type AxisBubble = { axis: number; sign: 1 | -1 }
type AxisHit = AxisBubble & { x: number; y: number; z: number }

type AxisNavigation = {
  orbit(delta: T.Vector2): void
  orientAxis(axis: number, sign: 1 | -1): void
}

// The overlay owns its hit regions, hover/drag state and DOM subscriptions.
// The active camera quaternion is read at draw time; camera commands are routed through View.
export class AxesOverlay {
  private hoveredAxis?: AxisBubble
  private gizmoHits: AxisHit[] = []
  private gizmoDown?: { from: T.Vector2; last: T.Vector2; moved: boolean }

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly orientation: () => T.Quaternion,
    private readonly navigation: AxisNavigation,
  ) {
    this.canvas.addEventListener('pointerdown', this.gizmoPress)
    this.canvas.addEventListener('pointermove', this.gizmoMove)
    this.canvas.addEventListener('pointerup', this.gizmoUp)
    this.canvas.addEventListener('pointerleave', this.gizmoLeave)
  }

  destroy() {
    this.canvas.removeEventListener('pointerdown', this.gizmoPress)
    this.canvas.removeEventListener('pointermove', this.gizmoMove)
    this.canvas.removeEventListener('pointerup', this.gizmoUp)
    this.canvas.removeEventListener('pointerleave', this.gizmoLeave)
  }

  private gizmoCoords(e: PointerEvent) {
    const r = this.canvas.getBoundingClientRect()
    return new T.Vector2(((e.clientX - r.left) / r.width) * 180, ((e.clientY - r.top) / r.height) * 180)
  }
  private hitAxisBubble(p: T.Vector2) {
    for (let i = this.gizmoHits.length - 1; i >= 0; i--) {
      const h = this.gizmoHits[i]
      if (Math.hypot(p.x - h.x, p.y - h.y) <= 18) return { axis: h.axis, sign: h.sign }
    }
    return undefined
  }
  private gizmoPress = (e: PointerEvent) => {
    if (e.button !== 0) return
    e.stopPropagation()
    this.canvas.setPointerCapture(e.pointerId)
    const p = this.gizmoCoords(e)
    this.gizmoDown = { from: p.clone(), last: p.clone(), moved: false }
  }
  private gizmoMove = (e: PointerEvent) => {
    const p = this.gizmoCoords(e)
    if (this.gizmoDown) {
      const delta = p.clone().sub(this.gizmoDown.last)
      this.gizmoDown.last.copy(p)
      if (p.distanceTo(this.gizmoDown.from) > 4) this.gizmoDown.moved = true
      if (this.gizmoDown.moved) {
        this.navigation.orbit(delta.multiplyScalar(1.2))
        this.hoveredAxis = undefined
        this.draw()
      }
      return
    }
    const hit = this.hitAxisBubble(p)
    const changed = hit?.axis !== this.hoveredAxis?.axis || hit?.sign !== this.hoveredAxis?.sign
    this.hoveredAxis = hit
    const labels = [
      ['Слева (-X)', 'Справа (+X)'],
      ['Спереди (-Y)', 'Сзади (+Y)'],
      ['Снизу (-Z)', 'Сверху (+Z)'],
    ]
    this.canvas.title = hit ? labels[hit.axis][hit.sign > 0 ? 1 : 0] : 'Повернуть вид · Оси'
    this.canvas.style.cursor = hit ? 'pointer' : 'grab'
    if (changed) this.draw()
  }
  private gizmoUp = (e: PointerEvent) => {
    if (!this.gizmoDown) return
    const { moved } = this.gizmoDown
    this.gizmoDown = undefined
    if (!moved) {
      const hit = this.hitAxisBubble(this.gizmoCoords(e))
      if (hit) this.navigation.orientAxis(hit.axis, hit.sign)
    }
  }
  private gizmoLeave = () => {
    this.gizmoDown = undefined
    if (this.hoveredAxis) {
      this.hoveredAxis = undefined
      this.draw()
    }
  }
  draw() {
    const c = this.canvas.getContext('2d')!
    c.clearRect(0, 0, 180, 180)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    if (this.hoveredAxis || this.gizmoDown) {
      c.beginPath()
      c.arc(90, 90, 84, 0, Math.PI * 2)
      c.fillStyle = '#ffffff10'
      c.fill()
    }
    const inv = this.orientation().clone().invert()
    const items: AxisHit[] = []
    for (let axis = 0; axis < 3; axis++) {
      for (const sign of [1, -1] as const) {
        const dir = new T.Vector3().setComponent(axis, 1).multiplyScalar(sign).applyQuaternion(inv)
        items.push({ axis, sign, x: 90 + dir.x * 62, y: 90 - dir.y * 62, z: dir.z })
      }
    }
    items.sort((a, b) => a.z - b.z)
    this.gizmoHits = items
    const colors = ['#ef7372', '#61cf94', '#73aaff']
    for (const { axis, sign, x, y } of items) {
      const hovered = this.hoveredAxis?.axis === axis && this.hoveredAxis?.sign === sign
      const col = colors[axis]
      c.strokeStyle = col
      c.globalAlpha = sign > 0 ? 1 : hovered ? 0.9 : 0.45
      c.lineWidth = sign > 0 ? 4 : 2
      c.beginPath()
      c.moveTo(90, 90)
      c.lineTo(x, y)
      c.stroke()
      c.globalAlpha = 1
      if (sign > 0) {
        c.beginPath()
        c.arc(x, y, hovered ? 17 : 15, 0, Math.PI * 2)
        c.fillStyle = col
        c.fill()
        if (hovered) {
          c.strokeStyle = '#ffffff'
          c.lineWidth = 2.5
          c.stroke()
        }
        c.font = 'bold 22px Arial'
        c.fillStyle = '#101114'
        c.fillText(axes[axis], x, y + 1)
      } else {
        c.beginPath()
        c.arc(x, y, hovered ? 14 : 10, 0, Math.PI * 2)
        c.fillStyle = '#181a20'
        c.fill()
        c.strokeStyle = hovered ? '#ffffff' : col
        c.lineWidth = hovered ? 2.5 : 2.2
        c.stroke()
        if (hovered) {
          c.font = 'bold 14px Arial'
          c.fillStyle = col
          c.fillText('-' + axes[axis], x, y + 1)
        }
      }
    }
  }
}
