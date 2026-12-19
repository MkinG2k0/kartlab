import { Blocks, FlipHorizontal2, Pencil } from 'lucide-react'
import { fmt, type SceneObject, type Part } from '@/entities/project'
import { getCatalogEntry, objectSize } from '@/entities/project/catalog'
import { axes } from '@/shared/lib/viewport'

type Props = {
  singleObj: SceneObject
  parts: Part[]
  mirrorPeerName: string | undefined
  rename: () => void
  onOpenCustomBuilder: (id?: string) => void
  unlinkSymmetry: () => void
}

export function ObjectIdentityInspector({
  singleObj,
  parts,
  mirrorPeerName,
  rename,
  onOpenCustomBuilder,
  unlinkSymmetry,
}: Props) {
  const entry = getCatalogEntry(singleObj.type, singleObj.customId)
  const [sx, sy, sz] = objectSize(singleObj, parts)
  return (
    <section className="ins-name">
      <div className="obj-meta-row">
        <span
          className={
            'cat-badge' +
            (singleObj.category === 'object' || singleObj.category === 'custom' ? ' is-object' : '')
          }
        >
          {singleObj.category === 'primitive'
            ? 'Примитив'
            : singleObj.category === 'custom'
              ? 'Свой объект'
              : 'Объект'}
        </span>
        <span className="obj-type-label">{entry.label}</span>
      </div>
      <button onClick={rename}>
        <span>{singleObj.name}</span>
        <Pencil />
      </button>
      <div className="obj-size-line">
        <span>Габариты:</span>
        <b>
          {fmt(sx, 1)} × {fmt(sy, 1)} × {fmt(sz, 1)} мм
        </b>
      </div>
      {singleObj.type === 'custom' && singleObj.customId && (
        <button
          type="button"
          className="btn wide mt-2"
          title="Изменить шаблон в конструкторе объектов (обновится во всех проектах)"
          onClick={() => onOpenCustomBuilder(singleObj.customId)}
        >
          <Blocks size={16} />
          Редактировать шаблон
        </button>
      )}
      {singleObj.mirror && (
        <div className="sym-link-box">
          <span>
            Симметрия ({axes[singleObj.mirror.axis]}): {mirrorPeerName ?? ''}
          </span>
          <button className="btn wide" onClick={unlinkSymmetry}>
            <FlipHorizontal2 />
            Отвязать симметрию
          </button>
        </div>
      )}
    </section>
  )
}
