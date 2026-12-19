import { Check } from 'lucide-react'

type Props = {
  continuing: boolean
  penCount: number
  finish: (closed?: boolean) => void
}

export function PenGuide({ continuing, penCount, finish }: Props) {
  return (
    <section className="pen-guide">
      <h3>{continuing ? 'Продолжение контура' : 'Непрерывная линия'}</h3>
      <p>Щёлкните для угла или потяните мышью для плавного изгиба. Для замыкания нажмите первый узел.</p>
      <button className="btn wide primary" disabled={penCount < 2} onClick={() => finish()}>
        <Check />
        Завершить <kbd>Enter</kbd>
      </button>
      {penCount >= 3 && (
        <button className="btn wide" onClick={() => finish(true)}>
          Замкнуть контур
        </button>
      )}
    </section>
  )
}
