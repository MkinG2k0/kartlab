import { Magnet, Link2, Unlink, X } from 'lucide-react'
import {
  type ObjectLinkNode,
  type SceneObject,
  type Part,
  type Project,
  autoBindObjectLinks,
  objectLinkNodeLabel,
  objectLinksFor,
  removeObjectLink,
  resolveLinkNodePos,
} from '@/entities/project'

type Props = {
  singleObj: SceneObject
  objects: SceneObject[]
  parts: Part[]
  links: Project['links']
  pickMode: string
  setPickMode: (mode: '' | 'linkObject' | 'linkObjectKeepPos') => void
  unbindSelection: () => void
  onLinks: (links: Project['links']) => void
  message: (message: string) => void
}

export function ObjectLinksInspector({
  singleObj,
  objects,
  parts,
  links,
  pickMode,
  setPickMode,
  unbindSelection,
  onLinks,
  message,
}: Props) {
  const objLinks = objectLinksFor(links, singleObj.id)
  return (
    <section>
      <h3>Связи узлов</h3>
      {objLinks.length > 0 ? (
        <div className="linked-parts-chips">
          {objLinks.map((lnk) => {
            const me = lnk.a.id === singleObj.id ? lnk.a : lnk.b
            const other = lnk.a.id === singleObj.id ? lnk.b : lnk.a
            const otherObject = other.kind === 'object' ? objects.find((x) => x.id === other.id) : undefined
            const otherName =
              other.kind === 'object'
                ? (otherObject?.name ?? other.id)
                : (parts.find((x) => x.id === other.id)?.name ?? other.id)
            const otherNode =
              other.kind === 'part'
                ? other.node === 'mid'
                  ? 'Середина'
                  : 'Узел ' + (Number(other.node) + 1)
                : objectLinkNodeLabel(other, otherObject)
            const unavailable = (end: ObjectLinkNode, object?: SceneObject) =>
              object?.type === 'custom' && resolveLinkNodePos(end, objects, parts) === null
            return (
              <span key={lnk.id} className="linked-part-chip">
                <span>
                  {objectLinkNodeLabel(me, singleObj)} ↔ {otherName} · {otherNode}
                  {(unavailable(me, singleObj) || unavailable(other, otherObject)) && ' · точка недоступна'}
                </span>
                <button
                  type="button"
                  title="Удалить связь"
                  aria-label={`Удалить связь ${otherName}`}
                  onClick={() => {
                    const nextLinks = removeObjectLink(links, lnk.id)
                    onLinks(nextLinks.length ? nextLinks : undefined)
                  }}
                >
                  <X size={12} />
                </button>
              </span>
            )
          })}
        </div>
      ) : (
        <p>Включите «Привязка» (S) и перетащите объект за узел к другому узлу, или выберите цель ниже.</p>
      )}
      <button
        type="button"
        className={'btn wide' + (pickMode === 'linkObject' ? ' primary' : '')}
        onClick={() => setPickMode(pickMode === 'linkObject' ? '' : 'linkObject')}
      >
        <Link2 />
        {pickMode === 'linkObject' ? 'Отменить привязку' : 'Привязать к объекту…'}
      </button>
      <button
        type="button"
        className={'btn wide mt-2' + (pickMode === 'linkObjectKeepPos' ? ' primary' : '')}
        onClick={() => setPickMode(pickMode === 'linkObjectKeepPos' ? '' : 'linkObjectKeepPos')}
        title="Привязать объект к выбранному узлу без перемещения (для совместного хода в кинематике)"
      >
        <Link2 />
        {pickMode === 'linkObjectKeepPos' ? 'Отменить привязку' : 'Привязать без сдвига…'}
      </button>
      <button
        type="button"
        className="btn wide mt-2"
        onClick={() => {
          const res = autoBindObjectLinks(objects, parts, links, 60, new Set([singleObj.id]))
          if (!res.added) {
            message('Рядом не найдено совместимых узлов')
            return
          }
          onLinks(res.links)
          message(`Создано связей: ${res.added}`)
        }}
      >
        <Magnet />
        Авто-связать рядом
      </button>
      {objLinks.length > 0 && (
        <button type="button" className="btn wide mt-2" onClick={unbindSelection}>
          <Unlink />
          Отвязать все
        </button>
      )}
    </section>
  )
}
