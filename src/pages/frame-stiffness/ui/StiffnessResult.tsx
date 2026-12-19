import type { solveFrameStiffness } from '@/features/frame-stiffness'
type Result = Extract<ReturnType<typeof solveFrameStiffness>, { ok: true }>
const fmt = (n: number) => new Intl.NumberFormat('ru-RU', { maximumSignificantDigits: 5 }).format(n)
export function StiffnessResult({ result, scale, setScale, infoClass, inputClass }: {
  result: Result; scale: number; setScale: (value: number) => void; infoClass: string; inputClass: string
}) {
  return <section aria-label="Результат расчёта" className={infoClass} aria-live="polite">
    <h2 className="mb-3 text-base font-semibold">Результат</h2>
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <div>
        <dt className="text-xs text-neutral-300">Жёсткость</dt>
        <dd className="text-lg font-semibold text-yellow-300 tabular-nums">{fmt(result.stiffnessNmPerDeg)} Н·м/°</dd>
      </div>
      <div>
        <dt className="text-xs text-neutral-300">Крутящий момент</dt>
        <dd className="text-lg font-semibold tabular-nums">{fmt(result.torqueNm)} Н·м</dd>
      </div>
      <div>
        <dt className="text-xs text-neutral-300">Угол скручивания</dt>
        <dd className="text-lg font-semibold tabular-nums">{fmt(result.twistDeg)}°</dd>
      </div>
    </dl>
    <label className="mt-4 flex flex-wrap items-center gap-2 text-sm text-neutral-300">
      Масштаб деформации на схеме
      <select className={`${inputClass} !w-auto`} value={scale} onChange={(e) => setScale(Number(e.target.value))}>
        {[1, 5, 10, 25, 50, 100, 250, 500, 1000].map((x) => <option key={x} value={x}>×{x}</option>)}
      </select>
    </label>
  </section>
}
