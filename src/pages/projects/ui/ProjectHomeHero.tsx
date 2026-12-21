import { useState } from 'react'
import { Blocks, ExternalLink, FolderOpen, Plug, Plus, Radio } from 'lucide-react'
import { Modal } from '@/shared/ui'

const github = 'https://github.com/MkinG2k0/kartlab'
const localEditor = 'http://127.0.0.1:5173/'

function Commands({ children }: { children: string }) {
  return (
    <pre className="my-2 overflow-x-auto rounded-lg border border-white/10 bg-black/25 p-3 text-xs text-white">
      <code>{children}</code>
    </pre>
  )
}

function McpSetup({ close }: { close: () => void }) {
  return (
    <Modal title="Как подключить MCP" close={close}>
      <div className="min-w-0 space-y-4 pb-2 text-sm leading-relaxed text-neutral-300">
        <p>Инструкция для Codex CLI в Windows. Понадобятся Git, Node.js 22 или новее и команда <code>codex</code> в PowerShell.</p>
        <ol className="list-decimal space-y-3 pl-5">
          <li>
            Скачайте KartLab и запустите редактор. Оставьте это окно PowerShell открытым.
            <Commands>{`git clone ${github}.git
cd kartlab
npm ci
npm run dev -- --strictPort`}</Commands>
          </li>
          <li>
            В другом окне PowerShell, в той же папке <code>kartlab</code>, добавьте сервер в Codex.
            <Commands>{`$node = (Get-Command node).Source
$server = (Resolve-Path mcp/server.mjs).Path
codex mcp add kartlab -- $node $server
codex mcp get kartlab`}</Commands>
            Отдельно запускать <code>npm run mcp</code> не нужно: сервер запускает Codex.
          </li>
          <li>
            Откройте <a className="underline" href={localEditor} target="_blank" rel="noopener noreferrer">{localEditor}</a> и запустите новый сеанс Codex на том же компьютере.
            Если индикатор MCP зелёный, вкладка подключена. В Codex можно попросить вызвать инструмент <code>kartlab_status</code>.
          </li>
        </ol>
        <p>Проекты из онлайн-версии не появятся по локальному адресу автоматически. Чтобы перенести проект, экспортируйте его в JSON и импортируйте в локальный KartLab.</p>
        <a className="underline" href={github + '/blob/main/docs/mcp.md'} target="_blank" rel="noopener noreferrer">
          Полная инструкция на GitHub, в том числе для Cursor
        </a>
      </div>
    </Modal>
  )
}

export function ProjectHomeHero({
  create,
  importProject,
  showObjects,
  showCommunity,
}: {
  create: () => void
  importProject: () => void
  showObjects: () => void
  showCommunity: () => void
}) {
  return (
    <>
      <div className="hero">
        <div className="hero-art" />
        <div className="hero-content">
          <h1>Конструктор картов</h1>
          <p>
            Проектируйте рамы из круглых и квадратных труб
            <br className="desktop" /> в 3D с точностью до миллиметра.
          </p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn primary" onClick={create}><Plus />Создать карт</button>
            <button type="button" className="btn" onClick={importProject}><FolderOpen />Импорт</button>
            <button type="button" className="btn" onClick={showObjects}><Blocks />Конструктор объектов</button>
            <button type="button" className="btn" onClick={showCommunity}><Radio /> Сборки сообщества</button>
          </div>
          <div className="mt-4"><ProjectHomeResources /></div>
        </div>
      </div>
    </>
  )
}

export function ProjectHomeResources() {
  const [mcpOpen, setMcpOpen] = useState(false)
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-neutral-300">
        <a className="inline-flex min-h-8 items-center gap-2 hover:text-white hover:underline"
          href={github} target="_blank" rel="noopener noreferrer">
          <ExternalLink aria-hidden="true" className="!size-4" /> GitHub
        </a>
        <button type="button" className="inline-flex min-h-8 items-center gap-2 hover:text-white hover:underline"
          aria-haspopup="dialog" onClick={() => setMcpOpen(true)}>
          <Plug aria-hidden="true" className="!size-4" /> Как подключить MCP
        </button>
      </div>
      {mcpOpen && <McpSetup close={() => setMcpOpen(false)} />}
    </>
  )
}
