import { Bookmark, Calculator, CircleAlert, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useProjectWorkspace } from '@/entities/project/workspace'
import type { Project } from '@/entities/project'
import { buildFrameModel, buildCombinedFrameModel, combinedAxleIds, type CombinedInputs, type CombinedModel, type FrameNode, type SwingarmFrame } from '@/features/frame-stiffness'
import { loadReference, sameConditions, storeReference, type Conditions, type Reference } from '../model/comparison'
import { useStiffnessRun, validTestLoad } from '../model/useStiffnessRun'
import { loadRig, restoreRigPicks, saveRig, type RigPicks as Picks } from '../model/rigMemory'
import { ForceControl } from './ForceControl'
import { rearSuspensionContext, type SuspensionGuideSpan } from '../model/rearSuspensionContext'
import { demoFrame } from '../model/demo'
import { DisconnectedPartsPanel } from './DisconnectedPartsPanel'
import { FrameAnalysisScope, useFrameAnalysisScope } from './FrameAnalysisScope'
import { StiffnessResult } from './StiffnessResult'
import { StiffnessViewport } from './StiffnessViewport'

type Props = { project: Project }
const chassisPickNames = ['Задняя опора 1', 'Задняя опора 2', 'Передняя нагрузка ↑', 'Передняя нагрузка ↓']
const initialPicks: Picks = ['', '', '', '']
const inputClass = 'min-w-0 w-full rounded-md border border-neutral-700 bg-neutral-950 px-2 py-2 text-sm text-neutral-50 focus-visible:outline-2 focus-visible:outline-yellow-300 disabled:opacity-50'
const infoClass = 'rounded-xl border border-neutral-700 bg-neutral-900/80 p-4'
const numberFormat = new Intl.NumberFormat('ru-RU', { maximumSignificantDigits: 5 })
const fmt = (n: number) => numberFormat.format(n)
const signed = (n: number) => `${n > 0 ? '+' : ''}${fmt(n)}`
const readInput = (n: string) => Number(n.replace(',', '.'))
const describeNode = (node: FrameNode, labels: Record<string, string>) =>
  `${labels[node.id] ?? node.id} · ${node.position.map(fmt).join('; ')} мм`

export default function FrameStiffnessPage({ project }: Props) {
  const [demo, setDemo] = useState(false)
  const scope = useFrameAnalysisScope(project)
  const suspensionGuide = useMemo(() => rearSuspensionContext(project), [project])
  const combined = useMemo<CombinedInputs | undefined>(() => scope.combined && scope.arm && scope.frame?.geometry ? {
    arm:scope.arm, frame:scope.frame.geometry, rate:Number(scope.spring.replace(',', '.')), approximate:scope.approximate,
  } : undefined, [scope.combined, scope.arm, scope.frame, scope.spring, scope.approximate])
  return <>
    <FrameAnalysisScope scope={scope} onChange={() => setDemo(false)} />
    {(!scope.arm || scope.isolated || demo) && <FrameStiffnessScreen
      key={demo ? 'demo' : project.id + ':' + scope.scopeId} project={scope.combined ? project : scope.isolated ?? project} demo={demo}
      combined={demo ? undefined : combined} wall={scope.wall}
      swingarm={demo || scope.combined ? undefined : scope.frame?.geometry ?? undefined}
      suspensionGuide={!demo && !scope.arm ? suspensionGuide : undefined} toggleDemo={() => setDemo((on) => !on)}
    />}
  </>
}

function FrameStiffnessScreen({ project, demo, toggleDemo, swingarm, suspensionGuide, combined, wall }: Props & {
  combined?: CombinedInputs; wall: string; demo: boolean; toggleDemo: () => void; swingarm?: SwingarmFrame; suspensionGuide?: SuspensionGuideSpan[]
}) {
  const workspace = useProjectWorkspace()
  const lastRig = useRef<string>(undefined)
  const rigId = combined ? project.id + ':assembled:' + combined.arm.id : project.id
  const [saved] = useState(() => demo ? {} as ReturnType<typeof loadRig> : loadRig(rigId, workspace))
  const [autoJoin, setAutoJoin] = useState(saved.autoJoin ?? true)
  const model = useMemo<CombinedModel>(() => demo ? demoFrame : combined
    ? buildCombinedFrameModel(project, autoJoin, combined) : buildFrameModel(project, !swingarm && autoJoin),
  [demo, project, autoJoin, swingarm, combined])
  const guides = model.rig ? model.rig.connectors.flatMap((link,i): SuspensionGuideSpan[] => link.kind === 'spring'
    ? [{ id:'spring-'+i,from:link.atFrom,to:link.atTo,kind:'spring' }] : []) : suspensionGuide
  const pickNames = swingarm ? ['Опора у втулки 1', 'Опора у втулки 2', 'Нагрузка у вала ↑', 'Нагрузка у вала ↓'] : combined ? ['Опора на валу 1', 'Опора на валу 2', ...chassisPickNames.slice(2)] : chassisPickNames
  const [reference, setReference] = useState<Reference | null>(() => demo ? null : loadReference(rigId, workspace))
  const [picks, setPicks] = useState<Picks>(() => {
    if (demo) return ['rl', 'rr', 'fl', 'fr']
    if (combined) {
      const axle = combinedAxleIds(combined.arm.id)
      const sites = saved.sites ?? loadRig(project.id, workspace).sites
      const old = model.ok && sites ? restoreRigPicks(sites, model.nodes) : sites?.map((site) => site?.id ?? '') ?? initialPicks
      return [...(old[0] === axle[1] && old[1] === axle[0] ? [axle[1], axle[0]] as const : axle), old[2], old[3]]
    }
    if (!model.ok) return initialPicks
    if (saved.sites) return restoreRigPicks(saved.sites, model.nodes)
    if (swingarm) return [...swingarm.markers.pivotFrameSites, ...swingarm.markers.axleFrameSites].map((point) =>
      model.nodes.find((node) => node.position.every((x, i) => Math.abs(x - point[i]) < 1e-5))?.id ?? '',
    ) as Picks
    if (!reference) return initialPicks
    const ids = new Set(model.nodes.map((node) => node.id))
    const [a, b, c, d] = reference.conditions.nodes.map((node) => ids.has(node.id) ? node.id : '')
    return [a, b, c, d]
  })
  const [active, setActive] = useState<number | null>(() => {
    const first = picks.findIndex((id) => !id)
    return first < 0 ? null : first
  })
  const [force, setForce] = useState(() => String(saved.force ?? reference?.conditions.forceN ?? 100))
  const [elastic, setElastic] = useState(() => String(saved.elastic ?? reference?.conditions.elasticModulusMPa ?? 210000))
  const [shear, setShear] = useState(() => String(saved.shear ?? reference?.conditions.shearModulusMPa ?? 81000))
  const [storageFailed, setStorageFailed] = useState(false)
  const [scale, setScale] = useState(saved.scale ?? 50)
  useEffect(() => {
    if (demo || !model.ok) return
    const settings = { autoJoin, force, elastic, shear, scale }, signature = JSON.stringify([settings, picks])
    if (lastRig.current !== undefined && lastRig.current !== signature) saveRig(rigId, settings, picks, model.nodes, workspace)
    lastRig.current = signature
  }, [demo, model, rigId, autoJoin, force, elastic, shear, scale, picks])
  const [selectedProblem, setSelectedProblem] = useState<string>()
  const disconnectedParts = model.ok ? model.disconnectedParts : []
  const selectedPart = disconnectedParts.find((part) => part.id === selectedProblem)
  const nodes = model.ok ? model.nodes : []
  const labels = model.ok ? model.nodeLabels : {}
  const nodeById = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes])
  const chosen = picks.map((id) => nodeById.get(id))
  const conditions: Conditions = {
    autoJoin: !swingarm && !demo && autoJoin,
    fixture: combined ? JSON.stringify([wall, combined.rate, combined.approximate]) : undefined,
    nodes: chosen.filter((node): node is FrameNode => Boolean(node)),
    forceN: readInput(force),
    elasticModulusMPa: readInput(elastic),
    shearModulusMPa: readInput(shear),
  }
  const materialValid = [conditions.elasticModulusMPa, conditions.shearModulusMPa].every((n) => Number.isFinite(n) && n > 0)
  const numbersValid = validTestLoad(conditions.forceN) && materialValid
  const canCalculate = model.ok && conditions.nodes.length === 4 && new Set(picks).size === 4 && materialValid
  const ready = canCalculate && numbersValid
  const { outcome, calculate, stale, hasBasis } = useStiffnessRun(model, picks, conditions, canCalculate)
  const result = outcome?.ok ? outcome : null
  const comparable = result && reference && sameConditions(conditions, reference.conditions)
  const delta = comparable ? (result.stiffnessNmPerDeg / reference.stiffness - 1) * 100 : null

  function allowed(role: number, id: string) {
    return !model.rig || (role < 2 ? model.rig.axle.includes(id) : model.rig.chassisNodes.has(id))
  }
  function pickNode(role: number, id: string, step = false) {
    if (id && !allowed(role,id)) return
    if (model.rig && role < 2 && picks[1-role] === id) {
      setPicks([picks[1], picks[0], picks[2], picks[3]])
      setActive(step ? null : active)
      return
    }
    if (id && (!nodeById.has(id) || picks.some((pick, i) => i !== role && pick === id))) return
    const next = [...picks] as Picks
    next[role] = id
    setPicks(next)
    if (step) {
      const blank = next.findIndex((value) => !value)
      setActive(blank === -1 ? null : blank)
    }
  }

  function changeForce(value: string) {
    setForce(value)
    if (!hasBasis && validTestLoad(readInput(value))) calculate()
  }

  function setBaseline(value: Reference | null) {
    setReference(value)
    setStorageFailed(!storeReference(rigId, value, workspace))
  }

  return (
    <main className="bg-neutral-950 text-neutral-50">
      <div className="mx-auto max-w-[1500px] px-4 py-5 sm:px-7">
        <header className="mb-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-semibold sm:text-2xl">{combined ? 'Жёсткость рамы с маятником' : 'Жёсткость рамы на кручение'}</h2>
            <button type="button" className="btn" onClick={toggleDemo}>{demo ? 'Вернуться к проекту' : 'Учебный пример'}</button>
          </div>
          <p className="mt-2 text-sm text-neutral-300">{
            demo ? 'Условная рама с выбранными точками. Пример не меняет проект и не сохраняет базу.'
              : combined ? 'Нагрузка на переднюю часть рамы, опоры у подшипников заднего вала.'
              : swingarm ? 'Отдельный расчёт труб заднего маятника.' : 'Виртуальный стенд для сравнения вариантов голой рамы.'
          }</p>
        </header>

        {!model.ok && <div role="alert" className="mb-4 flex gap-2 rounded-lg border border-red-400/40 bg-red-950/30 p-3 text-sm text-red-100">
          <CircleAlert size={18} className="shrink-0" /> {model.error}
        </div>}
        {model.warnings.length > 0 && <details className="mb-4 rounded-lg border border-amber-400/35 bg-amber-950/25 p-3 text-sm text-amber-100" open={!model.ok ? true : undefined}>
          <summary className="cursor-pointer">Примечания к расчётной модели ({model.warnings.length})</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {model.warnings.map((warning, index) => <li key={index}>{warning}</li>)}
          </ul>
        </details>}

        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(320px,365px)]">
          <div className="space-y-4">
            <StiffnessViewport
              nodes={nodes} beams={model.ok ? model.rig ? [...model.beams, model.rig.displayBeam] : model.beams : []} labels={labels} picks={picks} active={active}
              pickable={model.rig && active !== null ? active < 2 ? new Set(model.rig.axle) : model.rig.chassisNodes : undefined}
              onPick={(id) => { if (active !== null) pickNode(active, id, true) }}
              suspensionGuide={guides} disconnectedParts={disconnectedParts} selectedProblem={selectedPart}
              displacements={result?.displacements} rotations={result?.rotations} deformationScale={scale}
            />

            {result && <StiffnessResult result={result} scale={scale} setScale={setScale} infoClass={infoClass} inputClass={inputClass} />}
          </div>

          <div className="space-y-4">
            {!demo && !swingarm && <label className="flex items-start gap-2 rounded-xl border border-neutral-700 bg-neutral-900/80 p-3 text-sm text-neutral-200">
              <input type="checkbox" className="mt-1 accent-yellow-300" checked={autoJoin} onChange={(e) => setAutoJoin(e.target.checked)} />
              <span>Считать пересечения труб стыками
                <small className="mt-1 block text-xs text-neutral-400">
                  {autoJoin && model.ok ? `Автостыки: ${model.autoJointCount}. Учитывается контакт объёмов в 3D.` : 'Только явные привязки и общие узлы.'}
                </small>
              </span>
            </label>}
            <DisconnectedPartsPanel parts={disconnectedParts} selected={selectedPart?.id} onSelect={setSelectedProblem} />
            <form className={infoClass} onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); calculate() }}>
              <h2 className="mb-2 text-base font-semibold">Опоры и нагрузка</h2>
              <p className="mb-3 text-sm text-neutral-300">{combined ? 'Задние опоры уже стоят на валу. Выбери две передние точки нагрузки на трубах рамы.' : 'Считается вся связанная рама; здесь только 4 точки стенда. Нажми нужную балку на схеме ближе к её концу.'}</p>
              <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="Точки стенда">
                {pickNames.map((name, i) => {
                  const node = chosen[i]
                  const label = node ? describeNode(node, labels) : 'Не выбрано'
                  return (
                    <button key={name} type="button" disabled={!model.ok} aria-pressed={i === active}
                      className={`min-w-0 rounded-lg border p-2 text-left focus-visible:outline-2 focus-visible:outline-yellow-300 disabled:opacity-40 ${i === active
                        ? 'border-yellow-300/70 bg-yellow-300/10' : 'border-neutral-700 bg-neutral-950 hover:border-neutral-500'}`}
                      onClick={() => setActive(i)}>
                      <span className={`block text-xs font-medium ${i === active ? 'text-yellow-300' : 'text-neutral-100'}`}>{i + 1}. {name}</span>
                      <span className="mt-1 block truncate text-xs text-neutral-400" title={label}>{label}</span>
                    </button>
                  )
                })}
              </div>

              <details className="mt-3 text-sm text-neutral-300">
                <summary className="cursor-pointer">Выбрать узлы из списка</summary>
                <div className="mt-2 grid gap-2">
                  {pickNames.map((name, i) => (
                    <label className="text-xs" key={name}>
                      {name}
                      <select className={`mt-1 ${inputClass}`} disabled={!model.ok}
                        value={chosen[i]?.id ?? ''} onChange={(e) => pickNode(i, e.target.value, true)}>
                        {(!model.rig || i >= 2) && <option value="">Не выбрано</option>}
                        {nodes.filter((node) => allowed(i,node.id)).map((node) => <option key={node.id} value={node.id} disabled={!(model.rig && i < 2) && picks.some((id, idx) => idx !== i && id === node.id)}>
                          {describeNode(node, labels)}
                        </option>)}
                      </select>
                    </label>
                  ))}
                </div>
              </details>

              <p className="mt-4 rounded-lg bg-neutral-950 p-2 text-xs text-neutral-300">
                У каждой балки учитываются форма профиля, наружные размеры и толщина стенок. Материал задаётся один для всей рамы.
              </p>

              <ForceControl force={force} load={conditions.forceN} onChange={changeForce} inputClass={inputClass} />
              <details className="mt-3 text-sm text-neutral-300">
                <summary className="cursor-pointer">Материал · E и G</summary>
                <p className="my-2 text-xs">По умолчанию типовые модули стали, одинаковые для всех труб.</p>
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-xs">Упругость E, МПа
                    <input className={`mt-1 ${inputClass}`} inputMode="decimal" value={elastic} onChange={(e) => setElastic(e.target.value)} />
                  </label>
                  <label className="text-xs">Сдвиг G, МПа
                    <input className={`mt-1 ${inputClass}`} inputMode="decimal" value={shear} onChange={(e) => setShear(e.target.value)} />
                  </label>
                </div>
              </details>
              {!numbersValid && <p className="mt-3 text-xs text-red-300">Допустимая сила: больше 0 и до 1 000 000 Н. Модули материала должны быть положительными.</p>}
              <button type="submit" className="btn primary mt-4 w-full justify-center" disabled={!ready}>
                <Calculator size={16} /> Рассчитать
              </button>
              {stale && <p className="mt-2 text-xs text-neutral-300">Условия изменились. Запусти расчёт заново.</p>}
              {outcome && !outcome.ok && (
                <div role="alert" className="mt-2 space-y-1 text-sm text-red-300">
                  <p>{outcome.error}</p>
                  {!demo && <p className="text-xs text-neutral-300">Проверь выделенные трубы на схеме. Автостыки действуют только в расчёте и не подтверждают прочность реальной сварки.</p>}
                </div>
              )}
            </form>

            {!demo && (result || reference) && <section aria-label="Сравнение прогонов" className={infoClass}>
              <h2 className="mb-2 text-base font-semibold">Сравнение с базой</h2>
              {reference && (
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm text-neutral-200">База: {fmt(reference.stiffness)} Н·м/°</p>
                  <button type="button" className="btn" aria-label="Удалить сохранённую базу"
                    onClick={() => setBaseline(null)}><X size={15} /></button>
                </div>
              )}
              {delta !== null && Number.isFinite(delta) && (
                <p className="mt-2 text-sm font-medium text-yellow-300">Относительно базы: {signed(delta)}%</p>
              )}
              {result && reference && !comparable && (
                <p className="mt-2 text-xs text-neutral-300">Нельзя сравнить: отличаются условия расчёта.</p>
              )}
              {result && (
                <button type="button" className="btn mt-3" onClick={() => setBaseline({ conditions, stiffness: result.stiffnessNmPerDeg })}>
                  <Bookmark size={15} /> {reference ? 'Заменить базу' : 'Сохранить как базу'}
                </button>
              )}
              <p className="mt-2 text-xs text-neutral-400">
                {storageFailed ? 'Хранилище недоступно: база сохранится только до выхода с экрана.'
                  : 'База хранится в этой вкладке. Можно вернуться в редактор, изменить раму и выполнить расчёт на тех же точках.'}
              </p>
            </section>}
          </div>
        </div>

        <aside className="mt-4 rounded-xl border border-neutral-700 p-4 text-sm text-neutral-300" aria-label="Ограничения расчёта">
          <b className="text-neutral-100">Что не учитывается.</b> {combined ? 'Передняя подвеска, шины, гибкость вала, люфты втулок и реальные сварные швы. Задние пружины линейные.' : 'Подвеска, навесные объекты, провода и работа реальных сварных швов.'}
          Модель предполагает жёсткие соединения и малую упругую деформацию. Кручение полого прямоугольного профиля оценивается по тонкостенной модели. Это сравнение вариантов рамы,
          а не оценка прочности, усталости или безопасности карта.
        </aside>
      </div>
    </main>
  )
}
