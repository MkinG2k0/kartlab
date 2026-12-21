import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import type { CustomObjectDef, Project } from '@/entities/project'
import { ProjectsPage, type ProjectsDialog } from '@/pages/projects'
import { InspectionPage, type InspectionMode } from '@/pages/inspection'
import { useAppMcpBridge } from './mcp/mcpBridge'
import type { McpEditorApi } from '@/widgets/editor/mcp'
import { McpDialog } from '@/widgets/mcp-console'
import { syncLinkedEndpoints } from '@/entities/project'
import { createEmptyCustomObjectDef } from '@/entities/project/catalog'
import { useAppNavigation } from './router'
import { useWorkspaceRepository } from './providers/useWorkspaceRepository'
import { ProjectStateBoundary } from './providers/ProjectStateBoundary'
import { useWorkspaceIdentity } from './providers/useWorkspaceIdentity'
import { useProjectRepository } from './providers/useProjectRepository'

const CommunityPage = lazy(() => import('@/pages/community'))
const Editor = lazy(() => import('@/pages/editor'))
const ReportPage = lazy(() => import('@/pages/report'))
const PhotoPage = lazy(() => import('@/pages/photo'))
const FrameStiffnessPage = lazy(() => import('@/pages/frame-stiffness'))
const ObjectBuilder = lazy(() => import('@/pages/object-builder').then((m) => ({ default: m.ObjectBuilder })))

const loading = (
  <div className="grid place-items-center h-dvh">
    <LoaderCircle className="animate-spin text-yellow-400" />
  </div>
)
export function App() {
  const owner = useWorkspaceIdentity()
  const navigation = useAppNavigation()
  const device = useProjectRepository(!navigation[0].id)
  return <WorkspaceApp key={owner ? 'account:' + owner : 'guest'} {...{ owner, navigation, device }} />
}

function WorkspaceApp({ owner, navigation, device }: {
  owner?: string; navigation: ReturnType<typeof useAppNavigation>; device: ReturnType<typeof useProjectRepository>
}) {
  const [error, setError] = useState('')
  const [importNotice, setImportNotice] = useState<{ projectId: string; messages: string[] }>()
  const [route, navigate] = navigation
  const returnProjectIdRef = useRef('')
  const repo = useWorkspaceRepository(device, owner, route.id, route.view === 'customBuilder' ? route.projectId || returnProjectIdRef.current : '')
  const { projects, customObjects, failed, upgradeBlocked, update, patch, notice, dismissNotice, lastProjectWrite, saveCustomObject } = repo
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
  function open(p: Project) {
    returnProjectIdRef.current = ''
    setImportNotice(undefined)
    setSearch('')
    setTab(0)
    setMenu('')
    navigate({ id: p.id, view: 'editor' })
  }
  function openReport(p: Project) {
    setMenu('')
    navigate({ id: p.id, view: 'report' })
  }
  function openPhoto(p: Project) {
    setMenu('')
    navigate({ id: p.id, view: 'photo' })
  }
  function openInspection(p: Project, mode: InspectionMode = 'section') {
    setMenu('')
    navigate({ id: p.id, view: 'inspection', mode }, { replace: route.view === 'inspection' && route.id === p.id })
  }
  function openCustomBuilder(customId?: string, newDef?: CustomObjectDef) {
    const activeProjId = route.view !== 'customBuilder' && route.id ? route.id : ''
    const projectId = repo.profile ? activeProjId || (route.view === 'customBuilder' ? route.projectId : undefined) : undefined
    if (activeProjId) returnProjectIdRef.current = activeProjId
    setMenu('')
    if (newDef) {
      void saveCustomObject(newDef).catch(() => {})
      navigate({ id: newDef.id, view: 'customBuilder', projectId })
      return
    }
    if (customId && (customObjects ?? []).some((c) => c.id === customId)) {
      navigate({ id: customId, view: 'customBuilder', projectId })
      return
    }
    const fresh = createEmptyCustomObjectDef('Новый объект ' + ((customObjects?.length ?? 0) + 1))
    void saveCustomObject(fresh).catch(() => {})
    navigate({ id: fresh.id, view: 'customBuilder', projectId })
  }
  function goHome(targetTab?: number) {
    returnProjectIdRef.current = ''
    if (targetTab !== undefined) setTab(targetTab)
    navigate({ id: '', view: 'editor' })
  }
  const openCommunity = () => navigate({ id: '', view: 'community', mode: 'gallery' })
  const openPublish = (id: string) => navigate({ id, view: 'community', mode: 'publish' })
  async function create(p: Project) {
    const { project, restoredVersions, missingTemplates } = await repo.create(p)
    open(project)
    const messages = []
    if (restoredVersions.length) messages.push(`Версии шаблонов из копии сохранены отдельно: ${restoredVersions.join(', ')}.`)
    if (missingTemplates.length) messages.push(`Нет шаблонов для объектов: ${missingTemplates.join(', ')}. Импортируйте их в библиотеку, чтобы восстановить геометрию.`)
    if (messages.length) setImportNotice({ projectId: project.id, messages })
  }
  const mcp = useAppMcpBridge({
    getProjects: () => projects ?? [],
    getActiveId: () => (route.view === 'customBuilder' || route.view === 'community' ? '' : route.id),
    createProject: create,
    lastProjectWrite,
    openProject: open,
    getEditor: () => editorApiRef.current,
    saveCustomObject,
  }, projects !== null && customObjects !== null)
  useEffect(() => {
    const clear = () => setMenu('')
    window.addEventListener('click', clear)
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') clear()
    }
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('click', clear)
      window.removeEventListener('keydown', esc)
    }
  }, [])
  const current = useMemo(() => {
    if (route.view === 'customBuilder' || route.view === 'community') return
    const project = projects?.find((p) => p.id === route.id)
    if (!project?.links?.length || !customObjects || !project.objects?.some((o) => o.type === 'custom')) return project
    const ids = new Set(project.objects.filter((o) => o.type === 'custom').map((o) => o.id))
    const links = project.links.filter(({ a, b }) =>
      (a.kind === 'object' && ids.has(a.id)) || (b.kind === 'object' && ids.has(b.id)),
    )
    const parts = syncLinkedEndpoints(project.parts, project.objects, links)
    return parts.some((part, index) => part !== project.parts[index]) ? { ...project, parts } : project
  }, [projects, route, customObjects])
  if (route.view === 'community' && (route.mode !== 'publish' || (projects && customObjects))) return (
    <Suspense fallback={loading}>
      <CommunityPage id={route.id} mode={route.mode} projects={projects ?? []} customObjects={customObjects ?? []}
        home={() => goHome(0)} openPublish={openPublish} hasProjectSource={repo.hasProjectSource} create={async (project) => {
          if (!projects || !customObjects) throw new Error('Локальное хранилище ещё загружается.')
          await create(project)
        }} />
    </Suspense>
  )
  if (!projects || !customObjects) return upgradeBlocked
    ? <main className="grid min-h-dvh place-content-center p-6" role="status">Закройте старые вкладки KartLab. Обновление хранилища продолжится автоматически.</main>
    : loading
  if (notice) return (
    <main className="grid min-h-dvh place-content-center gap-4 p-6" role="alert">
      <h1 className="text-xl">Конфликт сохранения</h1>
      <p>{notice.message}</p>
      {notice.copy && <button className="btn primary" onClick={() => { open(notice.copy!); dismissNotice() }}>
        Открыть «{notice.copy.name}»
      </button>}
      <button className="btn" onClick={() => { goHome(); dismissNotice() }}>К списку проектов</button>
    </main>
  )
  const currentCustom =
    route.view === 'customBuilder' && (!route.projectId || repo.hasCloudProject(route.projectId)) ? customObjects.find((c) => c.id === route.id) : undefined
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
              const retId = (route.view === 'customBuilder' && route.projectId) || returnProjectIdRef.current
              const retProj = retId ? projects.find((p) => p.id === retId) : undefined
              if (retProj) open(retProj)
              else goHome(3)
            }}
          />
        </Suspense>
        {mcpOpen && (
          <McpDialog
            status={mcp.status} logs={mcp.logs} clearLogs={mcp.clearLogs}
            close={() => setMcpOpen(false)}
          />
        )}
      </>
    )
  }
  if (current)
    return (
      <ProjectStateBoundary project={current} profile={repo.profile} save={repo.saveWorkspaceSlot}>
        {importNotice?.projectId === current.id && (
          <aside className="fixed inset-x-4 bottom-4 z-40 flex max-h-[50dvh] max-w-md items-start gap-3 overflow-auto rounded-lg border border-yellow-400/40 bg-neutral-900 p-3 text-sm text-neutral-50 shadow-lg sm:left-auto">
            <div className="min-w-0 wrap-anywhere" role="status">{importNotice.messages.map((message) => <p key={message}>{message}</p>)}</div>
            <button type="button" className="btn" onClick={() => setImportNotice(undefined)}>Закрыть</button>
          </aside>
        )}
        <Suspense fallback={loading}>
          {route.view === 'inspection' ? (
            <InspectionPage
              key={current.id}
              project={current}
              mode={route.mode}
              onModeChange={(mode) => openInspection(current, mode)}
              onBack={() => open(current)}
              renderScene={(mode, active) => (
                <Suspense fallback={loading}>
                  <Editor
                    project={current} profileOwner={repo.profile ? owner : undefined}
                    failed={failed}
                    customObjects={customObjects}
                    inspectionWorkspace={{ mode, active }}
                    save={() => {}}
                    onOpenCustomBuilder={() => {}}
                    back={() => open(current)}
                  />
                </Suspense>
              )}
              renderStiffness={() => (
                <Suspense fallback={loading}>
                  <FrameStiffnessPage project={current} />
                </Suspense>
              )}
            />
          ) : route.view === 'photo' ? (
            <PhotoPage key={current.id} project={current} back={() => open(current)} />
          ) : route.view === 'report' ? (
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
                }, current)
              }
            />
          ) : (
            <Editor
              key={current.id}
              project={current}
              profileOwner={repo.profile ? owner : undefined}
              profileStatus={repo.profile ? repo.workspace?.statusProject?.(current.id) : undefined}
              save={(next) => update(next, current)}
              failed={failed}
              customObjects={customObjects}
              onOpenCustomBuilder={openCustomBuilder}
              mcpStatus={mcp.status}
              mcpLogCount={mcp.logs.length}
              onOpenMcp={() => setMcpOpen(true)}
              openReport={() => openReport(current)}
              openPhoto={() => openPhoto(current)}
              openPublish={() => openPublish(current.id)}
              openInspectionWorkspace={() => openInspection(current)}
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
      </ProjectStateBoundary>
    )
  return (
    <ProjectsPage workspace={repo.workspace && { ...repo.workspace, select: (scope) => {
      show(undefined); setMenu(''); setError(''); setTab(0); setSearch(''); repo.workspace?.select(scope)
    } }} definitionsFor={repo.definitionsFor}
      {...{
        projects, customObjects, failed, tab, setTab, list, setList, sort, setSort, search, setSearch,
        menu, setMenu, dialog, show, help, setHelp, error, setError,
        openCommunity, openPublish, create, patch, remove: (p: Project) => update(p, p, true), open, openReport, openCustomBuilder, saveCustomObject,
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
