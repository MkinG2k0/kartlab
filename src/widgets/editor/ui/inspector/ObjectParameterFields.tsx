import { type CSSProperties } from 'react'
import { type SceneObject } from '@/entities/project'
import {
  getCatalogEntry,
  normalizeObjectParams,
  sliderBounds,
  validateObjectParams,
} from '@/entities/project/catalog'
import { ParameterGroups } from '../parameters/ParameterGroups'
import { Num } from '../EditorFields'
import type { SliderEvents } from './sliderEvents'

type Props = {
  singleObj: SceneObject
  chainMates: (SceneObject | undefined)[]
  patchObjects: (changes: Partial<SceneObject>) => void
  previewObjectParams: (params: SceneObject['params']) => void
  setHoveredParam: React.Dispatch<React.SetStateAction<{ objectId: string; key: string } | null>>
  message: (message: string) => void
  sliderEvents: SliderEvents
}

export function ObjectParameterFields({
  singleObj,
  chainMates,
  patchObjects,
  previewObjectParams,
  setHoveredParam,
  message,
  sliderEvents,
}: Props) {
  const entry = getCatalogEntry(singleObj.type, singleObj.customId)
  const normParams = normalizeObjectParams(singleObj.type, singleObj.params, singleObj.customId)
  const instanceParams = singleObj.type === 'custom' ? singleObj.params : normParams
  const isLinkedPlate = singleObj.type === 'skid_plate' && Boolean(singleObj.sourcePartIds?.length)
  function hoverEvents(key: string) {
    return {
      onMouseEnter: () => setHoveredParam({ objectId: singleObj.id, key }),
      onMouseLeave: () =>
        setHoveredParam((previous) =>
          previous?.objectId === singleObj.id && previous.key === key ? null : previous,
        ),
    }
  }
  return (
    <>
      <h3>Параметры</h3>
      {singleObj.type === 'skid_plate' && (
        <>
          <div className="plate-quick-seg" role="group" aria-label="Посадка относительно труб">
            {[
              [-1, 'Снизу труб'],
              [0, 'По осям'],
              [1, 'Сверху'],
            ].map(([val, lbl]) => (
              <button
                key={String(val)}
                type="button"
                className={normParams.mount === Number(val) ? 'on' : ''}
                onClick={() => patchObjects({ params: { ...normParams, mount: Number(val) } })}
              >
                {lbl}
              </button>
            ))}
          </div>
          <div className="plate-quick-seg mb-3" role="group" aria-label="Рифление">
            {[
              [0, 'Гладкий'],
              [1, 'Чечевица'],
              [2, 'Рёбра'],
            ].map(([val, lbl]) => (
              <button
                key={String(val)}
                type="button"
                className={normParams.ribStyle === Number(val) ? 'on' : ''}
                onClick={() => patchObjects({ params: { ...normParams, ribStyle: Number(val) } })}
              >
                {lbl}
              </button>
            ))}
          </div>
        </>
      )}
      <ParameterGroups
        key={singleObj.id + ':' + singleObj.type}
        type={singleObj.type}
        fields={isLinkedPlate ? entry.fields.filter((field) => field.key !== 'w' && field.key !== 'd') : entry.fields}
        clearHover={() => setHoveredParam(null)}
      >
        {(f) => {
          if (
            singleObj.type === 'chain' &&
            ((f.key === 'diameterA' && chainMates[0]) ||
              (f.key === 'diameterB' && chainMates[1]) ||
              (f.key === 'centerDistance' && chainMates.every(Boolean)) ||
              (f.key === 'pitch' && chainMates.some(Boolean)))
          )
            return (
              <Num
                key={f.key}
                label={f.label}
                unit={f.unit}
                value={normParams[f.key]}
                readonly
                set={() => {}}
              />
            )
          const cur = normParams[f.key] ?? entry.defaults[f.key]
          if (singleObj.type === 'rear_axle' && f.key === 'bearingEnabled') {
            return (
              <div key={f.key} className="param-field">
                <label className="flex items-center justify-between gap-2">
                  <span>{f.label}</span>
                  <input type="checkbox" checked={cur === 1} onChange={(e) => {
                    const enabled = e.currentTarget.checked
                    const next = { ...instanceParams, bearingEnabled: Number(enabled) }
                    const problem = validateObjectParams('rear_axle', next)
                    if (problem) message(problem)
                    else patchObjects({ params: next })
                  }} />
                </label>
                {f.hint && <small className="param-hint">{f.hint}</small>}
              </div>
            )
          }
          if (f.kind === 'toggle') {
            const on = cur >= 0.5
            return (
              <div key={singleObj.id + ':' + f.key} className="param-field" {...hoverEvents(f.key)}>
                <div className="param-toggle-row">
                  <span>{f.label}</span>
                  <div className="switch param-toggle-seg" role="group" aria-label={f.label}>
                    <button
                      type="button"
                      className={!on ? 'on' : ''}
                      onClick={() => patchObjects({ params: { ...instanceParams, [f.key]: 0 } })}
                    >
                      Нет
                    </button>
                    <button
                      type="button"
                      className={on ? 'on' : ''}
                      onClick={() => patchObjects({ params: { ...instanceParams, [f.key]: 1 } })}
                    >
                      Да
                    </button>
                  </div>
                </div>
                {f.hint && <small className="param-hint">{f.hint}</small>}
              </div>
            )
          }
          if (f.kind === 'choice' && f.options?.length) {
            return (
              <div key={singleObj.id + ':' + f.key} className="param-field" {...hoverEvents(f.key)}>
                <span className="sub-label">{f.label}</span>
                <div className="plate-quick-seg" role="group" aria-label={f.label}>
                  {f.options.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className={Math.round(cur) === opt.value ? 'on' : ''}
                      onClick={() => patchObjects({ params: { ...instanceParams, [f.key]: opt.value } })}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                {f.hint && <small className="param-hint">{f.hint}</small>}
              </div>
            )
          }
          const b = sliderBounds(singleObj.type, f, normParams)
          const clamped = Math.min(b.max, Math.max(b.min, cur))
          const pct = b.max > b.min ? ((clamped - b.min) / (b.max - b.min)) * 100 : 0
          return (
            <div key={singleObj.id + ':' + f.key} className="param-field" {...hoverEvents(f.key)}>
              <Num
                label={f.label}
                unit={f.unit}
                value={cur}
                set={(v) => {
                  const val = f.integer ? Math.round(v) : v
                  const nextParams = { ...normParams, [f.key]: val }
                  const err = validateObjectParams(singleObj.type, nextParams, singleObj.customId)
                  if (err) {
                    message(err)
                    return
                  }
                  patchObjects({ params: { ...instanceParams, [f.key]: val } })
                }}
              />
              <input
                type="range"
                className="param-range"
                aria-label={f.label + ' ползунок'}
                min={b.min}
                max={b.max}
                step={b.step}
                value={clamped}
                style={{ '--pct': pct + '%' } as CSSProperties}
                onChange={(e) => {
                  const rawVal = Number(e.target.value)
                  const val = f.integer ? Math.round(rawVal) : rawVal
                  const nextParams = { ...normParams, [f.key]: val }
                  if (validateObjectParams(singleObj.type, nextParams, singleObj.customId)) return
                  previewObjectParams({ ...instanceParams, [f.key]: val })
                }}
                {...sliderEvents}
              />
              {f.hint && <small className="param-hint">{f.hint}</small>}
            </div>
          )
        }}
      </ParameterGroups>
    </>
  )
}
