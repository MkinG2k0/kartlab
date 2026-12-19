import { useMemo, useState } from 'react'
import { fmt, type Project } from '@/entities/project'
import { analyzeFrontClearance, type FrontClearanceOptions } from '@/features/inspect-project'

const scopeLabels = { frame: 'Рама', tieRod: 'Рулевая тяга', outerJoint: 'Наружный наконечник' }
const notCheckedLabels: Record<string, string> = {
  no_matching_linked_wheel: 'Нет переднего колеса с подходящей связью.',
  no_front_wishbone: 'Не найдена передняя двухрычажная подвеска.',
  ambiguous_wheel_link: 'Неоднозначная связь колеса со ступицей.',
  missing_wheel_link: 'Колесо не связано со ступицей.',
  missing_supported_knuckle_geometry: 'Нет геометрии двухрычажного кулака.',
  missing_tyre_dimensions: 'Недостаточно размеров шины.',
  missing_frame_tubes: 'Нет доступных труб рамы.',
  missing_supported_tie_rod: 'Нет прямой тяги, связанной с сошкой и рейкой.',
  missing_outer_joint_proxy: 'Нет связанного сошкой или кулаком сферического наконечника.',
  unreachable_bump_samples: 'Часть положений недостижима в модели подвески.',
}

export function EditorFrontClearance({ project }: { project: Project }) {
  const [values, setValues] = useState({ minBumpMm: '0', maxBumpMm: '75', maxSteerDeg: '40' })
  const [request, setRequest] = useState<FrontClearanceOptions | null>(null)
  const [inputError, setInputError] = useState('')
  const result = useMemo(() => request ? analyzeFrontClearance(project, request) : null, [project, request])
  const inputs = [
    { key: 'minBumpMm', label: 'Ход от, мм', min: -120, max: 160 },
    { key: 'maxBumpMm', label: 'Ход до, мм', min: -120, max: 160 },
    { key: 'maxSteerDeg', label: 'Поворот ±°', min: 0, max: 65 },
  ] as const
  return (
    <details className="mt-3 border-t border-white/10 pt-2">
      <summary className="cursor-pointer font-semibold">Зазоры передней подвески</summary>
      <p className="inspect-note mt-2">
        Шина против рамы, тяги и наконечника. Ход считается по локальной оси Z подвески; поворот вокруг оси кулака не моделирует работу рейки.
      </p>
      <p className="inspect-note mt-1">Внутренний профиль диска: не проверен, его нет в каталоге.</p>
      <div className="mt-2 grid grid-cols-3 gap-1">
        {inputs.map(({ key, label, min, max }) => (
          <label key={key} className="min-w-0 text-xs">
            {label}
            <input type="number" step="any" min={min} max={max} value={values[key]}
              className="mt-1 w-full min-w-0 rounded border border-white/15 bg-black/20 px-1 py-1"
              onChange={(e) => setValues((prev) => ({ ...prev, [key]: e.target.value }))} />
          </label>
        ))}
      </div>
      <button type="button" className="btn mt-2" onClick={() => {
        const { minBumpMm, maxBumpMm, maxSteerDeg } = values
        const min = Number(minBumpMm)
        const max = Number(maxBumpMm)
        const steer = Number(maxSteerDeg)
        if (Object.values(values).some((value) => !value.trim()) ||
          ![min, max, steer].every(Number.isFinite) || min < -120 || max > 160 || min > max || steer < 0 || steer > 65) {
          setInputError('Ход: от −120 до 160 мм, угол: 0–65°. Начало не больше конца.')
          return
        }
        setInputError('')
        setRequest({ minBumpMm: min, maxBumpMm: max, maxSteerDeg: steer })
      }}>
        Проверить зазоры
      </button>
      {inputError && <p className="inspect-warn mt-1" role="alert">{inputError}</p>}
      {result && (
        <div className="mt-2 space-y-2 text-xs" aria-live="polite">
          <p>Проверено положений: <strong>{result.evaluatedPoses}</strong></p>
          <p>Ход (мм): {result.requestedBumpsMm.join(', ')}; углы (°): {result.requestedGeometricSteerDeg.join(', ')}.</p>
          {result.minimum ? (
            <p>
              <strong>Мин. оценка: {fmt(result.minimum.gapMm, 2)} мм</strong>
              {' · '}{result.minimum.wheel.name} / {result.minimum.against.name}
              {' · ход Z '}{fmt(result.minimum.pose.actualBumpMm, 2)} мм / {fmt(result.minimum.pose.geometricSteerDeg, 2)}°
            </p>
          ) : <p>Зазор не рассчитан.</p>}
          <p className="inspect-note">
            Отрицательная или нулевая оценка означает возможное пересечение огибающих, а не столкновение деталей.
            Промежутки между проверенными положениями не рассчитаны.
          </p>
          {result.notChecked.map((reason) => <p key={reason}>{notCheckedLabels[reason] ?? reason}</p>)}
          {result.corners.map((corner) => (
            <details key={corner.arm.id} className="rounded border border-white/10 p-2">
              <summary className="cursor-pointer">
                {corner.side === 'left' ? 'Слева' : 'Справа'}: {corner.wheel?.name ?? corner.arm.name}
                {' · '}{corner.evaluatedPoses}/{corner.requestedPoses}
              </summary>
              {corner.notChecked.map((reason) => (
                <p className="inspect-note mt-1" key={reason}>
                  {notCheckedLabels[reason] ?? reason}
                  {reason === 'unreachable_bump_samples' && ' Ход (мм): ' + corner.unreachableBumpsMm.join(', ')}
                </p>
              ))}
              {Object.entries(corner.checks).map(([scope, check]) => check && (
                <p className="mt-1" key={scope}>
                  {scopeLabels[scope as keyof typeof scopeLabels]}: {check.against.name}
                  {' · '}{fmt(check.gapMm, 2)} мм
                  {' · ход Z '}{fmt(check.pose.actualBumpMm, 2)} мм
                  {', угол '}{fmt(check.pose.geometricSteerDeg, 2)}°
                  {' · точка XYZ: '}{check.obstacleCenterlinePointMm.map((v) => fmt(v)).join(' / ')} мм
                </p>
              ))}
            </details>
          ))}
        </div>
      )}
    </details>
  )
}
