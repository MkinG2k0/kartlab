import type { MouseEvent } from 'react'
import { Box, Clock3, CloudDownload, Copy, Download, Ellipsis, FileText, Pencil, Star, Trash2, Upload } from 'lucide-react'
import type { CustomObjectDef, Project } from '@/entities/project'
import { backup, portableProject, type ProjectPatch } from '@/entities/project/repository'
import { Thumbnail } from '@/widgets/project-preview'
import type { ProjectsDialog } from './ProjectsPage'

type Props = {
  transferLabel?: string
  status?: string
  p: Project
  template: boolean
  menuOpen: boolean
  toggle: (event: MouseEvent) => void
  customObjects: CustomObjectDef[]
  patch: (id: string, fields: ProjectPatch) => void
  show: (dialog: ProjectsDialog) => void
  open: (project: Project) => void
  openReport: (project: Project) => void
  openPublish: (id: string) => void
}
export function ProjectCard({ p, template, menuOpen, toggle, customObjects, transferLabel, status, patch, show, open, openReport, openPublish }: Props) {
  const duplicate = () => show({ kind: 'copy', item: { ...portableProject(p, customObjects), name: p.name + ' · копия' } })
  const start = () => template ? duplicate() : open(p)
  const n = p.parts.length + (p.objects?.length ?? 0)
  return (
    <article className="card">
      <button className="card-body" onClick={start}>
        <Thumbnail p={p} customObjects={customObjects} />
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
            {template ? (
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
          {status && !template && <p className="project-card-status">{status}</p>}
        </div>
      </button>
      {!template && (
        <>
          <button
            className={'favorite icon ' + (p.star ? 'star' : '')}
            title={p.star ? 'Убрать из избранного' : 'В избранное'}
            onClick={() => patch(p.id, { star: !p.star })}
          >
            <Star fill={p.star ? 'currentColor' : 'none'} />
          </button>
          <button className="more icon" title="Меню проекта" onClick={toggle}>
            <Ellipsis />
          </button>
          {menuOpen && (
            <div className="pop card-menu">
              <button onClick={() => openPublish(p.id)}>
                <Upload />
                Опубликовать сборку
              </button>
              <button onClick={() => openReport(p)}>
                <FileText />
                Отчёт по материалу
              </button>
              <button onClick={() => show({ kind: 'rename', item: p })}>
                <Pencil />
                Переименовать
              </button>
              <button
                onClick={duplicate}
              >
                <Copy />
                Дублировать
              </button>
              <button onClick={() => backup(p, customObjects)}>
                <Download />
                Скачать JSON
              </button>
              {transferLabel && <button onClick={() => show({ kind: 'transfer', item: p })}>
                <CloudDownload />
                {transferLabel}
              </button>}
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
}
