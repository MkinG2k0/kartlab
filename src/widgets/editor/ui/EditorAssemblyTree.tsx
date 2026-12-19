import type { Ref } from 'react'
import {
  Check,
  ChevronDown,
  ChevronRight,
  Folder,
  Layers,
  ListChecks,
  PenTool,
  Slash,
  Spline,
} from 'lucide-react'
import {
  OBJECT_GROUP_KEY,
  PRIMITIVE_GROUP_KEY,
  ROUTE_GROUP_KEY,
  UNGROUPED_KEY,
  type AssemblyPlan,
  type AssemblyStep,
} from '@/features/assemble-project'
import { PrimitiveIcon, RouteIcon } from './AddObjectModal'

function assemblySectionKey(groupKey: string) {
  switch (groupKey) {
    case ROUTE_GROUP_KEY:
      return 'route'
    case PRIMITIVE_GROUP_KEY:
      return 'primitive'
    case OBJECT_GROUP_KEY:
      return 'object'
    case UNGROUPED_KEY:
      return 'ungrouped'
    default:
      return ''
  }
}

type Props = {
  plan: AssemblyPlan
  summary: { done: number; total: number }
  selected: ReadonlySet<string>
  currentStep: AssemblyStep | null
  doneSet: ReadonlySet<string>
  fold: ReadonlySet<string>
  foldSections: ReadonlySet<string>
  collapse: (next: Set<string>) => void
  setFoldSections: (next: Set<string>) => void
  listRef: Ref<HTMLDivElement>
  toggleGroupDone: (id: string) => void
  toggleStepDone: (id: string) => void
  jumpToStep: (id: string) => void
}

export function EditorAssemblyTree({
  plan,
  summary,
  selected,
  currentStep,
  doneSet,
  fold,
  foldSections,
  collapse,
  setFoldSections,
  listRef,
  toggleGroupDone,
  toggleStepDone,
  jumpToStep,
}: Props) {
  const pct = summary.total > 0 ? Math.round((summary.done / summary.total) * 100) : 0
  function toggleAllGroups() {
    const allFolded =
      plan.groups.length > 0 &&
      plan.groups.every((group) =>
        group.isUserGroup
          ? fold.has(group.key)
          : foldSections.has(assemblySectionKey(group.key) || 'ungrouped'),
      )
    if (allFolded) {
      collapse(new Set())
      setFoldSections(new Set())
      return
    }
    const nextFold = new Set(fold)
    const nextSections = new Set(foldSections)
    for (const group of plan.groups) {
      if (group.isUserGroup) nextFold.add(group.key)
      else nextSections.add(assemblySectionKey(group.key) || 'ungrouped')
    }
    collapse(nextFold)
    setFoldSections(nextSections)
  }

  return (
    <>
      <header>
        <h2>
          Сборка{' '}
          <small>
            {summary.done}/{summary.total}
          </small>
        </h2>
        <button
          type="button"
          className="icon"
          title="Свернуть или раскрыть все группы"
          aria-label="Свернуть или раскрыть все группы"
          onClick={toggleAllGroups}
        >
          <Layers />
        </button>
      </header>
      <div className="tree-asm-bar">
        <progress
          className="asm-progress"
          max={summary.total || 1}
          value={summary.done}
          aria-label="Прогресс сборки в списке деталей"
        />
        <span>{pct}%</span>
      </div>
      <div className="tree-list" ref={listRef}>
        {plan.groups.map((grp) => {
          const secKey = assemblySectionKey(grp.key)
          const isFolded = grp.isUserGroup ? fold.has(grp.key) : foldSections.has(secKey)
          const grpDone = grp.steps.reduce((n, s) => n + (doneSet.has(s.id) ? 1 : 0), 0)
          const grpComplete = grpDone === grp.steps.length
          const isActiveGroup = currentStep?.groupKey === grp.key
          const toggleFoldGroup = () => {
            if (grp.isUserGroup) {
              const next = new Set(fold)
              if (next.has(grp.key)) next.delete(grp.key)
              else next.add(grp.key)
              collapse(next)
            } else {
              const next = new Set(foldSections)
              if (next.has(secKey)) next.delete(secKey)
              else next.add(secKey)
              setFoldSections(next)
            }
          }
          return (
            <div
              className={
                'branch asm-branch' +
                (grpComplete ? ' asm-group-done' : '') +
                (isActiveGroup ? ' asm-group-active' : '')
              }
              key={grp.key}
            >
              <div className="tree-row asm-group-row">
                <button
                  type="button"
                  className="icon"
                  title="Свернуть или раскрыть группу"
                  onClick={toggleFoldGroup}
                >
                  {isFolded ? <ChevronRight /> : <ChevronDown />}
                </button>
                <button
                  type="button"
                  className={'asm-check-btn' + (grpComplete ? ' checked' : '')}
                  aria-pressed={grpComplete}
                  aria-label={
                    grpComplete
                      ? `Снять отметку со всей группы «${grp.title}»`
                      : `Отметить всю группу «${grp.title}» как собранную`
                  }
                  title={grpComplete ? 'Снять отметку со всей группы' : 'Отметить всю группу собранной'}
                  onClick={() => toggleGroupDone(grp.key)}
                >
                  {grpComplete && <Check size={11} />}
                </button>
                <button
                  type="button"
                  className="tree-item"
                  onClick={() => {
                    const firstTarget = grp.steps.find((s) => !doneSet.has(s.id)) ?? grp.steps[0]
                    if (firstTarget) jumpToStep(firstTarget.id)
                  }}
                >
                  {grp.isUserGroup ? <Folder /> : <Layers />}
                  <span>{grp.title}</span>
                  <small className={'asm-grp-count' + (grpComplete ? ' done' : '')}>
                    {grpDone}/{grp.steps.length}
                  </small>
                </button>
              </div>
              {!isFolded && (
                <div className="leaves">
                  {grp.steps.map((step) => {
                    const isDone = doneSet.has(step.id)
                    const isCurrent = currentStep?.id === step.id
                    const part = step.part
                    const obj = step.object
                    const Icon = part ? (part.knots ? PenTool : part.pts.length === 4 ? Spline : Slash) : null
                    return (
                      <div
                        key={step.id}
                        className={
                          'tree-row asm-row' +
                          (isCurrent ? ' asm-current' : '') +
                          (isDone ? ' asm-done' : '') +
                          (selected.has(step.id) ? ' picked' : '')
                        }
                      >
                        <button
                          type="button"
                          className={'asm-check-btn' + (isDone ? ' checked' : '')}
                          aria-pressed={isDone}
                          aria-label={
                            isDone ? `Снять отметку: ${step.name}` : `Отметить собранным: ${step.name}`
                          }
                          title={isDone ? 'Снять отметку' : 'Отметить собранным'}
                          onClick={() => toggleStepDone(step.id)}
                        >
                          {isDone && <Check size={11} />}
                        </button>
                        <button
                          type="button"
                          className="tree-item"
                          onClick={() => jumpToStep(step.id)}
                          title={`Шаг ${step.stepIndex + 1}: ${step.name}`}
                        >
                          <em className="asm-step-num">{step.stepIndex + 1}</em>
                          {part ? (
                            part.route ? (
                              <RouteIcon kind={part.route} style={{ color: part.color }} />
                            ) : (
                              Icon && <Icon style={{ color: part.color }} />
                            )
                          ) : obj ? (
                            <PrimitiveIcon type={obj.type} style={{ color: obj.color }} />
                          ) : null}
                          <span>{step.name}</span>
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
        {!plan.steps.length && (
          <div className="empty-tree">
            <ListChecks />
            <p>Нет видимых деталей</p>
          </div>
        )}
      </div>
      <div className="tree-total">
        <span>Прогресс сборки</span>
        <b>
          {summary.done} / {summary.total} ({pct}%)
        </b>
      </div>
    </>
  )
}
