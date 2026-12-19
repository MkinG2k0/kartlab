import * as T from 'three'
import {
  chainCircle,
  endLabel,
  endPoints,
  linkedObjectNodes,
  pinAt,
  twoPoint,
  vec,
  type CustomSnapPoint,
  type ObjectLink,
  type Part,
  type Path,
  type PinGroup,
  type SceneObject,
} from '@/entities/project'
import { objectSnapPoints } from '@/entities/project/catalog'
import { objectHasNodeHandles, objectNodeHandles, release } from '@/entities/project/geometry'
import { dot, line, ring } from './viewPrimitives'

type HandleState = {
  moveTarget: 'part' | 'node'
  active: number
  activeCornerId?: string
  selectedNodes?: Set<number>
  pins: PinGroup[]
  links: ObjectLink[]
}
type PenMarkers = (path: Path, group: T.Group, active: number, selectedNodes?: Set<number>) => void

/** Kept outside the part/object cache: helpers are rebuilt for each focused edit. */
export class ViewSelectionLayer {
  readonly handles = new T.Group()
  readonly constructionMarks = new T.Group()

  reset(points: readonly CustomSnapPoint[] = []) {
    release(this.handles)
    release(this.constructionMarks)
    for (const point of points) dot(vec(point.pos), this.constructionMarks, '#63ecbf', -1)
  }

  showPart(p: Part, state: HandleState, penMarkers: PenMarkers) {
    p.pts.forEach((pt, i) => {
      if (pinAt(state.pins, p.id, i)) ring(vec(pt), this.handles, '#59efb4')
    })
    if (p.knots) {
      penMarkers(
        { ...p, knots: p.knots },
        this.handles,
        state.active,
        state.moveTarget === 'node' ? state.selectedNodes : undefined,
      )
      for (const c of p.corners ?? []) {
        if (c.start < 0 || c.start + c.count > p.pts.length) continue
        const isEditing = state.activeCornerId === c.id
        if (c.mode === 'cut') {
          ring(vec(c.origin), this.handles, isEditing ? '#63ecff' : '#ff9f43')
        } else {
          const origV = vec(c.origin)
          const t1 = vec(p.pts[c.start])
          const t2 = vec(p.pts[c.start + c.count - 1])
          this.handles.add(line([t1, origV], '#ff9f43', true), line([origV, t2], '#ff9f43', true))
          dot(origV, this.handles, isEditing ? '#63ecff' : '#ff9f43', -1)
        }
      }
      return
    }
    const pts = p.pts.map(vec)
    if (pts.length === 4) {
      this.handles.add(line(pts.slice(0, 2), '#fff4bf', true), line(pts.slice(2), '#fff4bf', true))
    }
    pts.forEach((v, i) =>
      dot(
        v,
        this.handles,
        state.moveTarget === 'node' && (i === state.active || state.selectedNodes?.has(i))
          ? '#63ecff'
          : i === 0 || i === pts.length - 1
            ? '#ffffff'
            : '#ffca28',
        i,
      ),
    )
  }

  showObject(o: SceneObject, parts: Part[], state: HandleState) {
    const linkedNodes = linkedObjectNodes(state.links, o)
    if (twoPoint(o)) {
      dot(vec(o.pos), this.handles, state.moveTarget !== 'node' ? '#ffffff' : '#63ecff', -1)
      const [bot, top] = endPoints(o)
      const eyeEntries: [T.Vector3, number, string][] = [
        [bot, 0, endLabel(o, 0)],
        [top, 1, endLabel(o, 1)],
      ]
      for (const [pt, idx, lbl] of eyeEntries) {
        dot(
          pt,
          this.handles,
          state.moveTarget === 'node' && state.active === idx ? '#ffffff' : '#ffca28',
          idx,
        )
        if (o.type === 'chain') {
          const circle = chainCircle(o, pt, idx)
          this.handles.add(line(circle, linkedNodes.has(lbl) ? '#59efb4' : '#ffca28', true))
        }
        if (linkedNodes.has(lbl)) ring(pt, this.handles, '#59efb4')
      }
    } else if (objectHasNodeHandles(o)) {
      const editable = objectNodeHandles(o, parts)
      const editableLabels = new Set(editable.map((h) => h.label))
      editable.forEach((h, idx) => {
        const lit = state.moveTarget === 'node' && state.active === idx
        dot(h.point, this.handles, lit ? '#63ecff' : '#ffca28', idx)
        if (linkedNodes.has(h.label)) ring(h.point, this.handles, '#59efb4')
      })
      for (const sp of objectSnapPoints(o, parts)) {
        if (editableLabels.has(sp.label) || sp.label === 'Центр') continue
        dot(sp.point, this.handles, '#ffca28', -1)
        if (linkedNodes.has(sp.snapId ?? sp.label)) ring(sp.point, this.handles, '#59efb4')
      }
    } else {
      for (const sp of objectSnapPoints(o, parts)) {
        dot(sp.point, this.handles, sp.label === 'Центр' ? '#63ecff' : '#ffca28', -1)
        if (linkedNodes.has(sp.snapId ?? sp.label)) ring(sp.point, this.handles, '#59efb4')
      }
    }
  }
}
