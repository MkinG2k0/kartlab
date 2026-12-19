import * as T from 'three'
import type { CameraView } from '@/shared/lib/viewport'

const planesByAxis = ['YZ', 'XZ', 'XY'] as const
export const axisCubeFaces = [
  { axis: 2, sign: 1, caption: 'Верх', label: 'Сверху (+Z)' },
  { axis: 1, sign: -1, caption: 'Фронт', label: 'Спереди (−Y)' },
  { axis: 0, sign: 1, caption: 'Право', label: 'Справа (+X)' },
  { axis: 2, sign: -1, caption: 'Низ', label: 'Снизу (−Z)' },
  { axis: 1, sign: 1, caption: 'Тыл', label: 'Сзади (+Y)' },
  { axis: 0, sign: -1, caption: 'Лево', label: 'Слева (−X)' },
] as const

type AxisNavigation = {
  orbit(delta: T.Vector2): void
  orientAxis(axis: number, sign: 1 | -1): void
}

const orthographicTilt = new T.Quaternion().setFromEuler(new T.Euler(-0.49, -0.5, 0))

// The cube projects native button faces; browser hit testing uses the same geometry users see.
export class AxesOverlay {
  private readonly buttons: HTMLButtonElement[]
  private readonly previousOrientation = new T.Quaternion(0, 0, 0, 0)
  private previousView?: CameraView
  private down?: { pointer: number; from: T.Vector2; last: T.Vector2; moved: boolean }
  private suppressClick = false

  constructor(
    private readonly root: HTMLDivElement,
    private readonly orientation: () => T.Quaternion,
    private readonly view: () => CameraView,
    private readonly navigation: AxisNavigation,
  ) {
    this.buttons = Array.from(root.querySelectorAll('button[data-cube-face]'))
    root.hidden = false
    root.addEventListener('pointerdown', this.press)
    root.addEventListener('pointermove', this.move)
    root.addEventListener('pointerup', this.release)
    root.addEventListener('pointercancel', this.release)
    root.addEventListener('pointerleave', this.leave)
    root.addEventListener('lostpointercapture', this.lostCapture)
    root.addEventListener('keydown', this.key)
    root.addEventListener('click', this.pick)
  }

  destroy() {
    this.root.removeEventListener('pointerdown', this.press)
    this.root.removeEventListener('pointermove', this.move)
    this.root.removeEventListener('pointerup', this.release)
    this.root.removeEventListener('pointercancel', this.release)
    this.root.removeEventListener('pointerleave', this.leave)
    this.root.removeEventListener('lostpointercapture', this.lostCapture)
    this.root.removeEventListener('keydown', this.key)
    this.root.removeEventListener('click', this.pick)
    this.root.hidden = true
  }

  private point(event: PointerEvent) {
    return new T.Vector2(event.clientX, event.clientY)
  }
  private press = (event: PointerEvent) => {
    if (event.button !== 0 || this.down) return
    this.suppressClick = false
    const point = this.point(event)
    this.down = { pointer: event.pointerId, from: point, last: point.clone(), moved: false }
  }
  private move = (event: PointerEvent) => {
    const down = this.down
    if (!down || down.pointer !== event.pointerId) return
    const point = this.point(event)
    if (!down.moved) {
      if (point.distanceTo(down.from) < 4) return
      down.moved = true
      this.suppressClick = true
      this.root.setPointerCapture(event.pointerId)
      this.root.dataset.dragging = 'true'
    }
    const factor = 216 / Math.max(1, this.root.clientWidth)
    this.navigation.orbit(point.clone().sub(down.last).multiplyScalar(factor))
    down.last.copy(point)
    this.draw()
  }
  private release = (event: PointerEvent) => {
    if (this.down?.pointer !== event.pointerId) return
    this.down = undefined
    delete this.root.dataset.dragging
  }
  private leave = (event: PointerEvent) => {
    if (!this.down?.moved) this.release(event)
  }
  private lostCapture = (event: PointerEvent) => {
    // Touch starts with implicit capture on the face; ignore that face's transfer to the cube.
    if (event.target === this.root) this.release(event)
  }
  private key = (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') event.stopPropagation()
  }
  private pick = (event: MouseEvent) => {
    if (this.suppressClick && event.detail > 0) return
    if (!(event.target instanceof Element)) return
    const target = event.target.closest<HTMLButtonElement>('[data-cube-face]')
    const face = target ? axisCubeFaces[Number(target.dataset.cubeFace)] : undefined
    if (face) this.navigation.orientAxis(face.axis, face.sign)
  }

  draw() {
    const camera = this.orientation()
    const view = this.view()
    if (view === this.previousView && camera.equals(this.previousOrientation)) return
    this.previousView = view
    this.previousOrientation.copy(camera)

    const inverse = camera.clone().invert()
    const projection = view === '3D' ? inverse : inverse.clone().premultiply(orthographicTilt)
    for (const [index, face] of axisCubeFaces.entries()) {
      const button = this.buttons[index]
      if (!button) continue
      const worldNormal = new T.Vector3().setComponent(face.axis, face.sign)
      const normal = worldNormal.clone().applyQuaternion(projection)
      const up = face.axis === 2 ? new T.Vector3(0, 1, 0) : new T.Vector3(0, 0, 1)
      const right = up.clone().cross(worldNormal).applyQuaternion(projection)
      const down = up.negate().applyQuaternion(projection)
      button.dataset.visible = String(normal.z > 0.06)
      button.setAttribute(
        'aria-pressed',
        String(view === planesByAxis[face.axis] && worldNormal.applyQuaternion(inverse).z > 0.995),
      )
      button.style.transform =
        'translate(-50%, -50%) ' +
        `translate(calc(var(--cube-half) * ${normal.x}), calc(var(--cube-half) * ${-normal.y})) ` +
        `matrix(${right.x}, ${-right.y}, ${down.x}, ${-down.y}, 0, 0)`
    }
  }
}
