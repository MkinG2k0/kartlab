import { Crosshair } from 'lucide-react'
import {
  fmt,
  type ObjectLink,
  type ObjectLinkNode,
  type SceneObject,
  vec,
  xyz,
  type Project,
  chainEnds,
  fitChain,
  sprocketNode,
  addObjectLink,
} from '@/entities/project'
import { centers, outerFactor, pitchDiameter } from '@/entities/project/catalog'
import { analyzeChainDiagnostics, formatChainDiagnostic } from '@/features/inspect-project'
import { type MoveTarget } from '../../lib/view'
import { Points } from '../EditorFields'

type Props = {
  singleObj: SceneObject
  normParams: SceneObject['params']
  objects: SceneObject[]
  links: Project['links']
  chainMates: (SceneObject | undefined)[]
  moveTarget: MoveTarget
  active: number
  selectNode: (index: number, focus?: boolean) => void
  patchObjects: (changes: Partial<SceneObject>) => void
  onLinks: (links: ObjectLink[]) => void
  reposition: () => void
}

export function DriveInspector({
  singleObj,
  normParams,
  objects,
  links,
  chainMates,
  moveTarget,
  active,
  selectNode,
  patchObjects,
  onLinks,
  reposition,
}: Props) {
  const shaft = objects.find(
    (o) =>
      (o.type === 'gearbox' || o.type === 'engine') &&
      links?.some(
        ({ a, b }) => (a.id === singleObj.id && b.id === o.id) || (b.id === singleObj.id && a.id === o.id),
      ),
  )
  const bindDrive = (node: string, id: string) => {
    const chain = singleObj.type === 'chain'
    const filtered = (links ?? []).filter(({ a, b }) => {
      const [me, other] = a.id === singleObj.id ? [a, b] : [b, a]
      if (me.id !== singleObj.id || me.node !== node) return true
      return !chain && objects.some((o) => o.id === other.id && o.type === 'chain')
    })
    const peer = objects.find((o) => o.id === id)
    if (!peer) return onLinks(filtered)
    const to: ObjectLinkNode = chain
      ? sprocketNode(peer)
      : { kind: 'object', id, node: peer.type === 'engine' ? 'Вал' : 'Посадка звезды' }
    onLinks(addObjectLink(filtered, { kind: 'object', id: singleObj.id, node }, to))
  }
  return (
    <>
      {singleObj.type === 'sprocket' && (
        <div className="drive-panel">
          <h3>Посадка на вал</h3>
          <select
            className="field route-kind-select"
            aria-label="Вал для звезды"
            value={shaft?.id ?? ''}
            onChange={(e) => bindDrive('Центр', e.target.value)}
          >
            <option value="">Свободная звезда</option>
            {objects
              .filter((o) => o.type === 'gearbox' || o.type === 'engine')
              .map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name} · {o.type === 'gearbox' ? 'выход' : 'вал'}
                </option>
              ))}
          </select>
          <p>
            Делительный Ø {fmt(pitchDiameter(normParams.teeth, normParams.pitch))} мм · Наружный Ø{' '}
            {fmt(outerFactor(normParams.teeth) * normParams.pitch)} мм
          </p>
          {shaft && shaft.params.shaftDiameter !== normParams.boreDiameter && (
            <small className="drive-warning">
              Вал Ø {fmt(shaft.params.shaftDiameter)} мм. Проверьте посадочный диаметр.
            </small>
          )}
        </div>
      )}
      {singleObj.type === 'chain' &&
        (() => {
          const points = chainEnds(singleObj)
          const coupled = chainMates[0] && chainMates[1]
          const analysis = analyzeChainDiagnostics({ ...singleObj, params: normParams }, chainMates)
          const path = analysis.path
          const { evenLinks } = path
          return (
            <div className="drive-panel">
              <h3>Центры звёзд</h3>
              <div className="plate-quick-seg">
                {['Вся цепь', ...centers].map((label, i) => (
                  <button
                    type="button"
                    className={
                      (i === 0 ? moveTarget !== 'node' : moveTarget === 'node' && active === i - 1)
                        ? 'on'
                        : ''
                    }
                    key={label}
                    onClick={() => selectNode(i - 1)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {centers.map((label, i) => (
                <div key={label} className="drive-mate">
                  <span className="sub-label">
                    {label} · Ø {fmt(i ? normParams.diameterB : normParams.diameterA)} мм
                  </span>
                  <select
                    className="field route-kind-select"
                    aria-label={'Привязка · ' + label}
                    value={chainMates[i]?.id ?? ''}
                    onChange={(e) => bindDrive(label, e.target.value)}
                  >
                    <option value="">Свободный центр</option>
                    {objects
                      .filter(
                        (o) =>
                          (o.type === 'sprocket' || o.type === 'rear_axle') && o.id !== chainMates[1 - i]?.id,
                      )
                      .map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name} · {o.params.teeth ?? o.params.sprocketTeeth}T
                        </option>
                      ))}
                  </select>
                  {!chainMates[i] && (
                    <div role="group" aria-label={label}>
                      <Points
                        a={xyz(points[i])}
                        set={(coord) => {
                          points[i] = vec(coord)
                          patchObjects(fitChain(singleObj, points[0], points[1]))
                        }}
                      />
                    </div>
                  )}
                </div>
              ))}
              <button type="button" className="btn wide" onClick={reposition}>
                <Crosshair />
                По двум звёздам
              </button>
              <div className="drive-stats">
                <span>
                  Межосевое <b>{fmt(normParams.centerDistance)} мм</b>
                </span>
                <span>
                  Без провиса <b>{fmt(path.minimum)} мм</b>
                </span>
                <span>
                  По контуру <b>{fmt(path.length)} мм</b>
                </span>
                <span>
                  Звеньев ≈ <b>{path.count}</b>
                </span>
                {coupled && (
                  <span>
                    Передаточное число{' '}
                    <b>
                      {fmt(
                        (chainMates[1]!.params.teeth ?? chainMates[1]!.params.sprocketTeeth) /
                          (chainMates[0]!.params.teeth ?? chainMates[0]!.params.sprocketTeeth),
                        1,
                      )}
                    </b>
                  </span>
                )}
              </div>
              <button
                type="button"
                className="btn wide"
                onClick={() =>
                  patchObjects({
                    params: { ...normParams, length: normParams.length ? 0 : evenLinks * normParams.pitch },
                  })
                }
              >
                {normParams.length ? (
                  'Вернуть автоподбор длины'
                ) : (
                  <>
                    Задать {evenLinks} зв. · {fmt(evenLinks * normParams.pitch)} мм
                  </>
                )}
              </button>
              {analysis.diagnostics.map((diagnostic, i) => (
                <small key={i} className="drive-warning" data-code={diagnostic.code}>
                  {formatChainDiagnostic(diagnostic)}
                </small>
              ))}
            </div>
          )
        })()}
    </>
  )
}
