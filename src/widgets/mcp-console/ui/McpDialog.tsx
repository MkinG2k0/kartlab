import { RefreshCw, Trash2 } from 'lucide-react'
import { Modal } from '@/shared/ui'
import type { McpLogEntry, McpStatusInfo } from '@/shared/api/mcp/mcpStatus'

type Props = {
  status: McpStatusInfo
  logs: McpLogEntry[]
  activeProjectName?: string
  clearLogs: () => void
  close: () => void
}

function fmtTime(ts: number | null) {
  if (!ts) return '—'
  const d = new Date(ts)
  return d.toLocaleTimeString('ru-RU', { hour12: false })
}

function summarize(entry: McpLogEntry): string {
  const p = entry.params
  if (entry.error) return entry.error
  if (entry.method === 'kartlab_batch_add') {
    const n = Array.isArray(p.items) ? p.items.length : 0
    return (
      `Пакетное добавление: ${n} поз.` +
      (p.autoPin ? ' · Авто-привязка' : '') +
      (p.autoJoints ? ' · Авто-врез' : '')
    )
  }
  if (entry.method === 'kartlab_create_project') return `Проект «${String(p.name ?? '')}»`
  if (entry.method === 'kartlab_open_project') return `Открыть «${String(p.name ?? p.id ?? '')}»`
  if (
    entry.method === 'kartlab_add_line' ||
    entry.method === 'kartlab_add_contour' ||
    entry.method === 'kartlab_add_bezier'
  ) {
    const fallback =
      entry.method === 'kartlab_add_line'
        ? 'Линия'
        : entry.method === 'kartlab_add_bezier'
          ? 'Безье'
          : 'Контур'
    return String(p.name ?? fallback)
  }
  if (entry.method === 'kartlab_update_part') return String(p.targetName ?? p.name ?? p.id ?? 'Обновление детали')
  if (entry.method === 'kartlab_delete_parts') {
    const ids = Array.isArray(p.ids) ? p.ids.length : 0
    const names = Array.isArray(p.names) ? p.names.length : 0
    return `Удаление (${ids + names || String(p.group ?? '')})`
  }
  if (entry.method === 'kartlab_get_catalog') return 'Чтение каталога примитивов и сборок'
  if (entry.method === 'kartlab_add_object') {
    return `Добавить объект: ${String(p.name ?? p.type ?? '')}`
  }
  if (entry.method === 'kartlab_update_object') {
    return `Объект: ${String(p.targetName ?? p.name ?? p.id ?? '')}`
  }
  if (entry.method === 'kartlab_link_objects') {
    return `Связать узлы: ${String(p.sourceName ?? p.sourceId ?? '')} ↔ ${String(p.targetName ?? p.targetId ?? '')}`
  }
  if (entry.method === 'kartlab_unlink_objects') {
    return p.all ? 'Снять все связи объектов' : 'Отвязать узлы объекта'
  }
  if (entry.method === 'kartlab_pin_nodes') return 'Привязка узлов в точке'
  if (entry.method === 'kartlab_auto_pin') return 'Авто-привязка совпадающих узлов'
  if (entry.method === 'kartlab_unpin_nodes') return p.all ? 'Снять все привязки' : 'Разделить привязку'
  if (entry.method === 'kartlab_join_parts') return 'Соединить в контур'
  if (entry.method === 'kartlab_split_contour') return String(p.name ?? p.id ?? 'Разделение контура')
  if (entry.method === 'kartlab_mirror_parts') return 'Отразить симметрично'
  if (entry.method === 'kartlab_unlink_mirror') return 'Отвязать симметрию'
  if (entry.method === 'kartlab_merge_mirror') return 'Объединить с зеркалом'
  if (entry.method === 'kartlab_transform_parts') return 'Трансформация деталей'
  if (entry.method === 'kartlab_duplicate_parts') return 'Дублирование деталей'
  if (entry.method === 'kartlab_set_joint_rule') return p.clearAll ? 'Сброс правил стыков' : 'Правило стыка'
  if (entry.method === 'kartlab_undo') return 'Отмена (Ctrl+Z)'
  if (entry.method === 'kartlab_redo') return 'Повтор (Ctrl+Y)'
  if (entry.method === 'kartlab_capture_screenshot') {
    return `Скриншот${p.view ? ' · ' + String(p.view) : ''}${p.partName ? ' · ' + String(p.partName) : ''}`
  }
  if (entry.method === 'kartlab_set_view') {
    return `Камера${p.view ? ' · ' + String(p.view) : ''}${p.partName ? ' · ' + String(p.partName) : ''}`
  }
  if (entry.method === 'kartlab_set_auto_joints') return p.enabled ? 'Включить Авто-врез' : 'Выключить Авто-врез'
  if (entry.method === 'kartlab_inspect') return 'Проверка габаритов и стыков'
  if (entry.method === 'kartlab_get_report') return 'Расчёт отчёта по материалу'
  if (entry.method === 'kartlab_get_project') return 'Чтение геометрии проекта'
  if (entry.method === 'kartlab_apply_geometry') return 'Пакетное обновление геометрии'
  if (entry.method === 'kartlab_list_projects') return 'Список проектов'
  if (entry.method === 'kartlab_list_templates') return 'Список шаблонов'
  if (entry.method === 'kartlab_clear_project') return 'Очистка проекта'
  if (entry.method === 'kartlab_status') return 'Проверка связи'
  if (entry.method === 'kartlab_capabilities') return 'Список команд и типов'
  if (entry.method === 'kartlab_create_group') return `Создать группу «${String(p.name ?? '')}»`
  if (entry.method === 'kartlab_edit_group') {
    return p.action === 'dissolve'
      ? `Расформировать группу «${String(p.group ?? '')}»`
      : `Переименовать группу «${String(p.group ?? '')}»`
  }
  if (entry.method === 'kartlab_set_visibility') return p.visible ? 'Показать элементы' : 'Скрыть элементы'
  if (entry.method === 'kartlab_set_workspace') return 'Параметры рабочей плоскости и выделения'
  if (entry.method === 'kartlab_get_inspection') return 'Чтение состояния инспекции'
  if (entry.method === 'kartlab_set_section') return p.enabled === false ? 'Выключить сечение' : 'Настроить сечение'
  if (entry.method === 'kartlab_set_timeline') return p.close ? 'Закрыть таймлайн инспекции' : 'Управление таймлайном'
  if (entry.method === 'kartlab_set_kinematics') return p.enabled === false ? 'Сброс кинематики' : 'Проверка хода подвески'
  if (entry.method === 'kartlab_get_drive') return 'Параметры цепного привода'
  if (entry.method === 'kartlab_bind_drive') return p.preview ? 'Предпросмотр привязки привода' : 'Привязка привода'
  if (entry.method === 'kartlab_bind_endpoint') {
    return p.objectId === null ? 'Отвязать конец тяги/шланга' : 'Привязать конец тяги/шланга'
  }
  if (entry.method === 'kartlab_fillet_corner') {
    if (p.mode === 'chamfer') return p.distance ? `Фаска угла D${String(p.distance)}` : 'Лимиты фаски угла'
    if (p.mode === 'cut') {
      return p.clear ? 'Снять обрезку угла' : p.depth ? `Срез выступа ${String(p.depth)} мм` : 'Лимиты среза угла'
    }
    return p.radius ? `Скруглить угол R${String(p.radius)}` : 'Лимиты скругления угла'
  }
  if (entry.method === 'kartlab_edit_path') return `Узел контура: ${String(p.action ?? '')}`
  if (entry.method === 'kartlab_export') return `Экспорт ${String(p.format ?? '').toUpperCase()}`
  return ''
}

export function McpDialog({ status, logs, activeProjectName, clearLogs, close }: Props) {
  const okCount = logs.filter((x) => x.status === 'ok').length
  const errCount = logs.filter((x) => x.status === 'error').length

  return (
    <Modal title="MCP-сервер KartLab" close={close} wide>
      <div className="mcp-dialog">
        <div className="mcp-status-grid">
          <div className={'mcp-stat-card ' + (status.connected ? 'online' : 'offline')}>
            <span>Статус сервера</span>
            <strong>
              <i className="mcp-dot" />
              {status.connected ? 'Подключён' : 'Отключён'}
            </strong>
            <small>{status.url ?? 'Локальный мост не активен'}</small>
          </div>
          <div className="mcp-stat-card">
            <span>Активный контекст</span>
            <strong>{activeProjectName || 'Главная страница'}</strong>
            <small>
              {status.connected
                ? `Подключён с ${fmtTime(status.connectedAt)}`
                : 'Ожидание подключения (автоповтор каждые 3 с)'}
            </small>
          </div>
          <div className="mcp-stat-card">
            <span>Команды за сессию</span>
            <strong>
              {logs.length} <small className="mcp-counts">({okCount} OK · {errCount} ош.)</small>
            </strong>
            <small>Последняя: {fmtTime(status.lastActivityAt)}</small>
          </div>
        </div>

        <div className="mcp-log-head">
          <h3>История вызовов MCP ({logs.length})</h3>
          <div className="mcp-log-actions">
            <button type="button" className="btn" onClick={status.reconnect}>
              <RefreshCw />
              Переподключить
            </button>
            <button type="button" className="btn" disabled={!logs.length} onClick={clearLogs}>
              <Trash2 />
              Очистить
            </button>
          </div>
        </div>

        <div className="mcp-log-list">
          {!logs.length ? (
            <div className="mcp-empty">
              Пока не было вызовов MCP в этой вкладке. Как только ИИ отправит команду, она сразу появится здесь с
              параметрами и результатом.
            </div>
          ) : (
            logs.map((entry) => (
              <details className={'mcp-log-item ' + entry.status} key={entry.id}>
                <summary>
                  <span className="mcp-time">{fmtTime(entry.time)}</span>
                  <code className="mcp-method">{entry.method}</code>
                  <span className="mcp-summary">{summarize(entry)}</span>
                  <span className="mcp-right">
                    {entry.durationMs !== undefined && <small className="mcp-dur">{entry.durationMs} мс</small>}
                    <span className={'mcp-pill ' + entry.status}>
                      {entry.status === 'ok' ? 'OK' : entry.status === 'error' ? 'Ошибка' : 'Выполняется'}
                    </span>
                  </span>
                </summary>
                <div className="mcp-log-body">
                  {entry.imagePreview && (
                    <div className="mcp-shot">
                      <img src={entry.imagePreview} alt="MCP screenshot" />
                    </div>
                  )}
                  <div className="mcp-json-grid">
                    <div>
                      <h4>Параметры</h4>
                      <pre>{JSON.stringify(entry.params, null, 2)}</pre>
                    </div>
                    <div>
                      <h4>{entry.error ? 'Ошибка' : 'Результат'}</h4>
                      <pre>
                        {entry.error
                          ? entry.error
                          : entry.status === 'pending'
                            ? 'Выполняется...'
                            : JSON.stringify(entry.result ?? null, null, 2)}
                      </pre>
                    </div>
                  </div>
                </div>
              </details>
            ))
          )}
        </div>

        <div className="actions">
          <button type="button" className="btn primary" onClick={close}>
            Закрыть
          </button>
        </div>
      </div>
    </Modal>
  )
}
