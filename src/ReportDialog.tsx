import { useEffect, useMemo, useState } from 'react'
import { Check, ChevronDown, ChevronRight, Copy, Download, Folder, ListChecks, Pencil, RotateCcw } from 'lucide-react'
import { Modal } from './ui'
import { download, fmt, type Project } from './model'
import type { CutMesh } from './joints'
import { buildProjectReport, formatCutAngle, reportToCsv, reportToText, type CutPiece, type PartReport } from './report'
import { PartPreviewModal } from './PartPreviewModal'
import './report.css'

type Props = {
  project: Project
  cuts: Map<string, CutMesh>
  close: () => void
  onRenamePart?: (id: string, name: string) => void
}

type TodoStorage = { enabled: boolean; done: string[] }

function todoKey(projectId: string) {
  return 'kartlab.reportTodo.' + projectId
}

function loadTodo(projectId: string): TodoStorage {
  try {
    const raw = localStorage.getItem(todoKey(projectId))
    if (!raw) return { enabled: false, done: [] }
    const parsed = JSON.parse(raw) as Partial<TodoStorage>
    return {
      enabled: Boolean(parsed.enabled),
      done: Array.isArray(parsed.done) ? parsed.done.filter((x): x is string => typeof x === 'string') : [],
    }
  } catch {
    return { enabled: false, done: [] }
  }
}

function saveTodo(projectId: string, state: TodoStorage) {
  try {
    localStorage.setItem(todoKey(projectId), JSON.stringify(state))
  } catch {
    /* Ignore storage quota/privacy errors. */
  }
}

function pieceId(partId: string, index: number) {
  return partId + ':' + index
}

function pluralPieces(n: number) {
  const mod10 = n % 10
  const mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11) return `${n} часть`
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${n} части`
  return `${n} частей`
}

export function ReportDialog({ project, cuts, close, onRenamePart }: Props) {
  const [wastePct, setWastePct] = useState(10)
  const [onlyMulti, setOnlyMulti] = useState(false)
  const [copied, setCopied] = useState(false)
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set())
  const [todoMode, setTodoMode] = useState(() => loadTodo(project.id).enabled)
  const [doneSet, setDoneSet] = useState<Set<string>>(() => new Set(loadTodo(project.id).done))
  const [preview, setPreview] = useState<{ part: PartReport; piece?: CutPiece } | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState('')

  function commitRename() {
    if (!editingId) return
    const trimmed = editDraft.trim()
    if (trimmed) onRenamePart?.(editingId, trimmed)
    setEditingId(null)
  }

  useEffect(() => {
    const loaded = loadTodo(project.id)
    setTodoMode(loaded.enabled)
    setDoneSet(new Set(loaded.done))
  }, [project.id])

  useEffect(() => {
    saveTodo(project.id, { enabled: todoMode, done: [...doneSet] })
  }, [project.id, todoMode, doneSet])

  function togglePieceDone(key: string) {
    setDoneSet((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const report = useMemo(() => buildProjectReport(project, wastePct), [project, wastePct])
  const totalDone = useMemo(() => {
    let n = 0
    for (const part of report.parts)
      for (const pc of part.pieces) if (doneSet.has(pieceId(part.id, pc.index))) n += pc.qty
    return n
  }, [report.parts, doneSet])
  const visibleParts = onlyMulti ? report.parts.filter((p) => p.totalPieces > 1 || p.angledCuts > 0) : report.parts

  const grouped = useMemo(() => {
    const groups = Object.entries(project.groups)
      .map(([id, name]) => {
        const parts = visibleParts.filter((p) => p.groupId === id)
        const totalLength = parts.reduce((s, p) => s + p.totalLength, 0)
        const pieces = parts.reduce((s, p) => s + p.totalPieces, 0)
        return { id, name, parts, totalLength, pieces }
      })
      .filter((g) => g.parts.length > 0)
    const ungrouped = visibleParts.filter((p) => !p.groupId)
    return { groups, ungrouped }
  }, [project.groups, visibleParts])

  function toggleGroup(id: string) {
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const allCollapsed = grouped.groups.length > 0 && grouped.groups.every((g) => collapsed.has(g.id))

  function toggleAllGroups() {
    if (allCollapsed) setCollapsed(new Set())
    else setCollapsed(new Set(grouped.groups.map((g) => g.id)))
  }

  async function copyText() {
    try {
      await navigator.clipboard.writeText(reportToText(project, report))
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      download(
        new Blob([reportToText(project, report)], { type: 'text/plain;charset=utf-8' }),
        project.name + '_otchet.txt',
      )
    }
  }

  function downloadCsv() {
    download(new Blob([reportToCsv(report)], { type: 'text/csv;charset=utf-8' }), project.name + '_otchet.csv')
  }

  function renderPart(part: PartReport) {
    const partDone = todoMode
      ? part.pieces.reduce((s, pc) => s + (doneSet.has(pieceId(part.id, pc.index)) ? pc.qty : 0), 0)
      : 0
    const allPartDone = todoMode && partDone === part.totalPieces
    return (
      <div className={'report-part' + (allPartDone ? ' is-done' : '')} key={part.id}>
        <div className="report-part-head">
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
              {onRenamePart && (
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
              )}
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
              const key = pieceId(part.id, pc.index)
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
                          aria-label={`Отметить часть ${pc.index} детали ${part.name}`}
                          onChange={() => togglePieceDone(key)}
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
                    {pc.curved && <span className="report-tag">гиб</span>}
                    {pc.trimmedMm > 0.5 && (
                      <span className="report-trim" title="Убрано врезание в соседнюю трубу">
                        −{fmt(pc.trimmedMm, 1)} мм
                      </span>
                    )}
                  </td>
                  <td>
                    <span className={'cut-angle ' + pc.start.kind}>{formatCutAngle(pc.start)}</span>
                    {pc.start.note && <small className="cut-note">{pc.start.note}</small>}
                  </td>
                  <td>
                    <span className={'cut-angle ' + pc.end.kind}>{formatCutAngle(pc.end)}</span>
                    {pc.end.note && <small className="cut-note">{pc.end.note}</small>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    )
  }

  return (
    <>
      <Modal
        title="Отчёт по материалу и резке"
        close={() => {
          if (preview) setPreview(null)
          else close()
        }}
        wide
      >
      <div className="report-dialog">
        <div className="report-cards">
          <div className="report-card accent">
            <span>Всего материала</span>
            <strong>{fmt(report.totalNetMm / 1000, 2)} м</strong>
            <small>
              С запасом {wastePct}%: {fmt(report.totalWithWasteMm / 1000, 2)} м ({report.totalBars6m}×6 м)
            </small>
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
            <span>Резов под углом</span>
            <strong>{report.totalAngledCuts}</strong>
            <small>
              {report.totalTrimmedMm > 0.5
                ? `Учтена подрезка стыков: −${fmt(report.totalTrimmedMm, 0)} мм`
                : 'Без нахлёстов труб в стыках'}
            </small>
          </div>
          {report.totalRoutes > 0 && (
            <div className="report-card">
              <span>Магистрали и проводка</span>
              <strong>{fmt(report.totalRoutesMm / 1000, 2)} м</strong>
              <small>
                Трасс: {report.totalRoutes} · Фитингов: {report.totalFittings} шт.
              </small>
            </div>
          )}
        </div>

        {report.routes.length > 0 && (
          <div className="report-section">
            <div className="report-section-head">
              <h3>Магистрали и проводка ({report.routes.length})</h3>
            </div>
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
                        <span className="warning" title={`Рекомендуется ≥ ${rt.limitBendRadiusMm} мм`}>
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
        )}

        <div className="report-section">
          <div className="report-section-head">
            <h3>Расход по профилям</h3>
            <label className="report-waste">
              Запас на рез
              <select
                className="field"
                value={wastePct}
                onChange={(e) => setWastePct(Number(e.target.value))}
              >
                <option value={0}>0%</option>
                <option value={5}>+5%</option>
                <option value={10}>+10%</option>
                <option value={15}>+15%</option>
                <option value={20}>+20%</option>
              </select>
            </label>
          </div>
          {report.profiles.length ? (
            <table className="report-table">
              <thead>
                <tr>
                  <th>Профиль</th>
                  <th>Деталей</th>
                  <th>Частей</th>
                  <th>Чисто, м</th>
                  <th>С запасом, м</th>
                  <th>Хлыстов 6 м</th>
                </tr>
              </thead>
              <tbody>
                {report.profiles.map((prof) => (
                  <tr key={prof.profile}>
                    <td>
                      <strong>{prof.profile}</strong>
                    </td>
                    <td>{prof.parts}</td>
                    <td>{prof.pieces}</td>
                    <td>{fmt(prof.netMm / 1000, 2)}</td>
                    <td>{fmt(prof.withWasteMm / 1000, 2)}</td>
                    <td>{prof.bars6m}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="report-empty">В проекте нет видимых деталей.</p>
          )}
        </div>

        <div className="report-section grow">
          <div className="report-section-head">
            <h3>
              Карта резки ({visibleParts.length} из {report.parts.length})
            </h3>
            <div className="report-controls">
              {grouped.groups.length > 0 && (
                <button type="button" className="report-link" onClick={toggleAllGroups}>
                  {allCollapsed ? 'Развернуть группы' : 'Свернуть группы'}
                </button>
              )}
              <label className="report-filter">
                <input
                  type="checkbox"
                  checked={onlyMulti}
                  onChange={(e) => setOnlyMulti(e.target.checked)}
                />
                Только составные и угловые
              </label>
            </div>
          </div>
          <div className="report-parts">
            {grouped.groups.map((g) => {
              const isCollapsed = collapsed.has(g.id)
              return (
                <div className="report-group" key={g.id}>
                  <button
                    type="button"
                    className="report-group-head"
                    onClick={() => toggleGroup(g.id)}
                    aria-expanded={!isCollapsed}
                  >
                    {isCollapsed ? <ChevronRight /> : <ChevronDown />}
                    <Folder />
                    <span className="report-group-name">{g.name}</span>
                    <small className="report-group-count">
                      {g.parts.length} дет. · {pluralPieces(g.pieces)}
                    </small>
                    <span className="report-group-len">{fmt(g.totalLength / 1000, 2)} м</span>
                  </button>
                  {!isCollapsed && <div className="report-group-leaves">{g.parts.map(renderPart)}</div>}
                </div>
              )
            })}
            {grouped.ungrouped.map(renderPart)}
          </div>
        </div>

        <p className="report-hint">
          Длины указаны по внешней (длинной) грани заготовки с учётом подрезки врезок в соседние трубы (металл не
          пересекается). Угол <b>90°</b> — прямой рез, <b>45°</b> — рез на ус, <b>X° (скос Y°)</b> — угол к оси трубы
          и угол поворота пилы от прямого реза.
        </p>

        <div className="actions report-actions">
          <div className="report-todo-controls">
            <button
              type="button"
              className={'btn' + (todoMode ? ' todo-active' : '')}
              aria-pressed={todoMode}
              onClick={() => setTodoMode((v) => !v)}
            >
              <ListChecks />
              Режим туду{todoMode ? ` · ${totalDone}/${report.totalPieces}` : ''}
            </button>
            {todoMode && totalDone > 0 && (
              <button
                type="button"
                className="btn"
                title="Сбросить все отметки"
                onClick={() => setDoneSet(new Set())}
              >
                <RotateCcw />
                Сбросить
              </button>
            )}
          </div>
          <div className="report-export-controls">
            <button type="button" className="btn" onClick={copyText}>
              {copied ? <Check /> : <Copy />}
              {copied ? 'Скопировано' : 'Копировать текст'}
            </button>
            <button type="button" className="btn" onClick={downloadCsv}>
              <Download />
              Скачать CSV
            </button>
            <button type="button" className="btn primary" onClick={close}>
              Закрыть
            </button>
          </div>
        </div>
      </div>
      </Modal>
      {preview && (
        <PartPreviewModal
          project={project}
          cuts={cuts}
          partReport={preview.part}
          piece={preview.piece}
          close={() => setPreview(null)}
        />
      )}
    </>
  )
}
