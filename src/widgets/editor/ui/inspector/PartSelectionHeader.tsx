import { FlipHorizontal2, Link2, Magnet, Pencil, Scissors, Unlink } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import type { Symmetry } from '@/entities/project'
import { axes } from '@/shared/lib/viewport'
import { PartLengthField } from './PartLengthField'

type Props = {
  name: string
  rename?: () => void
  length?: ComponentProps<typeof PartLengthField>
  joining?: {
    openJoints: () => void
    join: () => void
    cornerActions: ReactNode
  }
  symmetry?: {
    axis?: Symmetry['axis']
    peerName?: string
    continuous: boolean
    snap?: () => void
    merge?: () => void
    unlink: () => void
  }
  unbind?: () => void
}

export function PartSelectionHeader({ name, rename, length, joining, symmetry, unbind }: Props) {
  return (
    <section className="ins-name">
      <button disabled={!rename} onClick={rename}>
        <span>{name}</span>
        {rename && <Pencil />}
      </button>
      {length && <PartLengthField {...length} />}
      {joining && (
        <>
          <button className="btn wide" onClick={joining.openJoints}>
            <Scissors />
            Обработать стык
          </button>
          <button className="btn wide" onClick={joining.join}>
            <Link2 />
            Соединить в контур
          </button>
          {joining.cornerActions}
          <p>Сечение должно совпадать. Цвет и группа сохранятся от первой детали в дереве.</p>
        </>
      )}
      {symmetry && (
        <div className="sym-link-box">
          <span>
            {symmetry.axis !== undefined
              ? 'Симметрия (' + axes[symmetry.axis] + '): ' + (symmetry.peerName ?? '')
              : 'Есть связанные по симметрии детали'}
          </span>
          {symmetry.snap && (
            <button className="btn wide" onClick={symmetry.snap}>
              <Magnet />
              Привязать узел к оси симметрии
            </button>
          )}
          {symmetry.continuous ? (
            <small>Цельная деталь на плоскости зеркала. Зеркальное редактирование остаётся.</small>
          ) : symmetry.merge && (
            <button className="btn wide" onClick={symmetry.merge} title="Сливает контуры и снимает зеркальную связь">
              <Link2 />
              Слить контуры без симметрии
            </button>
          )}
          <button className="btn wide" onClick={symmetry.unlink}>
            <FlipHorizontal2 />
            Отвязать симметрию
          </button>
        </div>
      )}
      {unbind && (
        <button className="btn wide" onClick={unbind}>
          <Unlink />
          Разделить привязку
        </button>
      )}
    </section>
  )
}
