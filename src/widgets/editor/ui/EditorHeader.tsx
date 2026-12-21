import {
  Send,
  ArrowLeft, Camera, Check, CircleHelp, Download, FileText, Keyboard, ListChecks, PanelLeft,
  Pencil, Redo2, Ruler, ScanEye, Undo2,
} from 'lucide-react'
import { MAX_HISTORY } from '@/entities/project/repository'
import type { McpStatusInfo } from '@/shared/api/mcp/mcpStatus'

type Props = {
  projectName: string
  iconsOnly: boolean
  template?: { show: boolean; toggle: () => void }
  failed: boolean
  profileOwner?: string
  back: () => void
  rename: () => void
  mcpStatus?: McpStatusInfo
  mcpLogCount: number
  onOpenMcp?: () => void
  left: boolean
  toggleList: () => void
  history: {
    pen: boolean
    canUndo: boolean
    canRedo: boolean
    undoCount: number
    redoCount: number
    undo: () => void
    redo: () => void
  }
  measureMode: boolean
  toggleMeasurements: () => void
  assemblyOpen: boolean
  assemblySummary: { done: number; total: number }
  openAssembly: () => void
  inspectOpen: boolean
  openInspect: () => void
  showKeys: () => void
  showHelp: () => void
  openReport?: () => void
  openPhoto?: () => void
  openPublish?: () => void
  openExport: () => void
}

export function EditorHeader({
  projectName, iconsOnly, template, failed, profileOwner, back, rename, mcpStatus, mcpLogCount, onOpenMcp, left,
  toggleList, history, measureMode, toggleMeasurements, assemblyOpen, assemblySummary,
  openAssembly, inspectOpen, openInspect, showKeys, showHelp, openReport, openPhoto, openPublish, openExport,
}: Props) {
  return (
    <header className="ed-head flex items-center">
      {!template && (
        <>
          <button className="icon" title="К проектам" onClick={back}>
            <ArrowLeft />
          </button>
          <img src="/mark.svg" alt="" width="31" />
          <button className="project-title" onClick={rename} title="Переименовать проект">
            <span>{projectName}</span>
            <Pencil />
          </button>
          {!profileOwner && <span className={'save-status ' + (failed ? 'warning' : '')}>
            {!failed && <Check />}
            {failed ? 'Ошибка сохранения' : 'Локально'}
          </span>}
        </>
      )}
      {template && (
        <button
          type="button"
          className={'btn' + (template.show ? ' primary' : '')}
          aria-pressed={template.show}
          onClick={template.toggle}
        >
          Параметры шаблона
        </button>
      )}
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
      <div className="ml-auto flex gap-1 items-center">
        {(assemblyOpen || measureMode) && (
          <button
            type="button"
            className={'icon ' + (left ? 'enabled' : '')}
            title="Список деталей"
            aria-pressed={left}
            onClick={() => toggleList()}
          >
            <PanelLeft />
          </button>
        )}
        {!assemblyOpen && (
          <>
            <button
              className="icon history-btn"
              aria-label="Назад"
              disabled={!history.canUndo}
              title={'Назад (' + history.undoCount + '/' + MAX_HISTORY + ') · Ctrl Z'}
              onClick={history.undo}
            >
              <Undo2 />
              {!history.pen && history.undoCount > 0 && <span>{history.undoCount}</span>}
            </button>
            <button
              className="icon history-btn"
              aria-label="Вперёд"
              disabled={!history.canRedo}
              title={'Вперёд (' + history.redoCount + '/' + MAX_HISTORY + ') · Ctrl Y'}
              onClick={history.redo}
            >
              <Redo2 />
              {!history.pen && history.redoCount > 0 && <span>{history.redoCount}</span>}
            </button>
            <i />
          </>
        )}
        <button title="Горячие клавиши" className="icon shortcuts" onClick={showKeys}>
          <Keyboard />
        </button>
        <button title="Справка" className="icon" onClick={showHelp}>
          <CircleHelp />
        </button>
        {!template && (
          <button
            type="button"
            className={'btn' + (measureMode ? ' primary' : '')}
            title="Замеры"
            aria-label="Замеры"
            aria-pressed={measureMode}
            onClick={toggleMeasurements}
          >
            <Ruler />
            {!iconsOnly && <span className="measure-mode-label">Замеры</span>}
          </button>
        )}
        <button
          type="button"
          className={'btn' + (assemblyOpen ? ' primary' : '')}
          title="Пошаговая сборка рамы с группировкой и сохранением прогресса"
          aria-label="Сборка шаг за шагом"
          aria-pressed={assemblyOpen}
          onClick={openAssembly}
        >
          <ListChecks />
          {!iconsOnly && <span>Сборка</span>}
          {assemblySummary.done > 0 && assemblySummary.total > 0 && (
            <span className="asm-btn-badge">
              {assemblySummary.done}/{assemblySummary.total}
            </span>
          )}
        </button>
        <button
          type="button"
          className={'btn' + (inspectOpen ? ' primary' : '')}
          title="Инспекция: сечение, кинематика, жёсткость и посадка"
          aria-label="Инспекция"
          aria-pressed={inspectOpen}
          onClick={openInspect}
        >
          <ScanEye />
          {!iconsOnly && <span>Инспекция</span>}
        </button>
        {!template && openPublish && (
          <button type="button" className="btn" aria-label="Опубликовать сборку" title="Опубликовать сборку" onClick={openPublish}>
            <Send />
          </button>
        )}
        {!template && openPhoto && (
          <button type="button" className="btn" aria-label="Фоторежим" title="Фоторежим" onClick={openPhoto}>
            <Camera aria-hidden="true" />
            {!iconsOnly && <span>Фото</span>}
          </button>
        )}
        {openReport && (
          <button
            type="button"
            className="btn"
            aria-label="Отчёт"
            title="Отчёт по материалу и резке"
            onClick={openReport}
          >
            <FileText />
            {!iconsOnly && <span>Отчёт</span>}
          </button>
        )}
        <button type="button" className="btn primary" aria-label="Экспорт" title="Экспорт" onClick={openExport}>
          <Download />
          {!iconsOnly && <span>Экспорт</span>}
        </button>
      </div>
    </header>
  )
}
