import { Blocks, Box, PenTool, Shapes, Slash, Spline } from 'lucide-react'
import { type AddModalTab } from '../AddObjectModal'
import { type Tool } from '../../lib/view'

type Props = {
  switchTool: (tool: Tool) => void
  add: (tab: AddModalTab) => void
}

export function ConstructionInspector({ switchTool, add }: Props) {
  return (
    <>
      <section>
        <h3>Построение</h3>
        <button className="btn wide" onClick={() => switchTool('pen')}>
          <PenTool />
          Перо <kbd>P</kbd>
        </button>
        <button className="btn wide" onClick={() => switchTool('line')}>
          <Slash />
          Линия <kbd>L</kbd>
        </button>
        <button className="btn wide" onClick={() => switchTool('curve')}>
          <Spline />
          Кривая Безье <kbd>B</kbd>
        </button>
      </section>
      <section>
        <h3>Примитивы и объекты</h3>
        <button className="btn wide" onClick={() => add('primitive')}>
          <Shapes />
          Примитивы <kbd>O</kbd>
        </button>
        <button className="btn wide" onClick={() => add('object')}>
          <Box />
          Объекты
        </button>
        <button className="btn wide" onClick={() => add('custom')}>
          <Blocks />
          Свои объекты
        </button>
        <button className="btn wide" onClick={() => add('route')}>
          <Spline />
          Магистрали и провода
        </button>
      </section>
    </>
  )
}
