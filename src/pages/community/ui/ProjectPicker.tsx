import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import type { Project } from '@/entities/project'
import { Modal } from '@/shared/ui'

export function ProjectPicker({ projects, choose, home, close }: {
  projects: Project[]; choose: (id: string) => void; home: () => void; close: () => void
}) {
  const [query, setQuery] = useState('')
  const visible = projects.filter(project => project.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
  return <Modal title="Какую сборку подготовить?" close={close}>
    <div className="grid min-w-0 gap-4">
      <p className="community-muted">Это ваши проекты из этого браузера. Выбор откроет черновик, не публикацию.</p>
      {projects.length ? <>
        <label className="grid gap-1">Найти проект<input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label>
        <ul className="grid max-h-[45dvh] gap-1 overflow-y-auto">{visible.map(project => <li key={project.id}>
          <button type="button" className="btn w-full justify-between" onClick={() => choose(project.id)}>
            <span className="truncate">{project.name}</span><ChevronRight size={16} aria-hidden="true" />
          </button>
        </li>)}</ul>
        {!visible.length && <p role="status">Такого проекта здесь нет. Попробуйте другое название.</p>}
      </> : <><p>Пока нет локальных проектов. Создайте карт или импортируйте свой файл.</p>
        <button className="btn" type="button" onClick={home}>К моим проектам</button></>}
    </div>
  </Modal>
}
