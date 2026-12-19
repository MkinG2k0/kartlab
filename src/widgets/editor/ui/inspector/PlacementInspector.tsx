import { Shapes, X } from 'lucide-react'
import { type SceneObject, type Coord } from '@/entities/project'
import { getCatalogEntry } from '@/entities/project/catalog'
import { Points } from '../EditorFields'

type Props = {
  placing: Omit<SceneObject, 'id' | 'pos'>
  custom: Coord
  setCustom: (coordinates: Coord) => void
  place: () => void
  reset: () => void
}

export function PlacementInspector({ placing, custom, setCustom, place, reset }: Props) {
  return (
    <>
      <section className="ins-name">
        <div className="obj-head">
          <span
            className={
              'cat-badge' +
              (placing.category === 'object' || placing.category === 'custom' ? ' is-object' : '')
            }
          >
            {placing.category === 'primitive'
              ? 'Примитив'
              : placing.category === 'custom'
                ? 'Свой объект'
                : 'Объект'}
          </span>
          <strong>{placing.name}</strong>
        </div>
        <p>{getCatalogEntry(placing.type, placing.customId).label}</p>
      </section>
      <section>
        <h3>Координаты точки</h3>
        <Points a={custom} set={setCustom} />
        <button className="btn wide primary" onClick={place}>
          <Shapes />
          Поставить точку
        </button>
        <button className="btn wide" onClick={reset}>
          <X />
          Отменить
        </button>
        <p>Щёлкните в 3D-сцене для размещения элемента или введите точные координаты.</p>
      </section>
    </>
  )
}
