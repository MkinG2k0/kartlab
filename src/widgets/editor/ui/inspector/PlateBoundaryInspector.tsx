import { Link2, Unlink, X } from 'lucide-react'
import { type SceneObject, type Part } from '@/entities/project'
import { resolveSkidPlateFrame } from '@/entities/project/geometry'

type Props = {
  singleObj: SceneObject
  parts: Part[]
  normParams: SceneObject['params']
  plateFrame: ReturnType<typeof resolveSkidPlateFrame> | null
  isPicking: boolean
  setPicking: (on: boolean) => void
  patchObjects: (changes: Partial<SceneObject>) => void
}

export function PlateBoundaryInspector({
  singleObj,
  parts,
  normParams,
  plateFrame,
  isPicking,
  setPicking,
  patchObjects,
}: Props) {
  const updatePlateLinks = (nextIds: string[]) => {
    const cleanIds = nextIds.filter((id) => parts.some((pt) => pt.id === id && !pt.route))
    const nextObj: SceneObject = {
      ...singleObj,
      sourcePartIds: cleanIds.length ? cleanIds : undefined,
    }
    if (cleanIds.length) {
      const fr = resolveSkidPlateFrame(nextObj, parts)
      patchObjects({ sourcePartIds: nextObj.sourcePartIds, pos: fr.origin, rot: fr.rot })
    } else {
      patchObjects({ sourcePartIds: undefined })
    }
  }
  return (
    <section>
      <h3>Границы по линиям</h3>
      {singleObj.sourcePartIds?.length ? (
        <div className="linked-parts-chips">
          {singleObj.sourcePartIds.map((pid) => {
            const linkedPart = parts.find((pt) => pt.id === pid)
            return (
              <span key={pid} className="linked-part-chip">
                <span>{linkedPart?.name ?? pid}</span>
                <button
                  type="button"
                  title="Убрать границу"
                  aria-label={'Убрать границу ' + (linkedPart?.name ?? pid)}
                  onClick={() => updatePlateLinks(singleObj.sourcePartIds!.filter((id) => id !== pid))}
                >
                  <X size={12} />
                </button>
              </span>
            )
          })}
        </div>
      ) : (
        <p>Линии не привязаны — пластина использует ширину X и длину Y.</p>
      )}
      <button
        type="button"
        className={'btn wide' + (isPicking ? ' primary' : '')}
        onClick={() => setPicking(!isPicking)}
      >
        <Link2 />
        {isPicking ? 'Завершить выбор линий' : 'Указать линии на сцене'}
      </button>
      <select
        className="field route-kind-select mt-2"
        aria-label="Добавить линию или контур"
        value=""
        onChange={(e) => {
          const id = e.target.value
          if (!id) return
          const prev = singleObj.sourcePartIds ?? []
          if (!prev.includes(id)) updatePlateLinks([...prev, id])
        }}
      >
        <option value="">+ Добавить линию / контур</option>
        {parts
          .filter((pt) => !pt.route && !(singleObj.sourcePartIds ?? []).includes(pt.id))
          .map((pt) => (
            <option key={pt.id} value={pt.id}>
              {pt.name}
              {pt.closed ? ' (замкн.)' : ''}
            </option>
          ))}
      </select>
      {Boolean(singleObj.sourcePartIds?.length) && plateFrame && (
        <button
          type="button"
          className="btn wide mt-2"
          onClick={() => {
            patchObjects({
              sourcePartIds: undefined,
              pos: plateFrame.origin,
              rot: plateFrame.rot,
              params: {
                ...normParams,
                w: Math.max(20, Math.round(plateFrame.size[0])),
                d: Math.max(20, Math.round(plateFrame.size[1])),
              },
            })
            if (isPicking) setPicking(false)
          }}
        >
          <Unlink />
          Отвязать линии
        </button>
      )}
    </section>
  )
}
