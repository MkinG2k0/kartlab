import { useRef, type MouseEvent, type ReactNode } from 'react'
import { ProjectHomeHero } from './ProjectHomeHero'
import { ObjectLibrary } from './ObjectLibrary'
import { ProjectBrowseFilters } from './ProjectBrowseFilters'
import {
  Blocks,
  Box,
  CircleHelp,
  Clock3,
  Copy,
  Download,
  Ellipsis,
  FileText,
  Folder,
  HardDrive,
  Keyboard,
  Layers,
  Pencil,
  Star,
  Trash2,
} from 'lucide-react'
import { empty, parseProject, uid, type CustomObjectDef, type Project } from '@/entities/project'
import { backup, ProjectImportError, type ProjectPatch } from '@/entities/project/repository'
import { Help } from '@/features/project-help'
import { Logo, Modal, NameForm } from '@/shared/ui'
import { templates } from '@/entities/project/repository'
import { parseCustomObjectJson } from '@/entities/project/catalog'
import { getCustomObjectRegistry } from '@/entities/project/catalog'
import { Thumbnail } from '@/widgets/project-preview'
import type { McpStatusInfo } from '@/shared/api/mcp/mcpStatus'

export type ProjectsDialog =
  | { kind: 'new' | 'rename' | 'delete' | 'copy'; item: Project }
  | { kind: 'deleteCustom'; item: CustomObjectDef }
const tabs = ['Проекты', 'Избранное', 'Шаблоны', 'Конструктор объектов']
type Props = {
  projects: Project[]
  customObjects: CustomObjectDef[]
  failed: boolean
  tab: number
  setTab: (tab: number) => void
  list: boolean
  setList: (list: boolean) => void
  sort: number
  setSort: (sort: number) => void
  search: string
  setSearch: (search: string) => void
  menu: string
  setMenu: (menu: string) => void
  dialog?: ProjectsDialog
  show: (dialog: ProjectsDialog | undefined) => void
  help: string
  setHelp: (help: string) => void
  error: string
  setError: (message: string) => void
  mcpStatus: McpStatusInfo
  mcpLogCount: number
  openMcp: () => void
  mcpDialog: ReactNode
  create: (project: Project) => Promise<void>
  patch: (id: string, fields: ProjectPatch) => void
  remove: (project: Project) => void
  open: (project: Project) => void
  openReport: (project: Project) => void
  openCustomBuilder: (id?: string, definition?: CustomObjectDef) => void
  saveCustomObject: (def: CustomObjectDef, expectedDate?: number, remove?: boolean) => Promise<void>
}

export function ProjectsPage({
  projects, customObjects, failed, tab, setTab, list, setList, sort, setSort, search, setSearch,
  menu, setMenu, dialog, show, help, setHelp, error, setError, mcpStatus, mcpLogCount, openMcp, mcpDialog,
  create, patch, remove, open, openReport, openCustomBuilder, saveCustomObject,
}: Props) {
  const input = useRef<HTMLInputElement>(null)
  const customInput = useRef<HTMLInputElement>(null)
  function toggle(e: MouseEvent, id: string) {
    e.stopPropagation()
    setMenu(menu === id ? '' : id)
  }
  function save(name: string) {
    if (!dialog || dialog.kind === 'delete' || dialog.kind === 'deleteCustom') return
    const { kind, item } = dialog
    const p = { ...item, name, date: Date.now() }
    if (kind === 'rename') patch(item.id, { name })
    else create({ ...p, id: uid(), star: false })
    show(undefined)
  }
  const visible = (tab === 2 ? templates : projects)
    .filter((p) => (tab !== 1 || p.star) && p.name.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) =>
      sort === 1
        ? a.name.localeCompare(b.name, 'ru', { numeric: true })
        : sort === 2
          ? b.parts.length + (b.objects?.length ?? 0) - (a.parts.length + (a.objects?.length ?? 0))
          : b.date - a.date,
    )
  const filters = { list, setList, sort, setSort, search, setSearch, menu, setMenu, toggle }
  const changeTab = (i: number) => {
    setTab(i)
    setSearch('')
  }
  return (
    <div className="home">
      <header className="top">
        <div className="wrap flex items-center">
          <Logo back={() => changeTab(0)} />
          <nav className="flex">
            {[Folder, Star, Layers, Blocks].map((Icon, i) => (
              <button key={i} onClick={() => changeTab(i)} className={tab === i ? 'active' : ''}>
                <Icon />
                {i === 3 ? 'Объекты' : tabs[i]}
              </button>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            {mcpStatus.port !== null && (
              <button
                type="button"
                className={'mcp-badge ' + (mcpStatus.connected ? 'online' : 'offline')}
                title="Открыть статус и журнал команд MCP"
                onClick={openMcp}
              >
                <i />
                MCP{mcpLogCount > 0 ? ` · ${mcpLogCount}` : ''}
              </button>
            )}
            <button className="local" onClick={() => setHelp('help')}>
              <HardDrive />
              {failed ? 'Ошибка сохранения' : 'Локально'}
            </button>
            <button title="Горячие клавиши" className="icon" onClick={() => setHelp('keys')}>
              <Keyboard />
            </button>
            <button title="Справка" className="icon" onClick={() => setHelp('help')}>
              <CircleHelp />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        {tab !== 3 && <ProjectHomeHero
          create={() => show({ kind: 'new', item: empty('Новый карт ' + (projects.length + 1)) })}
          importProject={() => input.current?.click()}
          showObjects={() => changeTab(3)}
        />}
        <input
          type="file"
          accept=".json"
          aria-label="Импорт проекта из JSON"
          ref={input}
          hidden
          onChange={async (e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file)
              try {
                await create(parseProject(await file.text()))
              } catch (error) {
                setError(error instanceof ProjectImportError ? error.message : 'Выберите файл .kart.json, сохранённый из KartLab.')
              }
          }}
        />
        <input
          type="file"
          accept=".json"
          aria-label="Импорт шаблона объекта из JSON"
          ref={customInput}
          hidden
          onChange={async (e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file)
              try {
                const def = parseCustomObjectJson(await file.text())
                const existing = getCustomObjectRegistry().find((current) => current.id === def.id)
                if (existing) {
                  if (!window.confirm(`Обновить шаблон «${existing.name}» во всех проектах из файла?`)) return
                  await saveCustomObject(
                    { ...def, star: existing.star, date: Math.max(Date.now(), existing.date + 1) },
                    existing.date,
                  )
                } else {
                  await saveCustomObject(def)
                }
                setTab(3)
              } catch (error) {
                setError(error instanceof Error ? error.message : 'Не удалось импортировать объект.')
              }
          }}
        />
        {failed && (
          <p className="warning">Не все данные удалось сохранить или восстановить. Перед закрытием скачайте важные проекты в JSON.</p>
        )}
        {tab === 3 ? (
          <ObjectLibrary
            {...filters}
            customObjects={customObjects}
            projects={projects}
            importObject={() => customInput.current?.click()}
            openCustomBuilder={openCustomBuilder}
            deleteObject={(item) => show({ kind: 'deleteCustom', item })}
          />
        ) : <>
          <div className="project-bar flex items-center">
            <h2>{tab === 0 ? 'Мои проекты' : tabs[tab]} <small>{visible.length}</small></h2>
            <ProjectBrowseFilters {...filters} placeholder="Поиск проектов" />
          </div>
          <div className={list ? 'cards rows' : 'cards'}>
            {visible.map((p) => {
                const start = () =>
                  tab === 2 ? show({ kind: 'copy', item: { ...p, name: p.name + ' · копия' } }) : open(p)
                const n = p.parts.length + (p.objects?.length ?? 0)
                return (
                  <article className="card" key={p.id}>
                    <button className="card-body" onClick={start}>
                      <Thumbnail p={p} />
                      <div className="info">
                        <h3>{p.name}</h3>
                        <div className="meta flex items-center">
                          <span>
                            <Box />
                            {n}{' '}
                            {n % 10 === 1 && n % 100 !== 11
                              ? 'деталь'
                              : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100)
                                ? 'детали'
                                : 'деталей'}
                          </span>
                          <i />
                          {tab === 2 ? (
                            <span>{p.parts[0].round ? 'Круглая труба' : 'Квадратная труба'}</span>
                          ) : (
                            <span title={new Date(p.date).toLocaleString('ru')}>
                              <Clock3 />
                              {new Date(p.date)
                                .toLocaleDateString('ru', { day: 'numeric', month: 'short', year: 'numeric' })
                                .replace(' г.', '')}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                    {tab !== 2 && (
                      <>
                        <button
                          className={'favorite icon ' + (p.star ? 'star' : '')}
                          title={p.star ? 'Убрать из избранного' : 'В избранное'}
                          onClick={() => patch(p.id, { star: !p.star })}
                        >
                          <Star fill={p.star ? 'currentColor' : 'none'} />
                        </button>
                        <button className="more icon" title="Меню проекта" onClick={(e) => toggle(e, p.id)}>
                          <Ellipsis />
                        </button>
                        {menu === p.id && (
                          <div className="pop card-menu">
                            <button onClick={() => openReport(p)}>
                              <FileText />
                              Отчёт по материалу
                            </button>
                            <button onClick={() => show({ kind: 'rename', item: p })}>
                              <Pencil />
                              Переименовать
                            </button>
                            <button
                              onClick={() => show({ kind: 'copy', item: { ...p, name: p.name + ' · копия' } })}
                            >
                              <Copy />
                              Дублировать
                            </button>
                            <button onClick={() => backup(p, customObjects)}>
                              <Download />
                              Скачать JSON
                            </button>
                            <button className="danger" onClick={() => show({ kind: 'delete', item: p })}>
                              <Trash2 />
                              Удалить
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </article>
                )
              })}
        </div>
          {!visible.length && (
            <div className="empty">
              {search ? 'По запросу ничего не найдено' : tab === 1
                ? 'Отметьте проект звёздочкой, чтобы добавить его сюда.'
                : 'Создайте карт или откройте шаблон.'}
            </div>
          )}
        </>}
      </main>
      {dialog &&
        (dialog.kind === 'delete' ? (
          <Modal title="Удалить проект?" close={() => show(undefined)}>
            <p>«{dialog.item.name}» будет удалён из этого браузера.</p>
            <div className="actions">
              <button className="btn" onClick={() => show(undefined)}>
                Отмена
              </button>
              <button
                className="btn danger"
                onClick={() => {
                  remove(dialog.item)
                  show(undefined)
                }}
              >
                Удалить
              </button>
            </div>
          </Modal>
        ) : dialog.kind === 'deleteCustom' ? (
          <Modal title="Удалить объект?" close={() => show(undefined)}>
            <p>«{dialog.item.name}» будет удалён из библиотеки объектов.</p>
            <div className="actions">
              <button className="btn" onClick={() => show(undefined)}>
                Отмена
              </button>
              <button
                className="btn danger"
                onClick={() => {
                  void saveCustomObject(dialog.item, undefined, true).catch(() => {})
                  show(undefined)
                }}
              >
                Удалить
              </button>
            </div>
          </Modal>
        ) : (
          <NameForm
            title={
              dialog.kind === 'new'
                ? 'Новый карт'
                : dialog.kind === 'copy'
                  ? 'Создать копию'
                  : 'Переименовать проект'
            }
            initial={dialog.item.name}
            save={save}
            close={() => show(undefined)}
            action={dialog.kind === 'rename' ? 'Сохранить' : 'Создать'}
          />
        ))}
      {help && <Help keys={help === 'keys'} close={() => setHelp('')} />}
      {mcpDialog}
      {error && (
        <Modal title="Ошибка импорта" close={() => setError('')}>
          <p>{error}</p>
        </Modal>
      )}
    </div>
  )
}
