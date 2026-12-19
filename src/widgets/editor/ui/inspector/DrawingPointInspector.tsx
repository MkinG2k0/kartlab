import { PenTool, Slash, Spline } from 'lucide-react'
import type { Coord } from '@/entities/project'
import type { Tool } from '../../lib/view'
import { Points } from '../EditorFields'

type Props = {
  tool: Exclude<Tool, 'select'>
  coords: Coord
  setCoords: (coords: Coord) => void
  place: () => void
}

export function DrawingPointInspector({ tool, coords, setCoords, place }: Props) {
  const Drawing = tool === 'pen' ? PenTool : tool === 'curve' ? Spline : Slash
  return (
    <section>
      <h3>Координаты точки</h3>
      <Points a={coords} set={setCoords} />
      <button className="btn wide" onClick={place}>
        <Drawing />
        Поставить точку
      </button>
      <p>
        {tool === 'pen'
          ? 'Каждая точка добавляет узел.'
          : tool === 'line'
            ? 'Поставьте начало и конец отрезка.'
            : 'Поставьте начало и конец, затем две точки изгиба.'}{' '}
        Можно также щёлкнуть по сетке.
      </p>
    </section>
  )
}
