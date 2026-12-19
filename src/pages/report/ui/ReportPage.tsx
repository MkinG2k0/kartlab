import { download } from '@/shared/lib/download'
import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Folder,
  ListChecks,
  Pencil,
  Printer,
  RotateCcw,
  Search,
  X,
} from 'lucide-react'
import { fmt, partLength, type Project } from '@/entities/project'
import {
  buildProjectReport,
  cutProgressKeys,
  DEFAULT_REPORT_CUT_MODE,
  manufacturingProject,
  reportToCsv,
  reportToText,
  type CutPiece,
  type CutPlanningMode,
  type PartReport,
  useJoints,
} from '@/features/manufacturing'
import { CutMarking, CutTemplatePreview, type CutTemplate } from './CutMarking'
import { PartPreviewModal } from './PartPreviewModal'
import { ProfileStockSection } from './ProfileStockSection'
import { ReportDisclosure } from './ReportDisclosure'
import { useCutChecklist } from '../model/useCutChecklist'
import type { McpStatusInfo } from '@/shared/api/mcp/mcpStatus'
import './report.css'

type Props = {
  project: Project
  failed: boolean
  onBack: () => void
  onHome: () => void
  onRenamePart: (id: string, name: string) => void
  mcpStatus?: McpStatusInfo
  mcpLogCount?: number
  onOpenMcp?: () => void
}

function pluralPieces(n: number) {
  const mod10 = n % 10
  const mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11) return `${n} часть`
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${n} части`
  return `${n} частей`
}

export default function ReportPage({
  project,
  failed,
  onBack,
  onHome,
  onRenamePart,
  mcpStatus,
  mcpLogCount = 0,
  onOpenMcp,
}: Props) {
  const [cutMode, setCutMode] = useState<CutPlanningMode>(DEFAULT_REPORT_CUT_MODE)
  const model = useMemo(() => manufacturingProject(project), [project])
  const cad = useJoints(model, true, cutMode)
  const [wastePct, setWastePct] = useState(10)
  const [onlyMulti, setOnlyMulti] = useState(false)
  const [search, setSearch] = useState('')
  const [copied, setCopied] = useState(false)
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set())
  const [openParts, setOpenParts] = useState<Set<string>>(() => new Set())
  const checklist = useCutChecklist(project.id)
  const { enabled: todoMode, done: doneSet } = checklist
  const [preview, setPreview] = useState<{ part: PartReport; piece?: CutPiece } | null>(null)
  const [cutTemplate, setCutTemplate] = useState<CutTemplate | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState('')

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [project.id])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (preview || cutTemplate || editingId || (e.target instanceof Element && e.target.closest('dialog[open]'))) return
      const target = e.target
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLSelectElement ||
        target instanceof HTMLTextAreaElement
      ) {
        return
      }
      e.preventDefault()
      onBack()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [preview, cutTemplate, editingId, onBack])

  function commitRename() {
    if (!editingId) return
    const trimmed = editDraft.trim()
    if (trimmed) onRenamePart(editingId, trimmed)
    setEditingId(null)
  }

  function changeCutMode(mode: CutPlanningMode) {
    setCutMode(mode)
    setPreview(null)
    setCutTemplate(null)
    setCopied(false)
  }

  const report = useMemo(() => buildProjectReport(model, wastePct, cad.cuts, cutMode), [model, wastePct, cad.cuts, cutMode])
  const modelLengthMm = useMemo(
    () => project.parts.reduce((sum, part) => sum + partLength(part), 0),
    [project.parts],
  )
  const waitingForMarking = cad.pending && cad.plan.notches > 0
  const tightRoutes = report.routes.filter((route) => route.tightBend).length
  const progressKeys = useMemo(() => cutProgressKeys(report.parts, cutMode), [report.parts, cutMode])
  const reportFilename = project.name + (cutMode === 'authored' ? '_otchet_model' : '_otchet_predlozhenie')
  const previewPart = preview && report.parts.find((part) => part.id === preview.part.id)
  const previewPiece = preview?.piece && previewPart?.pieces.find((piece) => piece.index === preview.piece?.index)

  const totalDone = useMemo(() => {
    let n = 0
    for (const part of report.parts)
      for (const pc of part.pieces) if (doneSet.has(progressKeys.get(pc)!)) n += pc.qty
    return n
  }, [report.parts, doneSet, progressKeys])

  const query = search.trim().toLowerCase()
  const visibleParts = useMemo(() => {
    return report.parts.filter((p) => {
      if (onlyMulti && !(p.totalPieces > 1 || p.angledCuts > 0)) return false
      if (!query) return true
      const groupName = p.groupId ? (project.groups[p.groupId] ?? '') : ''
      return (
        p.name.toLowerCase().includes(query) ||
        p.profile.toLowerCase().includes(query) ||
        groupName.toLowerCase().includes(query)
      )
    })
  }, [report.parts, onlyMulti, query, project.groups])

  const visiblePartIds = useMemo(() => new Set(visibleParts.map((part) => part.id)), [visibleParts])

  // Keep the full report available for printing, independent of screen filters and disclosures.
  const grouped = useMemo(() => {
    const groups = Object.entries(project.groups)
      .map(([id, name]) => {
        const parts = report.parts.filter((p) => p.groupId === id)
        const totalLength = parts.reduce((s, p) => s + p.totalLength, 0)
        const pieces = parts.reduce((s, p) => s + p.totalPieces, 0)
        return { id, name, parts, totalLength, pieces }
      })
      .filter((g) => g.parts.length > 0)
    const ungrouped = report.parts.filter((p) => !p.groupId)
    return { groups, ungrouped }
  }, [project.groups, report.parts])

  function toggleGroup(id: string) {
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const visibleGroupIds = grouped.groups
    .filter((group) => group.parts.some((part) => visiblePartIds.has(part.id)))
    .map((group) => group.id)
  const allCollapsed = visibleGroupIds.length > 0 && visibleGroupIds.every((id) => collapsed.has(id))

  function toggleAllGroups() {
    setCollapsed((previous) => {
      const next = new Set(previous)
      for (const id of visibleGroupIds) {
        if (allCollapsed) next.delete(id)
        else next.add(id)
      }
      return next
    })
  }

  function togglePart(id: string) {
    setOpenParts((previous) => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function copyText() {
    try {
      await navigator.clipboard.writeText(reportToText(project, report))
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      download(
        new Blob([reportToText(project, report)], { type: 'text/plain;charset=utf-8' }),
        reportFilename + '.txt',
      )
    }
  }

  function downloadCsv() {
    download(new Blob([reportToCsv(report)], { type: 'text/csv;charset=utf-8' }), reportFilename + '.csv')
  }

  function renderPart(part: PartReport) {
    const partDone = todoMode
      ? part.pieces.reduce((s, pc) => s + (doneSet.has(progressKeys.get(pc)!) ? pc.qty : 0), 0)
      : 0
    const allPartDone = todoMode && partDone === part.totalPieces
    const expanded = todoMode || openParts.has(part.id)
    const panelId = 'report-part-' + part.id
    const visible = visiblePartIds.has(part.id)
    return (
      <div className={'report-part' + (allPartDone ? ' is-done' : '') + (visible ? '' : ' report-screen-filtered')} key={part.id}>
        <div className="report-part-head">
          {!todoMode && (
            <button
              type="button"
              className="report-part-toggle report-screen-only"
              aria-expanded={expanded}
              aria-controls={panelId}
              aria-label={`Резы: ${part.name}`}
              title={expanded ? 'Свернуть резы' : 'Показать резы'}
              onClick={() => togglePart(part.id)}
            >
              {expanded ? <ChevronDown aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}
            </button>
          )}
          {editingId === part.id ? (
            <form
              className="report-rename-form"
              onSubmit={(e) => {
                e.preventDefault()
                commitRename()
              }}
            >
              <input
                className="field report-rename-input"
                value={editDraft}
                maxLength={70}
                autoFocus
                onFocus={(e) => e.target.select()}
                onChange={(e) => setEditDraft(e.target.value)}
                onBlur={commitRename}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.stopPropagation()
                    setEditingId(null)
                  }
                }}
              />
            </form>
          ) : (
            <>
              <button
                type="button"
                className="report-part-name"
                title="Показать деталь в 3D"
                onClick={() => setPreview({ part })}
              >
                {part.name}
              </button>
              <button
                type="button"
                className="report-rename-btn"
                title="Переименовать деталь"
                aria-label="Переименовать деталь"
                onClick={() => {
                  setEditingId(part.id)
                  setEditDraft(part.name)
                }}
              >
                <Pencil />
              </button>
            </>
          )}
          <span className="report-badge">{part.profile}</span>
          <span className="report-badge parts">{pluralPieces(part.totalPieces)}</span>
          {part.symmetric && <span className="report-badge group">симметрия</span>}
          {todoMode && (
            <span className={'report-badge todo' + (allPartDone ? ' complete' : '')}>
              {partDone}/{part.totalPieces} готово
            </span>
          )}
          <span className="report-part-len">{fmt(part.totalLength, 1)} мм</span>
        </div>
        <div
          id={panelId}
          className="report-table-wrap report-expanded-only"
          data-collapsed={!expanded}
          tabIndex={0}
          role="region"
          aria-label={`Карта резки: ${part.name}`}
        >
          <table className="report-table compact">
            <thead>
              <tr>
                <th className="col-num">#</th>
                <th>Деталь</th>
                <th className="col-qty">Кол-во</th>
                <th>Длина заготовки</th>
                <th>Рез 1 (начало)</th>
                <th>Рез 2 (конец)</th>
              </tr>
            </thead>
            <tbody>
              {part.pieces.map((pc) => {
                const key = progressKeys.get(pc)!
                const checked = doneSet.has(key)
                return (
                  <tr key={pc.index} className={todoMode && checked ? 'row-done' : ''}>
                    <td className="col-num">
                      <span className="num-cell">
                        <span>{pc.index}</span>
                        {todoMode && (
                          <input
                            type="checkbox"
                            className="todo-check"
                            checked={checked}
                            disabled={waitingForMarking}
                            aria-label={`Отметить часть ${pc.index} детали ${part.name}`}
                            onChange={() => checklist.toggle(key)}
                          />
                        )}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="row-part-link"
                        title="Показать на 3D-сцене"
                        onClick={() => setPreview({ part, piece: pc })}
                      >
                        {part.name}
                        {part.pieces.length > 1 ? ` · ч.${pc.index}` : ''}
                      </button>
                    </td>
                    <td className="col-qty">
                      <span className={'qty-pill' + (pc.qty > 1 ? ' multi' : '')}>×{pc.qty}</span>
                    </td>
                    <td>
                      <strong className="piece-len">{fmt(pc.cutLength, 1)} мм</strong>
                      {!!pc.overlengthQty && (
                        <span className="warning block text-xs print:text-black">Длиннее 6 м: {pc.overlengthQty} шт.</span>
                      )}
                      {pc.curved && <span className="report-tag">гиб</span>}
                      {pc.trimmedMm > 0.5 && (
                        <span className="report-trim" title="Убрано врезание в соседнюю трубу">
                          −{fmt(pc.trimmedMm, 1)} мм
                        </span>
                      )}
                    </td>
                    <td>
                      <CutMarking piece={pc} side="start" pending={cad.pending} onPreview={setCutTemplate} />
                    </td>
                    <td>
                      <CutMarking piece={pc} side="end" pending={cad.pending} onPreview={setCutTemplate} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    )
  }

  const todoPct = report.totalPieces > 0 ? Math.round((totalDone / report.totalPieces) * 100) : 0

  return (
    <div className="report-page">
      <header className="report-top">
        <div className="report-wrap report-top-inner">
          <div className="report-top-left">
            <button type="button" className="btn report-back" onClick={onBack} title="Вернуться в 3D-редактор (Esc)">
              <ArrowLeft />
              <span>В редактор</span>
            </button>
            <img src="/mark.svg" alt="" width="28" className="report-logo-mark" />
            <nav className="report-crumbs" aria-label="Навигация">
              <button type="button" className="report-home-link" onClick={onHome}>
                Проекты
              </button>
              <span className="report-crumb-sep" aria-hidden="true">
                /
              </span>
              <span className="report-project-name" title={project.name}>
                {project.name}
              </span>
            </nav>
            {failed && <span className="report-save-warn warning">Ошибка сохранения</span>}
            {mcpStatus && mcpStatus.port !== null && (
              <button
                type="button"
                className={'mcp-badge ' + (mcpStatus.connected ? 'online' : 'offline')}
                title="Открыть статус и журнал команд MCP"
                onClick={onOpenMcp}
              >
                <i />
                MCP{mcpLogCount > 0 ? ` · ${mcpLogCount}` : ''}
              </button>
            )}
          </div>
          <div className="report-top-actions">
            <button
              type="button"
              className={'btn' + (todoMode ? ' todo-active' : '')}
              aria-pressed={todoMode}
              onClick={checklist.toggleEnabled}
            >
              <ListChecks />
              Режим туду{todoMode ? ` · ${totalDone}/${report.totalPieces}` : ''}
            </button>
            {todoMode && totalDone > 0 && (
              <button
                type="button"
                className="btn"
                title="Сбросить отметки выбранной схемы"
                onClick={() => checklist.clear(cutMode)}
              >
                <RotateCcw />
                Сбросить
              </button>
            )}
            <button type="button" className="btn" onClick={copyText} disabled={waitingForMarking}>
              {copied ? <Check /> : <Copy />}
              {copied ? 'Скопировано' : 'Копировать текст'}
            </button>
            <button type="button" className="btn" onClick={downloadCsv} disabled={waitingForMarking}>
              <Download />
              Скачать CSV
            </button>
            <button type="button" className="btn primary" onClick={() => window.print()} disabled={waitingForMarking}>
              <Printer />
              Печать
            </button>
          </div>
        </div>
      </header>

      <main className="report-main report-wrap">
        <div className="report-page-head">
          <div>
            <h1>Отчёт по материалу и резке</h1>
            <p className="report-subtitle">
              {project.name} · {report.totalParts} дет., {report.totalPieces} ч.
              {report.totalRoutes > 0 ? ` · ${report.totalRoutes} трасс` : ''}
            </p>
          </div>
          {todoMode && report.totalPieces > 0 && (
            <div className="report-todo-progress" aria-label={`Прогресс резки: ${totalDone} из ${report.totalPieces}`}>
              <div className="report-todo-meta">
                <span>Готовность резки</span>
                <strong>
                  {totalDone}/{report.totalPieces} ({todoPct}%)
                </strong>
              </div>
              <div className="report-todo-bar">
                <div className="report-todo-fill" style={{ width: `${todoPct}%` }} />
              </div>
            </div>
          )}
        </div>

        {checklist.resetLegacy && (
          <p role="status" className="warning text-sm print:hidden">
            Старые отметки резки сброшены: они хранились по номеру строки и не привязаны к заготовкам.
          </p>
        )}

        <div className="report-cut-plan">
          <label className="report-cut-mode">
            Схема стыков
            <select
              className="field"
              aria-label="Схема стыков"
              value={cutMode}
              onChange={(e) => changeCutMode(e.target.value === 'authored' ? 'authored' : 'suggested')}
            >
              <option value="suggested">Автопредложение</option>
              <option value="authored">Как в STEP</option>
            </select>
          </label>
          <p role="status">
            {cutMode === 'authored'
              ? 'Как в STEP: используются только сохранённые правила. Скрытые трубы участвуют в подрезке, но не попадают в список.'
              : 'Автопредложение по видимым трубам. Может отличаться от модели и STEP; не изменяет проект.'}
          </p>
        </div>

        <div className="report-cards">
          <div className="report-card accent">
            <span>Всего материала</span>
            <strong>{fmt(report.totalNetMm / 1000, 1)} м</strong>
            <small title="Длина всех труб и трасс, включая скрытые, до подрезки">
              Общая длина модели: {fmt(modelLengthMm)} мм
            </small>
            <small>
              С запасом {wastePct}% по метражу: {fmt(report.totalWithWasteMm / 1000, 1)} м
            </small>
            {report.stock6m.overlengthQty === 0 && (
              <small>Оценка закупки с запасом: {report.totalBars6m} × 6 м</small>
            )}
          </div>
          <div className="report-card">
            <span>Деталей / частей</span>
            <strong>
              {report.totalParts} дет. → {report.totalPieces} ч.
            </strong>
            <small>
              {report.hiddenParts > 0 ? `Скрыто деталей: ${report.hiddenParts}` : 'Контуры разбиты по изломам'}
            </small>
          </div>
          <div className="report-card">
            <span>Угловые и фигурные резы</span>
            <strong>{report.totalAngledCuts}</strong>
            <small>
              {report.totalTrimmedMm > 0.5
                ? `Учтена подрезка стыков: −${fmt(report.totalTrimmedMm)} мм`
                : 'Без нахлёстов труб в стыках'}
            </small>
          </div>
          {report.totalRoutes > 0 && (
            <div className="report-card">
              <span>Магистрали и проводка</span>
              <strong>{fmt(report.totalRoutesMm / 1000, 1)} м</strong>
              <small>
                Трасс: {report.totalRoutes} · Фитингов: {report.totalFittings} шт.
              </small>
            </div>
          )}
        </div>

        {(waitingForMarking || report.stock6m.overlengthQty > 0 || tightRoutes > 0) && (
          <div className="report-alerts grid gap-1 text-sm">
            {waitingForMarking && (
              <p role="status">Рассчитываем контуры реза. Печать, выгрузка и отметки станут доступны после расчёта.</p>
            )}
            {report.stock6m.overlengthQty > 0 && (
              <p className="warning print:text-black" role="status">
                Заготовок длиннее 6 м: {report.stock6m.overlengthQty} шт. Для них нужны хлысты другой длины;
                в расчёт хлыстов 6 м они не включены.
              </p>
            )}
            {tightRoutes > 0 && (
              <p className="warning print:text-black" role="status">
                Трасс с малым радиусом изгиба: {tightRoutes}. Проверьте раздел «Магистрали и проводка».
              </p>
            )}
          </div>
        )}

        <div className="report-secondary">
          <ProfileStockSection report={report} onWasteChange={setWastePct} />
          {report.routes.length > 0 && (
            <ReportDisclosure
              headingId="report-routes-heading"
              title={`Магистрали и проводка (${report.routes.length})`}
            >
              <div className="report-table-wrap" tabIndex={0} role="region" aria-labelledby="report-routes-heading">
                <table className="report-table">
                  <thead>
                    <tr>
                      <th>Трасса</th>
                      <th>Тип</th>
                      <th>Ø</th>
                      <th>Длина</th>
                      <th>Мин. радиус</th>
                      <th>Фитинги</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.routes.map((rt) => (
                      <tr key={rt.id}>
                        <td>
                          <strong>{rt.name}</strong>
                        </td>
                        <td>{rt.kindLabel}</td>
                        <td>Ø{fmt(rt.diameter, 1)} мм</td>
                        <td>{fmt(rt.lengthMm, 1)} мм</td>
                        <td>
                          {rt.minBendRadiusMm === null ? (
                            'прямая'
                          ) : rt.tightBend ? (
                            <span className="warning" title={`Рекомендуется ≥ ${fmt(rt.limitBendRadiusMm)} мм`}>
                              R{fmt(rt.minBendRadiusMm, 1)} мм (мало!)
                            </span>
                          ) : (
                            `R${fmt(rt.minBendRadiusMm, 1)} мм`
                          )}
                        </td>
                        <td>
                          {rt.fittingsCount}× {rt.fittingLabel}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </ReportDisclosure>
          )}

        </div>

        <section className="report-section">
          <div className="report-section-head">
            <h2>
              Карта резки <span className="report-screen-only">({visibleParts.length} из {report.parts.length})</span>
            </h2>
            <div className="report-controls">
              {report.parts.length > 0 && (
                <label className="field report-search">
                  <Search />
                  <input
                    placeholder="Поиск детали или профиля"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                  {search && (
                    <button type="button" title="Очистить" onClick={() => setSearch('')}>
                      <X />
                    </button>
                  )}
                </label>
              )}
              {!todoMode && visibleGroupIds.length > 0 && (
                <button type="button" className="report-link" onClick={toggleAllGroups}>
                  {allCollapsed ? 'Развернуть группы' : 'Свернуть группы'}
                </button>
              )}
              <label className="report-filter">
                <input type="checkbox" checked={onlyMulti} onChange={(e) => setOnlyMulti(e.target.checked)} />
                Только составные и с подрезкой
              </label>
            </div>
          </div>
          {report.parts.length > 0 ? (
            <div className="report-parts">
              {grouped.groups.map((g) => {
                const isCollapsed = !todoMode && collapsed.has(g.id)
                const hasVisibleParts = g.parts.some((part) => visiblePartIds.has(part.id))
                const panelId = 'report-group-' + g.id
                return (
                  <div className={'report-group' + (hasVisibleParts ? '' : ' report-screen-filtered')} key={g.id}>
                    <button
                      type="button"
                      className="report-group-head"
                      onClick={() => toggleGroup(g.id)}
                      aria-expanded={!isCollapsed}
                      aria-controls={panelId}
                      disabled={todoMode}
                    >
                      {!todoMode && (isCollapsed
                        ? <ChevronRight className="report-disclosure-icon" aria-hidden="true" />
                        : <ChevronDown className="report-disclosure-icon" aria-hidden="true" />)}
                      <Folder />
                      <span className="report-group-name">{g.name}</span>
                      <small className="report-group-count">
                        {g.parts.length} дет. · {pluralPieces(g.pieces)}
                      </small>
                      <span className="report-group-len">{fmt(g.totalLength / 1000, 1)} м</span>
                    </button>
                    <div id={panelId} className="report-group-leaves report-expanded-only" data-collapsed={isCollapsed}>
                      {g.parts.map(renderPart)}
                    </div>
                  </div>
                )
              })}
              {grouped.ungrouped.map(renderPart)}
            </div>
          ) : (
            <p className="report-empty">В проекте нет видимых деталей для карты резки.</p>
          )}
          {visibleParts.length === 0 && report.parts.length > 0 && (
            <p className="report-empty report-screen-only">По текущему фильтру детали не найдены.</p>
          )}
        </section>

        <footer className="report-hint">
          У двойного скоса отметки по рёбрам отсчитываются от начала заготовки. На схеме утолщена верхняя грань.
          Развёртки печатайте в масштабе 100 % и проверьте контрольный отрезок 50 мм.
        </footer>
      </main>

      {cutTemplate && <CutTemplatePreview {...cutTemplate} onClose={() => setCutTemplate(null)} />}
      {previewPart && (
        <PartPreviewModal
          project={model}
          cuts={cad.cuts}
          partReport={previewPart}
          piece={previewPiece}
          close={() => setPreview(null)}
        />
      )}
    </div>
  )
}
