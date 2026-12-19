import { useEffect, useState } from 'react'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Focus,
  ListChecks,
  RotateCcw,
  X,
} from 'lucide-react'
import { fmt, partLength, spec } from '@/entities/project'
import { formatCutAngle, type PartReport } from '@/features/manufacturing'
import { getRoutePreset } from '@/entities/project/catalog'
import { getCatalogEntry, objectSize } from '@/entities/project/catalog'
import type { AssemblyGroup, AssemblyPlan, AssemblyStep } from '@/features/assemble-project'

type AssemblyPanelProps = {
  plan: AssemblyPlan
  doneSet: Set<string>
  currentStep: AssemblyStep | null
  ghostFuture: boolean
  autoFocus: boolean
  reportById: Map<string, PartReport>
  onClose: () => void
  onCompleteAndNext: () => void
  onToggleStepDone: (id: string) => void
  onToggleGroupDone: (groupKey: string) => void
  onPrevStep: () => void
  onNextStep: () => void
  onNextGroup: () => void
  onFocusCurrent: () => void
  onToggleGhostFuture: (val: boolean) => void
  onToggleAutoFocus: (val: boolean) => void
  onResetProgress: () => void
}

export function AssemblyPanel({
  plan,
  doneSet,
  currentStep,
  ghostFuture,
  autoFocus,
  reportById,
  onClose,
  onCompleteAndNext,
  onToggleStepDone,
  onToggleGroupDone,
  onPrevStep,
  onNextStep,
  onNextGroup,
  onFocusCurrent,
  onToggleGhostFuture,
  onToggleAutoFocus,
  onResetProgress,
}: AssemblyPanelProps) {
  const [confirmReset, setConfirmReset] = useState(false)

  useEffect(() => {
    if (!confirmReset) return
    const timer = window.setTimeout(() => setConfirmReset(false), 4000)
    return () => window.clearTimeout(timer)
  }, [confirmReset])

  const total = plan.steps.length
  const doneCount = plan.steps.reduce((n, s) => n + (doneSet.has(s.id) ? 1 : 0), 0)
  const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0
  const allDone = total > 0 && doneCount === total

  const doneGroupsCount = plan.groups.reduce(
    (n, g) => n + (g.steps.length > 0 && g.steps.every((s) => doneSet.has(s.id)) ? 1 : 0),
    0,
  )

  const currentGroup: AssemblyGroup | undefined = currentStep
    ? plan.groups.find((g) => g.key === currentStep.groupKey)
    : undefined
  const currentGroupDone = currentGroup
    ? currentGroup.steps.reduce((n, s) => n + (doneSet.has(s.id) ? 1 : 0), 0)
    : 0
  const allGroupDone = Boolean(
    currentGroup && currentGroup.steps.length > 0 && currentGroupDone === currentGroup.steps.length,
  )

  const isCurrentDone = currentStep ? doneSet.has(currentStep.id) : false
  const partReport =
    currentStep?.part && !currentStep.part.route
      ? (reportById.get(currentStep.part.id) ??
        (currentStep.part.mirror ? reportById.get(currentStep.part.mirror.peer) : undefined))
      : undefined

  return (
    <div className="inspect-panel assembly-panel" role="region" aria-label="Пошаговая сборка">
      <div className="inspect-head">
        <span className="inspect-title">
          <ListChecks size={15} />
          Сборка шаг за шагом
        </span>
        <button
          type="button"
          className="icon"
          aria-label="Закрыть режим сборки"
          title="Закрыть сборку"
          onClick={onClose}
        >
          <X size={15} />
        </button>
      </div>

      {total === 0 ? (
        <div className="inspect-body">
          <p className="inspect-note">
            В проекте пока нет видимых деталей для сборки. Добавьте трубы или объекты, либо
            включите видимость деталей в списке слева.
          </p>
        </div>
      ) : (
        <div className="inspect-body">
          <div className="asm-summary">
            <div className="asm-summary-head">
              <span>
                Собрано <b>{doneCount}</b> из {total}
              </span>
              <b>{pct}%</b>
            </div>
            <progress
              className="asm-progress"
              max={total}
              value={doneCount}
              aria-label="Прогресс сборки рамы"
            />
            <div className="asm-summary-sub">
              <span>
                Групп готово: {doneGroupsCount} из {plan.groups.length}
              </span>
              {allDone && <span className="asm-done-pill">Рама собрана!</span>}
            </div>
          </div>

          {currentStep && currentGroup && (
            <div className={'asm-step-card' + (isCurrentDone ? ' is-done' : '')}>
              <div className="asm-step-meta">
                <span className="asm-step-badge">
                  Шаг {currentStep.stepIndex + 1} / {total}
                </span>
                <span className="asm-group-pill" title={currentGroup.title}>
                  {currentGroup.title} · {currentGroupDone}/{currentGroup.steps.length}
                </span>
              </div>

              <div className="asm-step-title-row">
                <i className="asm-color-dot" style={{ background: currentStep.color }} aria-hidden="true" />
                <strong className="asm-step-name">{currentStep.name}</strong>
                {isCurrentDone && (
                  <span className="asm-check-tag">
                    <Check size={11} />
                    Готово
                  </span>
                )}
              </div>

              <div className="inspect-telemetry">
                {currentStep.part ? (
                  currentStep.part.route ? (
                    <>
                      <div className="inspect-tel-row">
                        <span>Магистраль</span>
                        <b>{getRoutePreset(currentStep.part.route).label}</b>
                      </div>
                      <div className="inspect-tel-row">
                        <span>Диаметр</span>
                        <b>Ø{fmt(currentStep.part.w, 1)} мм</b>
                      </div>
                      <div className="inspect-tel-row">
                        <span>Длина трассы</span>
                        <b>{fmt(partLength(currentStep.part), 1)} мм</b>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="inspect-tel-row">
                        <span>Профиль</span>
                        <b>{spec(currentStep.part)} мм</b>
                      </div>
                      <div className="inspect-tel-row">
                        <span>Длина заготовки</span>
                        <b>
                          {fmt(
                            partReport?.pieces.length === 1
                              ? partReport.pieces[0].cutLength
                              : partLength(currentStep.part),
                            1,
                          )}{' '}
                          мм
                        </b>
                      </div>
                      {partReport?.pieces.length === 1 && (
                        <div className="inspect-tel-row">
                          <span>Резы (нач. / кон.)</span>
                          <b>
                            {formatCutAngle(partReport.pieces[0].start)} /{' '}
                            {formatCutAngle(partReport.pieces[0].end)}
                          </b>
                        </div>
                      )}
                      {partReport && partReport.pieces.length > 1 && (
                        <div className="inspect-tel-row">
                          <span>Контур</span>
                          <b>{partReport.pieces.length} отр.</b>
                        </div>
                      )}
                      {currentStep.part.mirror && (
                        <div className="inspect-tel-row">
                          <span>Симметрия</span>
                          <b>есть пара</b>
                        </div>
                      )}
                    </>
                  )
                ) : currentStep.object ? (
                  (() => {
                    const entry = getCatalogEntry(currentStep.object.type)
                    const [sx, sy, sz] = objectSize(currentStep.object)
                    return (
                      <>
                        <div className="inspect-tel-row">
                          <span>Компонент</span>
                          <b>{entry.label}</b>
                        </div>
                        <div className="inspect-tel-row">
                          <span>Габариты</span>
                          <b>
                            {fmt(sx, 1)} × {fmt(sy, 1)} × {fmt(sz, 1)} мм
                          </b>
                        </div>
                      </>
                    )
                  })()
                ) : null}
              </div>

              <div className="asm-step-primary">
                {!isCurrentDone ? (
                  <button
                    type="button"
                    className="btn primary asm-main-btn"
                    onClick={onCompleteAndNext}
                  >
                    <Check size={14} />
                    {doneCount + 1 === total ? 'Завершить сборку' : 'Собрано → Далее'}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn asm-main-btn"
                    onClick={() => onToggleStepDone(currentStep.id)}
                  >
                    <RotateCcw size={13} />
                    Снять отметку с шага
                  </button>
                )}
              </div>

              <div className="asm-nav-row">
                <button
                  type="button"
                  className="btn"
                  disabled={currentStep.stepIndex === 0}
                  title="Предыдущий шаг (←)"
                  onClick={onPrevStep}
                >
                  <ChevronLeft size={14} />
                  Назад
                </button>
                <button
                  type="button"
                  className="btn"
                  title="Приблизить текущую деталь (F)"
                  onClick={onFocusCurrent}
                >
                  <Focus size={14} />
                  Фокус
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={currentStep.stepIndex >= total - 1}
                  title="Следующий шаг (→)"
                  onClick={onNextStep}
                >
                  Вперёд
                  <ChevronRight size={14} />
                </button>
              </div>

              <div className="asm-group-actions">
                <button
                  type="button"
                  className="btn"
                  onClick={() => onToggleGroupDone(currentGroup.key)}
                >
                  {allGroupDone ? 'Снять группу' : 'Вся группа собрана'}
                </button>
                {plan.groups.length > 1 && (
                  <button
                    type="button"
                    className="btn"
                    title="Перейти к следующей группе"
                    onClick={onNextGroup}
                  >
                    След. группа
                    <ChevronRight size={13} />
                  </button>
                )}
              </div>
            </div>
          )}

          <label className="inspect-check">
            <input
              type="checkbox"
              checked={ghostFuture}
              onChange={(e) => onToggleGhostFuture(e.target.checked)}
            />
            <span>Контур будущих деталей</span>
          </label>
          <label className="inspect-check">
            <input
              type="checkbox"
              checked={autoFocus}
              onChange={(e) => onToggleAutoFocus(e.target.checked)}
            />
            <span>Автофокус камеры на шаге</span>
          </label>

          <div className="inspect-actions mt-1">
            {!confirmReset ? (
              <button
                type="button"
                className="btn"
                disabled={doneCount === 0}
                onClick={() => setConfirmReset(true)}
              >
                <RotateCcw size={13} />
                Сбросить прогресс
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="btn asm-danger-btn"
                  onClick={() => {
                    setConfirmReset(false)
                    onResetProgress()
                  }}
                >
                  Подтвердить сброс
                </button>
                <button type="button" className="btn" onClick={() => setConfirmReset(false)}>
                  Отмена
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
