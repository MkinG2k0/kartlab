import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowDownWideNarrow,
  Blocks,
  Box,
  Check,
  ChevronDown,
  CircleHelp,
  Clock3,
  Copy,
  Download,
  Ellipsis,
  FileText,
  Folder,
  FolderOpen,
  HardDrive,
  Keyboard,
  Layers,
  LayoutGrid,
  List,
  LoaderCircle,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react'
import '@fontsource-variable/inter'
import '@fontsource/exo-2/latin-800-italic.css'
import './style.css'
import { backup, empty, parseProject, type CustomObjectDef, type Project, uid } from './model'
import { initialize, initializeCustomObjects, write, writeCustomObject } from './storage'
import { Help, Logo, Modal, NameForm } from './ui'
import { preview } from './mesh'
import { templates } from './templates'
import { useAppMcpBridge, type McpEditorApi } from './mcpBridge'
import { McpDialog } from './McpDialog'
import { syncLinkedEndpoints } from './objectLinks'
import {
  createEmptyCustomObjectDef,
  createSampleSuspensionDef,
  evaluateCustomObject,
  exportCustomObjectJson,
  getCustomObjectRegistry,
  parseCustomObjectJson,
  setCustomObjectRegistry,
  validCustomObjectDef,
  validateCustomObjectDefDetailed,
} from './customObjects'
const Editor = lazy(() => import('./Editor'))
const ReportPage = lazy(() => import('./ReportPage'))
const ObjectBuilder = lazy(() => import('./ObjectBuilder').then((m) => ({ default: m.ObjectBuilder })))

function parseHash(hash: string): { id: string; view: 'editor' | 'report' | 'customBuilder' } {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash
  if (!raw) return { id: '', view: 'editor' }
  const slash = raw.indexOf('/')
  if (slash === -1) return { id: raw, view: 'editor' }
  const id = raw.slice(0, slash)
  const rest = raw.slice(slash + 1)
  if (id === 'custom' && rest) return { id: rest, view: 'customBuilder' }
  return { id, view: rest === 'report' ? 'report' : 'editor' }
}
const loading = (
  <div className="grid place-items-center h-dvh">
    <LoaderCircle className="animate-spin text-yellow-400" />
  </div>
)
function Thumbnail({ p }: { p: Project }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [failed, setFailed] = useState(false)
  const objs = p.objects ?? []
  useEffect(() => {
    const c = ref.current
    if (!c || (!p.parts.length && !objs.length)) return
    const io = new IntersectionObserver((events) => {
      if (events[0].isIntersecting) {
        try {
          preview(c, p.parts, objs)
        } catch {
          setFailed(true)
        }
        io.disconnect()
      }
    })
    io.observe(c)
    return () => io.disconnect()
  }, [p.parts, objs])
  return (
    <div className="thumbnail">
      {(p.parts.some((x) => !x.hidden) || objs.some((o) => !o.hidden)) && !failed ? (
        <canvas ref={ref} width={920} height={465} />
      ) : (
        <Box size={38} strokeWidth={1} />
      )}
    </div>
  )
}
function CustomThumbnail({ def }: { def: CustomObjectDef }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [failed, setFailed] = useState(false)
  const hasVisible = def.items.some((x) => !x.hidden) || def.parts.some((x) => !x.hidden)
  useEffect(() => {
    const c = ref.current
    if (!c || !hasVisible) return
    const io = new IntersectionObserver((events) => {
      if (events[0].isIntersecting) {
        try {
          const ev = evaluateCustomObject(def, undefined, def.defaultColor)
          preview(c, ev.parts, ev.items)
        } catch {
          setFailed(true)
        }
        io.disconnect()
      }
    })
    io.observe(c)
    return () => io.disconnect()
  }, [def, hasVisible])
  return (
    <div className="thumbnail">
      {hasVisible && !failed ? <canvas ref={ref} width={920} height={465} /> : <Blocks size={38} strokeWidth={1} />}
    </div>
  )
}
type Dialog =
  | { kind: 'new' | 'rename' | 'delete' | 'copy'; item: Project }
  | { kind: 'deleteCustom'; item: CustomObjectDef }
const sorts = ['По изменению', 'По названию', 'По числу деталей']
const tabs = ['Проекты', 'Избранное', 'Шаблоны', 'Конструктор объектов']
function App() {
  const [projects, setProjects] = useState<Project[] | null>(null)
  const [customObjects, setCustomObjects] = useState<CustomObjectDef[] | null>(null)
  const [error, setError] = useState(''),
    [failed, setFailed] = useState(false)
  const [route, setRoute] = useState(() => parseHash(location.hash))
  const [tab, setTab] = useState(0),
    [list, setList] = useState(false),
    [sort, setSort] = useState(0),
    [search, setSearch] = useState('')
  const [menu, setMenu] = useState(''),
    [dialog, show] = useState<Dialog>(),
    [help, setHelp] = useState(''),
    [mcpOpen, setMcpOpen] = useState(false)
  const editorApiRef = useRef<McpEditorApi | null>(null)
  const registerMcpEditor = useCallback((api: McpEditorApi | null) => {
    editorApiRef.current = api
  }, [])
  const libraryChannel = useRef<BroadcastChannel | null>(null)
  const returnProjectIdRef = useRef<string>('')
  const input = useRef<HTMLInputElement>(null)
  const customInput = useRef<HTMLInputElement>(null)
  function update(p: Project, remove = false) {
    setProjects((prev) => {
      const rest = (prev ?? []).filter((x) => x.id !== p.id)
      return remove ? rest : [p, ...rest]
    })
    write(p, remove).catch(() => setFailed(true))
  }
  function applyLibraryChange(def: CustomObjectDef, remove: boolean) {
    const library = getCustomObjectRegistry()
    if (library.some((current) => current.id === def.id && current.date > def.date)) return
    const rest = library.filter((x) => x.id !== def.id)
    const next = remove ? rest : [def, ...rest]
    setCustomObjectRegistry(next)
    setCustomObjects(next)
  }
  async function saveCustomObject(def: CustomObjectDef, expectedDate?: number, remove = false) {
    try {
      await writeCustomObject(def, remove, expectedDate)
      applyLibraryChange(def, remove)
      libraryChannel.current?.postMessage({ def, remove })
    } catch (error) {
      if (expectedDate === undefined || error instanceof DOMException) setFailed(true)
      throw error
    }
  }
  function open(p: Project) {
    returnProjectIdRef.current = ''
    setSearch('')
    setTab(0)
    setMenu('')
    location.hash = p.id
    setRoute({ id: p.id, view: 'editor' })
  }
  function openReport(p: Project) {
    setMenu('')
    location.hash = p.id + '/report'
    setRoute({ id: p.id, view: 'report' })
  }
  function openCustomBuilder(customId?: string, newDef?: CustomObjectDef) {
    const activeProjId = route.view !== 'customBuilder' && route.id ? route.id : ''
    if (activeProjId) returnProjectIdRef.current = activeProjId
    setMenu('')
    if (newDef) {
      void saveCustomObject(newDef).catch(() => {})
      location.hash = 'custom/' + newDef.id
      setRoute({ id: newDef.id, view: 'customBuilder' })
      return
    }
    if (customId && (customObjects ?? []).some((c) => c.id === customId)) {
      location.hash = 'custom/' + customId
      setRoute({ id: customId, view: 'customBuilder' })
      return
    }
    const fresh = createEmptyCustomObjectDef('Новый объект ' + ((customObjects?.length ?? 0) + 1))
    void saveCustomObject(fresh).catch(() => {})
    location.hash = 'custom/' + fresh.id
    setRoute({ id: fresh.id, view: 'customBuilder' })
  }
  function goHome(targetTab?: number) {
    returnProjectIdRef.current = ''
    if (targetTab !== undefined) setTab(targetTab)
    location.hash = ''
    setRoute({ id: '', view: 'editor' })
  }
  async function create(p: Project) {
    if (p.customDefs?.length) {
      for (const cd of p.customDefs) {
        if (validCustomObjectDef(cd) && !validateCustomObjectDefDetailed(cd) &&
          !getCustomObjectRegistry().some((x) => x.id === cd.id)) {
          await saveCustomObject(cd)
        }
      }
    }
    const { customDefs: _cd, ...cleanProj } = p
    update(cleanProj)
    open(cleanProj)
  }
  const mcp = useAppMcpBridge({
    getProjects: () => projects ?? [],
    getActiveId: () => (route.view === 'customBuilder' ? '' : route.id),
    createProject: create,
    openProject: open,
    getEditor: () => editorApiRef.current,
    saveCustomObject,
  }, projects !== null && customObjects !== null)
  useEffect(() => {
    const channel = new BroadcastChannel('kartlab-object-library')
    libraryChannel.current = channel
    channel.onmessage = ({ data }: MessageEvent<{def: CustomObjectDef; remove: boolean}>) => {
      applyLibraryChange(data.def, data.remove)
    }
    initialize().then(async (projs) => [projs, await initializeCustomObjects()] as const)
      .then(([projs, customs]) => {
        setCustomObjectRegistry(customs)
        setCustomObjects(customs)
        setProjects(projs)
      })
      .catch(() => {
        setFailed(true)
        setCustomObjectRegistry([])
        setCustomObjects([])
        setProjects([])
      })
    const sync = () => setRoute(parseHash(location.hash)),
      clear = () => setMenu('')
    window.addEventListener('hashchange', sync)
    window.addEventListener('click', clear)
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') clear()
    }
    window.addEventListener('keydown', esc)
    return () => {
      libraryChannel.current = null
      channel.close()
      window.removeEventListener('hashchange', sync)
      window.removeEventListener('click', clear)
      window.removeEventListener('keydown', esc)
    }
  }, [])
  const current = useMemo(() => {
    if (route.view === 'customBuilder') return
    const project = projects?.find((p) => p.id === route.id)
    if (!project?.links?.length || !customObjects || !project.objects?.some((o) => o.type === 'custom')) return project
    const ids = new Set(project.objects.filter((o) => o.type === 'custom').map((o) => o.id))
    const links = project.links.filter(({ a, b }) =>
      (a.kind === 'object' && ids.has(a.id)) || (b.kind === 'object' && ids.has(b.id)),
    )
    const parts = syncLinkedEndpoints(project.parts, project.objects, links)
    return parts.some((part, index) => part !== project.parts[index]) ? { ...project, parts } : project
  }, [projects, route, customObjects])
  if (!projects || !customObjects) return loading
  const currentCustom =
    route.view === 'customBuilder' ? customObjects.find((c) => c.id === route.id) : undefined
  if (currentCustom) {
    return (
      <>
        <Suspense fallback={loading}>
          <ObjectBuilder
            key={currentCustom.id}
            def={currentCustom}
            onSave={(next) => saveCustomObject(next, currentCustom.date)}
            onDuplicate={(copy) => openCustomBuilder(copy.id, copy)}
            onBack={() => {
              const retId = returnProjectIdRef.current
              const retProj = retId ? projects.find((p) => p.id === retId) : undefined
              if (retProj) open(retProj)
              else goHome(3)
            }}
          />
        </Suspense>
        {mcpOpen && (
          <McpDialog
            status={mcp.status}
            logs={mcp.logs}
            clearLogs={mcp.clearLogs}
            close={() => setMcpOpen(false)}
          />
        )}
      </>
    )
  }
  function toggle(e: React.MouseEvent, id: string) {
    e.stopPropagation()
    setMenu(menu === id ? '' : id)
  }
  function save(name: string) {
    if (!dialog || dialog.kind === 'delete' || dialog.kind === 'deleteCustom') return
    const { kind, item } = dialog
    const p = { ...item, name, date: Date.now() }
    if (kind === 'rename') update(p)
    else create({ ...p, id: uid(), star: false })
    show(undefined)
  }
  if (current)
    return (
      <>
        <Suspense fallback={loading}>
          {route.view === 'report' ? (
            <ReportPage
              key={current.id}
              project={current}
              failed={failed}
              mcpStatus={mcp.status}
              mcpLogCount={mcp.logs.length}
              onOpenMcp={() => setMcpOpen(true)}
              onBack={() => open(current)}
              onHome={() => goHome()}
              onRenamePart={(id, name) =>
                update({
                  ...current,
                  parts: current.parts.map((x) => (x.id === id ? { ...x, name } : x)),
                  date: Date.now(),
                })
              }
            />
          ) : (
            <Editor
              key={current.id}
              project={current}
              save={update}
              failed={failed}
              customObjects={customObjects}
              onOpenCustomBuilder={openCustomBuilder}
              mcpStatus={mcp.status}
              mcpLogCount={mcp.logs.length}
              onOpenMcp={() => setMcpOpen(true)}
              openReport={() => openReport(current)}
              registerMcpEditor={registerMcpEditor}
              back={() => goHome()}
            />
          )}
        </Suspense>
        {mcpOpen && (
          <McpDialog
            status={mcp.status}
            logs={mcp.logs}
            activeProjectName={current.name}
            clearLogs={mcp.clearLogs}
            close={() => setMcpOpen(false)}
          />
        )}
      </>
    )
  const visible = (tab === 2 ? templates : projects)
    .filter((p) => (tab !== 1 || p.star) && p.name.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) =>
      sort === 1
        ? a.name.localeCompare(b.name, 'ru', { numeric: true })
        : sort === 2
          ? b.parts.length + (b.objects?.length ?? 0) - (a.parts.length + (a.objects?.length ?? 0))
          : b.date - a.date,
    )
  const visibleCustom = customObjects
    .filter((c) => c.name.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) =>
      sort === 1
        ? a.name.localeCompare(b.name, 'ru', { numeric: true })
        : sort === 2
          ? b.items.length + b.parts.length - (a.items.length + a.parts.length)
          : b.date - a.date,
    )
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
            {mcp.status.port !== null && (
              <button
                type="button"
                className={'mcp-badge ' + (mcp.status.connected ? 'online' : 'offline')}
                title="Открыть статус и журнал команд MCP"
                onClick={() => setMcpOpen(true)}
              >
                <i />
                MCP{mcp.logs.length > 0 ? ` · ${mcp.logs.length}` : ''}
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
        <div className="hero">
          <div className="hero-art" />
          <div className="hero-content">
            <h1>Конструктор картов</h1>
            <p>
              Проектируйте рамы из круглых и квадратных труб
              <br className="desktop" /> в 3D с точностью до миллиметра.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                className="btn primary"
                onClick={() => show({ kind: 'new', item: empty('Новый карт ' + (projects.length + 1)) })}
              >
                <Plus />
                Создать карт
              </button>
              <button className="btn" onClick={() => input.current?.click()}>
                <FolderOpen />
                Импорт
              </button>
              <button
                className="btn"
                onClick={() => changeTab(3)}
              >
                <Blocks />
                Конструктор объектов
              </button>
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
                    } catch {
                      setError('Выберите файл .kart.json, сохранённый из KartLab.')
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
            </div>
          </div>
        </div>
        {failed && (
          <p className="warning">Хранилище недоступно. Скачайте проект JSON перед закрытием страницы.</p>
        )}
        <div className="project-bar flex items-center">
          <h2>
            {tab === 0 ? 'Мои проекты' : tabs[tab]}{' '}
            <small>{tab === 3 ? visibleCustom.length : visible.length}</small>
          </h2>
          <div className={'filters flex items-center gap-3' + (tab === 3 ? ' library-filters' : '')}>
            {tab === 3 && (
              <>
                <button type="button" className="btn primary" onClick={() => openCustomBuilder()}>
                  <Plus />
                  Создать объект
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    const sample = createSampleSuspensionDef()
                    openCustomBuilder(sample.id, sample)
                  }}
                >
                  <Sparkles size={16} />
                  Пример: Подвеска
                </button>
                <button type="button" className="btn" onClick={() => customInput.current?.click()}>
                  <FolderOpen size={16} />
                  Импорт
                </button>
              </>
            )}
            <label className="search field">
              <Search />
              <input
                placeholder={tab === 3 ? 'Поиск объектов' : 'Поиск проектов'}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search && (
                <button title="Очистить" onClick={() => setSearch('')}>
                  <X />
                </button>
              )}
            </label>
            <div className="relative">
              <button aria-label="Сортировка" className="btn sort" onClick={(e) => toggle(e, 'sort')}>
                <ArrowDownWideNarrow />
                <span>{sorts[sort]}</span>
                <ChevronDown size={15} />
              </button>
              {menu === 'sort' && (
                <div className="pop">
                  {sorts.map((s, i) => (
                    <button key={s} onClick={() => setSort(i)}>
                      {s}
                      {i === sort && <Check className="ml-auto" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="switch">
              {[LayoutGrid, List].map((Icon, i) => (
                <button
                  className={list === !!i ? 'on' : ''}
                  key={i}
                  title={i ? 'Список' : 'Сетка'}
                  onClick={() => setList(!!i)}
                >
                  <Icon />
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className={list ? 'cards rows' : 'cards'}>
          {tab === 3
            ? visibleCustom.map((def) => {
                const n = def.items.length + def.parts.length
                return (
                  <article className="card" key={def.id}>
                    <button className="card-body" onClick={() => openCustomBuilder(def.id)}>
                      <CustomThumbnail def={def} />
                      <div className="info">
                        <h3>{def.name}</h3>
                        <div className="meta flex items-center">
                          <span>
                            <Box />
                            {n} эл. · {def.paramDefs.length} парам.
                          </span>
                          <i />
                          <span title={new Date(def.date).toLocaleString('ru')}>
                            <Clock3 />
                            {new Date(def.date)
                              .toLocaleDateString('ru', { day: 'numeric', month: 'short', year: 'numeric' })
                              .replace(' г.', '')}
                          </span>
                        </div>
                      </div>
                    </button>
                    <button
                      className="more icon"
                      title="Меню объекта"
                      onClick={(e) => toggle(e, 'custom:' + def.id)}
                    >
                      <Ellipsis />
                    </button>
                    {menu === 'custom:' + def.id && (
                      <div className="pop card-menu">
                        <button onClick={() => openCustomBuilder(def.id)}>
                          <Pencil />
                          Редактировать
                        </button>
                        <button
                          onClick={() => {
                            const copy: CustomObjectDef = {
                              ...structuredClone(def),
                              id: uid(),
                              name: def.name + ' · копия',
                              date: Date.now(),
                            }
                            openCustomBuilder(copy.id, copy)
                          }}
                        >
                          <Copy />
                          Дублировать
                        </button>
                        <button
                          onClick={() => {
                            const blob = new Blob([exportCustomObjectJson(def)], { type: 'application/json' })
                            const a = document.createElement('a')
                            a.download = `${def.name.trim() || 'object'}.kartobj.json`
                            a.href = URL.createObjectURL(blob)
                            a.click()
                            setTimeout(() => URL.revokeObjectURL(a.href), 15000)
                          }}
                        >
                          <Download />
                          Скачать JSON
                        </button>
                        <button
                          className="danger"
                          disabled={projects.some((p) => p.objects?.some((o) => o.customId === def.id))}
                          title="Удалить можно только шаблон без экземпляров в проектах"
                          onClick={() => show({ kind: 'deleteCustom', item: def })}
                        >
                          <Trash2 />
                          Удалить
                        </button>
                      </div>
                    )}
                  </article>
                )
              })
            : visible.map((p) => {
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
                          onClick={() => update({ ...p, star: !p.star })}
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
        {((tab === 3 && !visibleCustom.length) || (tab !== 3 && !visible.length)) && (
          <div className="empty">
            {search
              ? 'По запросу ничего не найдено'
              : tab === 3
                ? 'Создайте свой параметрический объект (например, типовую подвеску) или загрузите пример — он будет доступен во всех проектах.'
                : tab === 1
                  ? 'Отметьте проект звёздочкой, чтобы добавить его сюда.'
                  : 'Создайте карт или откройте шаблон.'}
          </div>
        )}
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
                  update(dialog.item, true)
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
      {mcpOpen && (
        <McpDialog
          status={mcp.status}
          logs={mcp.logs}
          clearLogs={mcp.clearLogs}
          close={() => setMcpOpen(false)}
        />
      )}
      {error && (
        <Modal title="Ошибка импорта" close={() => setError('')}>
          <p>{error}</p>
        </Modal>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
