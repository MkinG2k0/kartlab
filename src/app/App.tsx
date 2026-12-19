import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import type { CustomObjectDef, Project } from '@/entities/project'
import { ProjectsPage, type ProjectsDialog } from '@/pages/projects'
import { useAppMcpBridge } from './mcp/mcpBridge'
import type { McpEditorApi } from '@/widgets/editor/mcp'
import { McpDialog } from '@/widgets/mcp-console'
import { syncLinkedEndpoints } from '@/entities/project'
import { createEmptyCustomObjectDef, validCustomObjectDef, validateCustomObjectDefDetailed } from '@/entities/project/catalog'
import { getCustomObjectRegistry } from '@/entities/project/catalog'
import { parseHash } from './router'
import { useProjectRepository } from './providers/useProjectRepository'

const Editor = lazy(() => import('@/pages/editor'))
const ReportPage = lazy(() => import('@/pages/report'))
const ObjectBuilder = lazy(() => import('@/pages/object-builder').then((m) => ({ default: m.ObjectBuilder })))

const loading = (
  <div className="grid place-items-center h-dvh">
    <LoaderCircle className="animate-spin text-yellow-400" />
  </div>
)
export function App() {
  const { projects, customObjects, failed, update, saveCustomObject } = useProjectRepository()
  const [error, setError] = useState('')
  const [route, setRoute] = useState(() => parseHash(location.hash))
  const [tab, setTab] = useState(0),
    [list, setList] = useState(false),
    [sort, setSort] = useState(0),
    [search, setSearch] = useState('')
  const [menu, setMenu] = useState(''),
    [dialog, show] = useState<ProjectsDialog>(),
    [help, setHelp] = useState(''),
    [mcpOpen, setMcpOpen] = useState(false)
  const editorApiRef = useRef<McpEditorApi | null>(null)
  const registerMcpEditor = useCallback((api: McpEditorApi | null) => {
    editorApiRef.current = api
  }, [])
  const returnProjectIdRef = useRef<string>('')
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
    const sync = () => setRoute(parseHash(location.hash)),
      clear = () => setMenu('')
    window.addEventListener('hashchange', sync)
    window.addEventListener('click', clear)
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') clear()
    }
    window.addEventListener('keydown', esc)
    return () => {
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
  return (
    <ProjectsPage
      {...{
        projects, customObjects, failed, tab, setTab, list, setList, sort, setSort, search, setSearch,
        menu, setMenu, dialog, show, help, setHelp, error, setError,
        create, update, open, openReport, openCustomBuilder, saveCustomObject,
      }}
      mcpStatus={mcp.status}
      mcpLogCount={mcp.logs.length}
      openMcp={() => setMcpOpen(true)}
      mcpDialog={
        mcpOpen && (
          <McpDialog status={mcp.status} logs={mcp.logs} clearLogs={mcp.clearLogs} close={() => setMcpOpen(false)} />
        )
      }
    />
  )
}
