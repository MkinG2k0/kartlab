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
  orientAxis(axis: number, sign: 1 | -1, up?: T.Vector3): void
}

export const cubeArrows = [
  { direction: 'up', x: 0, y: 1 },
  { direction: 'right', x: 1, y: 0 },
  { direction: 'down', x: 0, y: -1 },
  { direction: 'left', x: -1, y: 0 },
] as const

function faceTowards(direction: T.Vector3) {
  return axisCubeFaces.find(({ axis, sign }) => direction.getComponent(axis) * sign > 0.995)
}

// The cube projects native button faces; browser hit testing uses the same geometry users see.
export class AxesOverlay {
  private readonly buttons: HTMLButtonElement[]
  private readonly arrows: HTMLButtonElement[]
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
    this.arrows = Array.from(root.querySelectorAll('button[data-cube-arrow]'))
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
    if (event.target instanceof Element && event.target.closest('[data-cube-arrow]')) return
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
    const arrow = event.target.closest<HTMLButtonElement>('[data-cube-arrow]')
    if (arrow) {
      this.goToNeighbor(Number(arrow.dataset.cubeArrow))
      return
    }
    const target = event.target.closest<HTMLButtonElement>('[data-cube-face]')
    const face = target ? axisCubeFaces[Number(target.dataset.cubeFace)] : undefined
    if (face) this.navigation.orientAxis(face.axis, face.sign)
  }

  private goToNeighbor(index: number) {
    const arrow = cubeArrows[index]
    if (this.view() === '3D' || !arrow) return
    const camera = this.orientation()
    const normal = new T.Vector3(0, 0, 1).applyQuaternion(camera)
    if (!faceTowards(normal)) return
    const face = faceTowards(new T.Vector3(arrow.x, arrow.y, 0).applyQuaternion(camera))
    // Carry the current screen axes around the edge instead of resetting camera roll.
    const up = arrow.y
      ? normal.multiplyScalar(-arrow.y)
      : new T.Vector3(0, 1, 0).applyQuaternion(camera)
    if (face) this.navigation.orientAxis(face.axis, face.sign, up)
  }

  draw() {
    const camera = this.orientation()
    const view = this.view()
    if (view === this.previousView && camera.equals(this.previousOrientation)) return
    this.previousView = view
    this.previousOrientation.copy(camera)

    const inverse = camera.clone().invert()
    const flat = view !== '3D' && !!faceTowards(new T.Vector3(0, 0, 1).applyQuaternion(camera))
    this.arrows.forEach((button, index) => {
      button.hidden = !flat
      if (!flat) return
      const { x, y } = cubeArrows[index]
      const face = faceTowards(new T.Vector3(x, y, 0).applyQuaternion(camera))
      if (face) {
        button.setAttribute('aria-label', face.label)
        button.title = face.label
      }
    })
    for (const [index, face] of axisCubeFaces.entries()) {
      const button = this.buttons[index]
      if (!button) continue
      const worldNormal = new T.Vector3().setComponent(face.axis, face.sign)
      const normal = worldNormal.clone().applyQuaternion(inverse)
      const up = face.axis === 2 ? new T.Vector3(0, 1, 0) : new T.Vector3(0, 0, 1)
      const right = up.clone().cross(worldNormal).applyQuaternion(inverse)
      const down = up.negate().applyQuaternion(inverse)
      button.dataset.visible = String(flat ? normal.z > 0.995 : normal.z > 0.06)
      button.setAttribute(
        'aria-pressed',
        String(view === planesByAxis[face.axis] && normal.z > 0.995),
      )
      button.style.transform = flat ? 'translate(-50%, -50%)' :
        'translate(-50%, -50%) ' +
        `translate(calc(var(--cube-half) * ${normal.x}), calc(var(--cube-half) * ${-normal.y})) ` +
        `matrix(${right.x}, ${-right.y}, ${down.x}, ${-down.y}, 0, 0)`
    }
  }
}
