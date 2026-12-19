import { ArrowDownWideNarrow, Check, ChevronDown, LayoutGrid, List, Search, X } from 'lucide-react'
import type { MouseEvent } from 'react'

const sorts = ['По изменению', 'По названию', 'По числу деталей']
export type BrowseFilters = {
  list: boolean
  setList: (list: boolean) => void
  sort: number
  setSort: (sort: number) => void
  search: string
  setSearch: (search: string) => void
  menu: string
  setMenu: (menu: string) => void
  toggle: (e: MouseEvent, id: string) => void
}
export function ProjectBrowseFilters({
  placeholder, list, setList, sort, setSort, search, setSearch, menu, setMenu, toggle,
}: BrowseFilters & { placeholder: string }) {
  return (
    <div className="filters flex min-w-0 items-center gap-3">
      <label className="search field">
        <Search />
        <input
          placeholder={placeholder}
          aria-label={placeholder}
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
            aria-pressed={list === !!i}
            onClick={() => setList(!!i)}
          >
            <Icon />
          </button>
        ))}
      </div>
    </div>
  )
}
