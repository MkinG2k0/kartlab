import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Scissors, RotateCcw } from 'lucide-react'
import { Modal } from '@/shared/ui'
import { crossings, defaults, planJoints } from '@/entities/project/geometry'
import { fmt, type JointRule, type Project } from '@/entities/project'
import './joints.css'

type Props = {
  project: Project
  selected: Set<string>
  close: () => void
  apply: (rules: JointRule[]) => void
  warnings: string[]
  retry: () => void
}
const labels = { auto: 'Автоматически', mitre: 'На ус', butt: 'Под основную' }
export function JointDialog({ project, selected, close, apply, warnings, retry }: Props) {
  const rules = project.joints ?? []
  const global = rules.find((r) => !r.ids)
  const local = rules.find(
    (r) => r.ids && r.ids.length === selected.size && r.ids.every((id) => selected.has(id)),
  )
  const [all, setAll] = useState(selected.size === 0)
  const [ids, order] = useState(local?.ids ?? [...selected])
  const [rule, set] = useState<JointRule>(local ?? global ?? defaults)
  const [gap, enter] = useState<string>()
  const names = new Map(project.parts.map((p) => [p.id, p.name]))
  const value = gap === undefined ? rule.gap : Number(gap.replace(',', '.'))
  const ok = gap?.trim() !== '' && Number.isFinite(value) && value >= 0 && value <= 100
  const options: JointRule = {
    ids: all ? undefined : ids,
    mode: all ? 'auto' : rule.mode,
    caps: rule.caps,
    gap: ok ? value : 0,
  }
  const info = useMemo(
    () => planJoints(project.parts, all ? [options, ...rules.filter((r) => r.ids)] : [options]),
    [project, ids, all, rule, gap],
  )
  const others = rules.filter((r) => r !== (all ? global : local))
  const crosses = useMemo(
    () => crossings(project.parts.filter((p) => all || selected.has(p.id))),
    [project.parts, all, selected],
  )
  function move(i: number, by: number) {
    const copy = ids.slice()
    copy.splice(i + by, 0, copy.splice(i, 1)[0])
    order(copy)
  }
  function scope(full: boolean) {
    const next = full ? (global ?? defaults) : (local ?? global ?? defaults)
    setAll(full)
    set(next)
    enter(undefined)
  }
  return (
    <Modal title="Обработка стыков" close={close}>
      <div className="joint-dialog">
        <div className="switch">
          <button className={!all ? 'on' : ''} disabled={!selected.size} onClick={() => scope(false)}>
            Выделение · {selected.size}
          </button>
          <button className={all ? 'on' : ''} onClick={() => scope(true)}>
            Вся рама · {project.parts.length}
          </button>
        </div>
        {all ? (
          <p>
            Автоматический расчёт для всей рамы, включая скрытые трубы. Настройки отдельных узлов имеют
            приоритет.
          </p>
        ) : (
          ids.length > 1 && (
            <>
              <label>
                Соединение
                <select
                  className="field"
                  value={rule.mode}
                  onChange={(e) => set({ ...rule, mode: e.target.value as JointRule['mode'] })}
                >
                  {Object.entries(labels).map(([v, name]) => (
                    <option key={v} value={v}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )
        )}
        <p>
          {options.mode === 'auto'
            ? 'Проходная труба сохраняется. Из сходящихся торцов на ус стыкуется наиболее прямая пара одного сечения.'
            : options.mode === 'mitre'
              ? 'Первые две трубы режутся по биссектрисе. Остальные подгоняются по порядку. В Т-стыке сохраняется проходная труба.'
              : 'Первая труба остаётся целой. Остальные подрезаются по её наружной поверхности и друг по другу. В Т-стыке основной всегда будет проходная труба.'}
        </p>
        {!all && ids.length > 1 && (
          <div className="priority">
            {ids.map((id, i) => (
              <div key={id}>
                <small>{i + 1}</small>
                <span>{names.get(id)}</span>
                <button className="icon" title="Повысить приоритет" disabled={!i} onClick={() => move(i, -1)}>
                  <ArrowUp />
                </button>
                <button
                  className="icon"
                  title="Понизить приоритет"
                  disabled={i === ids.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <ArrowDown />
                </button>
              </div>
            ))}
          </div>
        )}
        <label>
          Зазор, мм
          <input
            className="field"
            inputMode="decimal"
            aria-label="Зазор, мм"
            aria-invalid={!ok}
            value={gap ?? fmt(rule.gap)}
            onChange={(e) => enter(e.target.value)}
          />
        </label>
        {!ok && <div className="warning">Введите число от 0 до 100 мм.</div>}
        <label className="cap-option">
          <input
            type="checkbox"
            checked={rule.caps}
            onChange={(e) => set({ ...rule, caps: e.target.checked })}
          />{' '}
          Закрыть свободные торцы
        </label>
        <div className="joint-summary">
          <strong>Найдено стыков · {info.count}</strong>
          <span>
            На ус · {info.mitres}　 Подрезки · {info.notches}　 Заглушки · {info.caps}
          </span>
        </div>
        {crosses.length > 0 && (
          <details className="crossings">
            <summary>Пересечения без торцов · {crosses.length}</summary>
            <p>
              Прямые участки пересекаются посередине. Автоподрезка сохраняет обе трубы целыми в этих точках.
            </p>
            {crosses.map(({ names, point }, i) => (
              <div key={i}>
                {names}
                <br />
                XYZ　{point.map((n) => fmt(n)).join('　')} мм
              </div>
            ))}
          </details>
        )}
        {!info.count && !info.caps && !crosses.length && (
          <p>Совместите концы труб с помощью «Всех линий» (J) или включите заглушки для свободных концов.</p>
        )}
        {warnings.length > 0 && (
          <div className="joint-errors">
            <strong>Не обработано</strong>
            {warnings.map((w, i) => (
              <div key={i}>{w}</div>
            ))}
            <button
              className="btn"
              onClick={() => {
                retry()
                close()
              }}
            >
              Повторить расчёт
            </button>
          </div>
        )}
        <p>Оси не меняются. После редактирования стыки пересчитываются автоматически.</p>
        <div className="actions">
          {(all ? rules.length > 0 : !!local) && (
            <button className="btn" onClick={() => apply(all ? [] : others)}>
              <RotateCcw />
              {all ? 'Сбросить всё' : 'Сбросить'}
            </button>
          )}
          <button
            className="btn primary"
            disabled={!ok || (!info.count && !info.caps)}
            onClick={() => apply(all ? [options, ...others] : [...others, options])}
          >
            <Scissors />
            {all ? 'Обработать все стыки' : 'Обработать стык'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
