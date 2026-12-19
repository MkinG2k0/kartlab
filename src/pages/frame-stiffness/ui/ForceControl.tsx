const maxSliderForce = 1000

export function ForceControl({ force, load, onChange, inputClass }: {
  force: string
  load: number
  onChange: (force: string) => void
  inputClass: string
}) {
  const slider = Number.isFinite(load) ? Math.min(maxSliderForce, Math.max(1, load)) : 1
  return (
    <div className="mt-4 text-xs text-neutral-300">
      <label className="block">
        Сила на каждую точку нагрузки, Н
        <input className={`mt-1 ${inputClass}`} inputMode="decimal" value={force} onChange={(e) => onChange(e.target.value)} />
      </label>
      <input type="range" className="mt-2 w-full accent-yellow-300" aria-label="Ползунок силы, Н"
        min={1} max={maxSliderForce} step={1} value={slider} onChange={(e) => onChange(e.target.value)} />
      <p className="mt-1 text-[11px] text-neutral-400">1–1000 Н на ползунке. Большее значение можно ввести вручную.</p>
    </div>
  )
}
