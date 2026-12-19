import { Box, Clock3, Copy, Download, Ellipsis, FolderOpen, Pencil, Plus, Trash2 } from 'lucide-react'
import { uid, type CustomObjectDef, type Project } from '@/entities/project'
import { createAssemblyPresets, exportCustomObjectJson } from '@/entities/project/catalog'
import { CustomThumbnail } from '@/widgets/project-preview'
import { ProjectBrowseFilters, type BrowseFilters } from './ProjectBrowseFilters'
import { ProjectHomeResources } from './ProjectHomeHero'

const presets = createAssemblyPresets()
const elementCount = (def: CustomObjectDef) => def.items.length + def.parts.length

function downloadObject(def: CustomObjectDef) {
  const blob = new Blob([exportCustomObjectJson(def)], { type: 'application/json' })
  const a = document.createElement('a')
  a.download = `${def.name.trim() || 'object'}.kartobj.json`
  a.href = URL.createObjectURL(blob)
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 15000)
}

type Props = BrowseFilters & {
  customObjects: CustomObjectDef[]
  projects: Project[]
  importObject: () => void
  openCustomBuilder: (id?: string, definition?: CustomObjectDef) => void
  deleteObject: (item: CustomObjectDef) => void
}

export function ObjectLibrary({ customObjects, projects, importObject, openCustomBuilder, deleteObject, ...filters }: Props) {
  const { menu, toggle, search, sort, list } = filters
  const query = search.trim().toLocaleLowerCase('ru')
  const visible = (source: CustomObjectDef[]) => source
    .filter((def) => [def.name, def.shortDesc].some((text) => text?.toLocaleLowerCase('ru').includes(query)))
    .sort((a, b) => sort === 1 ? a.name.localeCompare(b.name, 'ru', { numeric: true })
      : sort === 2 ? elementCount(b) - elementCount(a) : b.date - a.date)
  const own = visible(customObjects)
  const examples = visible(presets)
  const layout = list ? 'cards rows' : 'cards'
  function openCopy(def: CustomObjectDef, suffix = '') {
    const copy = { ...structuredClone(def), id: uid(), name: def.name + suffix, date: Date.now() }
    openCustomBuilder(copy.id, copy)
  }

  return (
    <section aria-label="Библиотека объектов" className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Библиотека объектов</h1>
          <p className="mt-2 text-sm text-neutral-300">Собирайте и сохраняйте узлы для повторного использования в проектах.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn primary" onClick={() => openCustomBuilder()}><Plus />Создать объект</button>
          <button type="button" className="btn" onClick={importObject}><FolderOpen />Импорт</button>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ProjectBrowseFilters {...filters} placeholder="Поиск объектов" />
        <ProjectHomeResources />
      </div>
      {own.length > 0 && (
        <section aria-labelledby="own-objects-heading" className="space-y-3">
          <h2 id="own-objects-heading" className="text-xl font-semibold">Мои объекты <span className="text-sm text-neutral-400">· {own.length}</span></h2>
          <div className={layout}>
            {own.map((def) => (
              <article className="card" key={def.id}>
                <button type="button" className="card-body" onClick={() => openCustomBuilder(def.id)}>
                  <CustomThumbnail def={def} />
                  <div className="info min-w-0">
                    <h3>{def.name}</h3>
                    <div className="meta flex flex-wrap items-center">
                      <span><Box />{elementCount(def)} эл. · {def.paramDefs.length} парам.</span>
                      <span title={new Date(def.date).toLocaleString('ru')}>
                        <Clock3 />{new Date(def.date).toLocaleDateString('ru', { day: 'numeric', month: 'short' })}
                      </span>
                    </div>
                  </div>
                </button>
                <button type="button" className="more icon" title="Меню объекта" aria-expanded={menu === 'custom:' + def.id}
                  onClick={(e) => toggle(e, 'custom:' + def.id)}><Ellipsis /></button>
                {menu === 'custom:' + def.id && (
                  <div className="pop card-menu">
                    <button onClick={() => openCustomBuilder(def.id)}><Pencil />Редактировать</button>
                    <button onClick={() => openCopy(def, ' · копия')}><Copy />Дублировать</button>
                    <button onClick={() => downloadObject(def)}><Download />Скачать JSON</button>
                    <button className="danger" disabled={projects.some((p) => p.objects?.some((o) => o.customId === def.id))}
                      title="Удалить можно только шаблон без экземпляров в проектах" onClick={() => deleteObject(def)}>
                      <Trash2 />Удалить
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>
      )}
      {examples.length > 0 && (
        <section aria-labelledby="assembly-presets-heading" className="space-y-3">
          <h2 id="assembly-presets-heading" className="text-xl font-semibold">Готовые сборки <span className="text-sm text-neutral-400">· {examples.length}</span></h2>
          <p className="text-sm text-neutral-300">При открытии сборки создаётся копия в «Моих объектах». Размеры примерные, подгоняйте их под свой проект.</p>
          <div className={layout}>
            {examples.map((def) => (
              <article className="card" key={def.id}>
                <button type="button" className="card-body" aria-label={'Открыть копию: ' + def.name} onClick={() => openCopy(def)}>
                  <CustomThumbnail def={def} />
                  <div className="info min-w-0 flex-1 pr-3!">
                    <h3 className="whitespace-normal! pr-0!">{def.name}</h3>
                    {def.shortDesc && <p className="mt-1 text-sm text-neutral-300">{def.shortDesc}</p>}
                    <div className="meta flex flex-wrap items-center">
                      <span><Box />{elementCount(def)} эл. · {def.paramDefs.length} парам.</span>
                      <span className="text-amber-300">Открыть копию</span>
                    </div>
                  </div>
                </button>
              </article>
            ))}
          </div>
        </section>
      )}
      {!own.length && !examples.length && <p className="empty">По запросу ничего не найдено</p>}
    </section>
  )
}
